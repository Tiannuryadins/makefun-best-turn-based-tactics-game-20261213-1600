// EMBERLINE rules: movement flood-fill, facing and flanking, the damage
// forecast the player reads before committing, status ticks, and the ember
// ground that spreads. Everything here is pure: state in, answer out.

import { GRID_W, GRID_H, TERRAIN } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inGrid = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Deterministic RNG so staged screenshots and replays are stable.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function terrainAt(state, x, y) {
  if (!inGrid(x, y)) return TERRAIN['#'];
  return TERRAIN[state.grid[y][x]] || TERRAIN['.'];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

// Dijkstra over terrain costs. Allies can be passed through, enemies block,
// walls and water are closed. Returns a Map key -> {x, y, cost, from} so the
// UI can draw both the blue range and the exact path preview.
export function reachableTiles(state, unit) {
  const budget = unit.status.slow ? Math.ceil(unit.mov / 2) : unit.mov;
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, from: null };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inGrid(nx, ny)) continue;
      const t = terrainAt(state, nx, ny);
      if (!t.pass) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > budget) continue;
      const prev = best.get(key(nx, ny));
      if (prev && prev.cost <= cost) continue;
      const node = { x: nx, y: ny, cost, from: cur };
      best.set(key(nx, ny), node);
      queue.push(node);
    }
  }
  // Cannot stop on an ally's tile.
  for (const [k, node] of [...best]) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

export function pathTo(reach, x, y) {
  const node = reach.get(key(x, y));
  if (!node) return null;
  const path = [];
  let cur = node;
  while (cur) { path.unshift({ x: cur.x, y: cur.y }); cur = cur.from; }
  return path;
}

// Every tile the unit could attack from where it stands (red overlay).
export function attackTiles(state, unit) {
  const [lo, hi] = effectiveRange(state, unit);
  const tiles = [];
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (d >= lo && d <= hi && hasLineOfSight(state, unit, { x, y })) tiles.push({ x, y });
  }
  return tiles;
}

// Bows shoot farther from a hill; that one tile of height rewrites the plan.
export function effectiveRange(state, unit) {
  const [lo, hi] = unit.range;
  const onHill = state.grid[unit.y][unit.x] === 'H';
  return [lo, hi + (onHill && hi >= 3 ? 1 : 0)];
}

// Walls block shots. Sampled along the line between tile centres.
export function hasLineOfSight(state, a, b) {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(a.x + ((b.x - a.x) * i) / steps);
    const y = Math.round(a.y + ((b.y - a.y) * i) / steps);
    if ((x !== a.x || y !== a.y) && (x !== b.x || y !== b.y) && state.grid[y][x] === '#') return false;
  }
  return true;
}

// Facing is the last direction a unit moved or attacked. Hitting the side is
// good, hitting the back is how Stingers and Lancers earn their keep.
export function flankOf(attacker, defender) {
  const dx = Math.sign(attacker.x - defender.x);
  const dy = Math.sign(attacker.y - defender.y);
  const f = defender.facing || { x: 0, y: 1 };
  if (dx === f.x && dy === f.y) return 'front';
  if (dx === -f.x && dy === -f.y) return 'back';
  return 'side';
}

// The forecast panel: hit chance, damage, crit, counter — and WHY, in words,
// so a miss never feels like the game cheated.
export function forecastAttack(state, attacker, defender, opts = {}) {
  const aTile = state.grid[attacker.y][attacker.x];
  const dTile = state.grid[defender.y][defender.x];
  const dTerr = TERRAIN[dTile];
  const flank = flankOf(attacker, defender);
  const reasons = [];
  let hit = 85 + (opts.hitBonus || 0);
  if (aTile === 'H' && dTile !== 'H') { hit += 10; reasons.push('+10 high ground'); }
  if (dTerr.cover) { hit -= dTerr.cover; reasons.push(`-${dTerr.cover} ${dTerr.name.toLowerCase()} cover`); }
  if (flank === 'side') { hit += 15; reasons.push('+15 flank'); }
  if (flank === 'back') { hit += 25; reasons.push('+25 backstab'); }
  hit = clamp(hit, 5, 100);

  let dmg = attacker.atk + (opts.dmgBonus || 0) - defender.def - dTerr.def;
  if (flank === 'side') dmg += 2;
  if (flank === 'back') dmg += 4;
  if (defender.status.mark) { dmg += 4; reasons.push('+4 marked'); }
  dmg = Math.max(1, dmg);
  const crit = flank === 'back' ? 35 : flank === 'side' ? 15 : 8;
  const critDmg = Math.round(dmg * 1.5);

  const [lo, hi] = effectiveRange(state, attacker);
  const dist = manhattan(attacker, defender);
  const inRange = dist >= lo && dist <= hi && hasLineOfSight(state, attacker, defender);

  // Counterattack: only if the defender survives and can reach back.
  let counter = null;
  const [clo, chi] = effectiveRange(state, defender);
  if (dist >= clo && dist <= chi && hasLineOfSight(state, defender, attacker) && dmg < defender.hp + defender.shield) {
    const cFlank = flankOf(defender, attacker);
    let cHit = 75 - TERRAIN[aTile].cover + (cFlank === 'back' ? 20 : cFlank === 'side' ? 10 : 0);
    counter = {
      hit: clamp(cHit, 5, 100),
      dmg: Math.max(1, Math.round((defender.atk - attacker.def - TERRAIN[aTile].def) * 0.6)),
    };
  }
  return { hit, dmg, crit, critDmg, flank, reasons, inRange, counter, dist };
}

