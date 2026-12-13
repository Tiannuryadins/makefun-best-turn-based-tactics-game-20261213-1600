// EMBERLINE enemy brain: every foe scores every tile it can reach against
// every hero it could hit from there — damage, kills, flanks, cover, and a
// healthy fear of standing in ember. The same scoring draws the red "danger"
// telegraphs, so the intent you see is the intent that acts.

import { reachableTiles, forecastAttack, manhattan, terrainAt, key } from './rules.js';

function scoreShot(state, foe, fromTile, hero) {
  const ghost = { ...foe, x: fromTile.x, y: fromTile.y };
  const fc = forecastAttack(state, ghost, hero);
  if (!fc.inRange) return null;
  let score = (fc.dmg * fc.hit) / 100;
  if (fc.dmg >= hero.hp + hero.shield) score += 40; // a kill is a kill
  if (hero.hp <= hero.maxHp * 0.35) score += 8; // finish the wounded
  if (hero.status.mark) score += 5;
  if (fc.flank === 'back') score += 7;
  if (fc.flank === 'side') score += 3;
  if (fc.counter) score -= (fc.counter.dmg * fc.counter.hit) / 160;
  if (hero.cls === 'Mender' || hero.cls === 'Pyromancer') score += 4; // hunt the back line
  return score;
}

function tileSafety(state, foe, tile) {
  const ch = state.grid[tile.y][tile.x];
  let score = terrainAt(state, tile.x, tile.y).cover / 6;
  if (ch === 'E') score -= 14; // even husks fear the fire
  if (ch === 'H') score += 2;
  if (ch === 'S') score += 3;
  // Stingers and brutes want contact; spitters want a clear lane at range.
  const heroes = state.units.filter((u) => u.side === 'hero' && u.hp > 0);
  const nearest = Math.min(...heroes.map((h) => manhattan(tile, h)));
  if (foe.range[1] >= 3) score -= Math.max(0, 3 - nearest) * 4;
  else score -= nearest * 1.2;
  return score;
}

// Returns {moveTo, target, ability} — the foe's whole activation, decided.
export function chooseEnemyAction(state, foe) {
  const reach = reachableTiles(state, foe);
  const heroes = state.units.filter((u) => u.side === 'hero' && u.hp > 0);
  let best = null;

  // Support first: an Aegis shields a wounded cluster instead of poking.
  if (foe.ability.id === 'bulwark' && foe.cd <= 0) {
    const hurt = state.units.filter(
      (u) => u.side === 'foe' && u.hp > 0 && manhattan(u, foe) <= 1 && u.hp < u.maxHp * 0.7,
    );
    if (hurt.length >= 2) return { moveTo: { x: foe.x, y: foe.y }, target: null, ability: 'bulwark' };
  }
  if (foe.ability.id === 'emberwave' && foe.cd <= 0) {
    const caught = heroes.filter((h) => manhattan(h, foe) <= 2);
    if (caught.length >= 2) return { moveTo: { x: foe.x, y: foe.y }, target: null, ability: 'emberwave' };
  }

  for (const tile of reach.values()) {
    const safety = tileSafety(state, foe, tile);
    for (const hero of heroes) {
      const shot = scoreShot(state, foe, tile, hero);
      if (shot === null) continue;
      const total = shot + safety;
      if (!best || total > best.total) best = { moveTo: { x: tile.x, y: tile.y }, target: hero, ability: null, total };
    }
    // No shot from here: still consider advancing toward the fight.
    const advance = safety - 6;
    if (!best || advance > best.total) {
      best = { moveTo: { x: tile.x, y: tile.y }, target: null, ability: null, total: advance };
    }
  }
  if (!best) return { moveTo: { x: foe.x, y: foe.y }, target: null, ability: null };
  // A slam that shoves a hero into ember or water's edge is worth using.
  if (foe.ability.id === 'slam' && foe.cd <= 0 && best.target) best.ability = 'slam';
  return best;
}

// Tiles any living foe could attack next activation — the danger overlay the
// player toggles with D. Honest telegraphing: same reach + range math.
export function dangerTiles(state) {
  const danger = new Set();
  for (const foe of state.units.filter((u) => u.side === 'foe' && u.hp > 0)) {
    const reach = reachableTiles(state, foe);
    const [lo, hi] = foe.range;
    for (const tile of reach.values()) {
      for (let dy = -hi; dy <= hi; dy++) for (let dx = -hi; dx <= hi; dx++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < lo || d > hi) continue;
        const x = tile.x + dx, y = tile.y + dy;
        if (x >= 0 && y >= 0 && x < 12 && y < 9) danger.add(key(x, y));
      }
    }
  }
  return danger;
}