// Apply damage through shield first. Returns what actually landed.
export function applyDamage(unit, amount) {
  let left = amount;
  const absorbed = Math.min(unit.shield, left);
  unit.shield -= absorbed;
  left -= absorbed;
  unit.hp = Math.max(0, unit.hp - left);
  return { absorbed, hpLost: left, died: unit.hp <= 0 };
}

// Start-of-turn ticks: shrine healing, burn, poison. Returns event strings
// with damage numbers for the floating text.
export function tickStatuses(state, unit, burnBonus = 0) {
  const events = [];
  if (state.grid[unit.y][unit.x] === 'S' && unit.hp > 0) {
    const healed = Math.min(5, unit.maxHp - unit.hp);
    if (healed > 0) { unit.hp += healed; events.push({ kind: 'heal', amount: healed, label: `Shrine +${healed}` }); }
  }
  if (unit.status.burn > 0) {
    const dmg = 3 + burnBonus;
    applyDamage(unit, dmg);
    unit.status.burn -= 1;
    events.push({ kind: 'burn', amount: dmg, label: `Burn -${dmg}` });
  }
  if (unit.status.poison > 0 && unit.hp > 0) {
    applyDamage(unit, 2);
    unit.status.poison -= 1;
    events.push({ kind: 'poison', amount: 2, label: 'Poison -2' });
  }
  if (unit.status.mark > 0) unit.status.mark -= 1;
  return events;
}

// Ember ground bites whoever ends their turn standing in it.
export function emberBite(state, unit, burnBonus = 0) {
  if (state.grid[unit.y][unit.x] !== 'E' || unit.hp <= 0) return null;
  const dmg = 3 + burnBonus;
  applyDamage(unit, dmg);
  unit.status.burn = Math.max(unit.status.burn, 1);
  return { kind: 'burn', amount: dmg, label: `Ember -${dmg}` };
}

// At round end, ember spreads into adjacent forest and burns it to plain.
// This is the whole game in one function: fire is a wall you draw.
export function spreadEmber(state) {
  const lit = [];
  const next = state.grid.map((row) => row.split(''));
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    if (state.grid[y][x] !== 'E') continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (inGrid(nx, ny) && state.grid[ny][nx] === 'F') { next[ny][nx] = 'E'; lit.push({ x: nx, y: ny }); }
    }
    next[y][x] = '.'; // yesterday's ember is ash today
  }
  state.grid = next.map((row) => row.join(''));
  return lit;
}

export function igniteTiles(state, cx, cy, radius = 1) {
  const lit = [];
  const rows = state.grid.map((row) => row.split(''));
  for (let y = cy - radius; y <= cy + radius; y++) for (let x = cx - radius; x <= cx + radius; x++) {
    if (!inGrid(x, y)) continue;
    const ch = rows[y][x];
    if (ch === '#' || ch === '~' || ch === 'S' || ch === 'B') continue;
    rows[y][x] = 'E';
    lit.push({ x, y });
  }
  state.grid = rows.map((row) => row.join(''));
  return lit;
}

// Initiative: speed decides, heroes win ties, the dead drop out.
export function buildTurnOrder(units) {
  return units
    .filter((u) => u.hp > 0)
    .slice()
    .sort((a, b) => b.spd - a.spd || (a.side === b.side ? 0 : a.side === 'hero' ? -1 : 1));
}

export function living(units, side) {
  return units.filter((u) => u.hp > 0 && (!side || u.side === side));
}
