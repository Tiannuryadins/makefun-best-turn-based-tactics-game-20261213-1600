// EMBERLINE main: campaign state, the initiative turn loop, mouse and
// keyboard input, enemy activations, abilities, boons, sound, and the staged
// screenshot scenes (?shot=battle|ember|boon|boss). Rules live in rules.js,
// the enemy brain in ai.js, all drawing in render.js + art.js.

import { HEROES, ENEMIES, MAPS, BOONS, GRID_W, GRID_H, TILE, BOARD_X, BOARD_Y } from './data.js';
import {
  makeRng, reachableTiles, pathTo, attackTiles, forecastAttack, applyDamage,
  tickStatuses, emberBite, spreadEmber, igniteTiles, buildTurnOrder, living,
  manhattan, unitAt, key, clamp,
} from './rules.js';
import { chooseEnemyAction, dangerTiles } from './ai.js';
import { drawGame, actionButtons, titleButtons, boonCards, endButton } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const rng = makeRng(Number(params.get('seed') || 7));

let audio = null;
function blip(freq, dur = 0.09, type = 'square', gain = 0.04) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination);
    o.start(); o.stop(audio.currentTime + dur);
  } catch { /* sound is garnish */ }
}

function makeHero(def, x, y) {
  return {
    ...structuredClone(def), side: 'hero', x, y, maxHp: def.hp, shield: 0, cd: 0,
    facing: { x: 1, y: 0 }, status: { burn: 0, poison: 0, mark: 0, slow: 0 },
    bobSeed: rng() * 6, slideX: 0, slideY: 0, flashUntil: 0,
  };
}
function makeFoe(kind, x, y, hard) {
  const def = ENEMIES[kind];
  const hp = Math.round(def.hp * (hard ? 1.25 : 1));
  return {
    ...structuredClone(def), name: def.cls, side: 'foe', kind, x, y,
    hp, maxHp: hp, atk: def.atk + (hard ? 1 : 0), shield: 0, cd: 0,
    facing: { x: -1, y: 0 }, status: { burn: 0, poison: 0, mark: 0, slow: 0 },
    bobSeed: rng() * 6, slideX: 0, slideY: 0, flashUntil: 0,
  };
}

const state = {
  mode: 'title', hard: false, mapIndex: 0, grid: [], units: [], heroes: [],
  order: [], orderIndex: 0, active: null, round: 1, holdRounds: 0,
  phase: 'move', reach: null, targetTiles: null, hover: null, cursor: { x: 5, y: 4 },
  hoverPath: null, hoverButton: null, inspect: null, forecastTarget: null,
  moved: false, acted: false, busy: false, dangerOn: false, danger: null,
  log: [], fx: [], banner: null, helpOn: false,
  boons: { keen: 0, burn: 0, ward: 0, cdCut: 0 }, boonNames: [], boonChoices: [],
  stats: { rounds: 0, kills: 0, fallen: 0, dealt: 0, taken: 0, ignited: 0 },
  squadPreview: HEROES.map((h, i) => makeHero(h, i, 0)),
  undoFrom: null,
};

function logLine(s) {
  state.log.push(s);
  if (state.log.length > 30) state.log.shift();
}
function banner(label, color = '#ffd98a', ms = 1400) {
  state.banner = { label, color, until: performance.now() + ms };
}
function floatText(unit, label, color, size = 20) {
  state.fx.push({
    kind: 'float', label, color, size,
    x: BOARD_X + unit.x * TILE + 32, y: BOARD_Y + unit.y * TILE + 6,
    born: performance.now(), life: 1100,
  });
}
function burst(unit, color) {
  state.fx.push({
    kind: 'burst', color, seed: rng() * 6,
    x: BOARD_X + unit.x * TILE + 32, y: BOARD_Y + unit.y * TILE + 32,
    born: performance.now(), life: 550,
  });
}

function startCampaign(hard) {
  state.hard = hard;
  state.heroes = HEROES.map((h, i) => makeHero(h, i, 0));
  state.boons = { keen: 0, burn: 0, ward: 0, cdCut: 0 };
  state.boonNames = [];
  state.stats = { rounds: 0, kills: 0, fallen: 0, dealt: 0, taken: 0, ignited: 0 };
  startMap(0);
}

function startMap(index) {
  const map = MAPS[index];
  state.mapIndex = index;
  state.grid = map.rows.slice();
  state.round = 1;
  state.holdRounds = 0;
  state.log = [];
  state.fx = [];
  state.dangerOn = false;
  for (const [heroIdx, x, y] of map.heroes) {
    const h = state.heroes[heroIdx];
    h.x = x; h.y = y;
    h.shield = state.boons.ward;
    h.cd = 0;
    h.status = { burn: 0, poison: 0, mark: 0, slow: 0 };
    h.facing = { x: 1, y: 0 };
    if (h.hp <= 0) h.hp = Math.ceil(h.maxHp / 2); // fallen heroes limp back
  }
  const foes = map.foes.map(([kind, x, y]) => makeFoe(kind, x, y, state.hard));
  state.units = [...state.heroes, ...foes];
  state.mode = 'battle';
  logLine(map.intro);
  logLine(`Objective: ${map.objectiveText}`);
  banner(map.name.toUpperCase(), '#ffd98a', 1600);
  beginRound();
}

function beginRound() {
  state.order = buildTurnOrder(state.units);
  state.orderIndex = -1;
  state.stats.rounds += 1;
  nextActivation();
}

function refreshDanger() {
  state.danger = state.dangerOn ? dangerTiles(state) : null;
}

function nextActivation() {
  if (checkEnd()) return;
  state.orderIndex += 1;
  while (state.orderIndex < state.order.length && state.order[state.orderIndex].hp <= 0) {
    state.orderIndex += 1;
  }
  if (state.orderIndex >= state.order.length) return endRound();
  const u = state.order[state.orderIndex];
  state.active = u;
  state.inspect = u;
  state.moved = false;
  state.acted = false;
  state.undoFrom = null;
  state.forecastTarget = null;
  if (u.cd > 0) u.cd -= 1;
  // Start-of-turn ticks can kill; a burning hero still gets mourned properly.
  for (const ev of tickStatuses(state, u, u.side === 'foe' ? state.boons.burn : 0)) {
    floatText(u, ev.label, ev.kind === 'heal' ? '#8fd94f' : '#ff9a5a', 17);
    logLine(`${u.name} — ${ev.label}.`);
  }
  if (u.hp <= 0) {
    onDeath(u, 'the flames');
    return nextActivation();
  }
  if (u.side === 'hero') {
    state.phase = 'move';
    state.reach = reachableTiles(state, u);
    state.cursor = { x: u.x, y: u.y };
    refreshDanger();
  } else {
    state.phase = 'enemy';
    state.reach = null;
    state.busy = true;
    setTimeout(() => enemyAct(u), 520);
  }
}

function endRound() {
  // Ember spreads into forest, then yesterday's ember is ash.
  const lit = spreadEmber(state);
  if (lit.length) {
    state.stats.ignited += lit.length;
    logLine(`♨ Ember spreads — ${lit.length} forest tile${lit.length > 1 ? 's' : ''} catch fire!`);
    for (const t of lit) {
      state.fx.push({
        kind: 'burst', color: '#ff7a3c', seed: rng() * 6,
        x: BOARD_X + t.x * TILE + 32, y: BOARD_Y + t.y * TILE + 32,
        born: performance.now(), life: 700,
      });
    }
  }
  if (state.mapIndex === 1) {
    const holder = living(state.units, 'hero').find((h) => state.grid[h.y][h.x] === 'S');
    if (holder) {
      state.holdRounds += 1;
      logLine(`✦ ${holder.name} holds the shrine (${state.holdRounds}/3).`);
      banner(`SHRINE HELD ${state.holdRounds}/3`, '#8fd94f', 1300);
    }
  }
  state.round += 1;
  if (checkEnd()) return;
  beginRound();
}

function checkEnd() {
  if (state.mode !== 'battle') return true;
  const heroes = living(state.units, 'hero');
  const foes = living(state.units, 'foe');
  if (!heroes.length) {
    state.mode = 'defeat';
    blip(140, 0.5, 'sawtooth', 0.05);
    return true;
  }
  const map = MAPS[state.mapIndex];
  const bossDown = map.objective === 'boss' && !foes.some((f) => f.kind === 'warlord');
  const held = map.objective === 'hold' && state.holdRounds >= 3;
  if (!foes.length || bossDown || held) {
    if (state.mapIndex >= MAPS.length - 1) {
      state.mode = 'victory';
      blip(660, 0.4, 'triangle', 0.06);
    } else {
      // Heal half, draft a boon, march on.
      for (const h of state.heroes) {
        if (h.hp > 0) h.hp = Math.min(h.maxHp, h.hp + Math.ceil(h.maxHp / 2));
      }
      const pool = BOONS.filter((b) => !state.boonNames.includes(b.name));
      state.boonChoices = [];
      while (state.boonChoices.length < 3 && pool.length) {
        state.boonChoices.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
      }
      state.mode = 'boon';
      blip(520, 0.3, 'triangle', 0.05);
    }
    return true;
  }
  return false;
}

function onDeath(unit, by) {
  burst(unit, unit.side === 'hero' ? '#ffd98a' : '#ff5a4f');
  floatText(unit, unit.side === 'hero' ? `${unit.name} falls!` : `${unit.cls} defeated!`, '#ffffff', 19);
  logLine(unit.side === 'hero' ? `✕ ${unit.name} falls to ${by}.` : `✕ ${unit.cls} defeated by ${by}.`);
  if (unit.side === 'foe') state.stats.kills += 1;
  else state.stats.fallen += 1;
  blip(unit.side === 'hero' ? 180 : 320, 0.25, 'sawtooth', 0.045);
}

function faceToward(unit, x, y) {
  const dx = Math.sign(x - unit.x);
  const dy = Math.sign(y - unit.y);
  if (Math.abs(x - unit.x) >= Math.abs(y - unit.y) && dx) unit.facing = { x: dx, y: 0 };
  else if (dy) unit.facing = { x: 0, y: dy };
}

// Animated slide along the path, then a callback. Fast enough to feel snappy.
function slideUnit(unit, path, done) {
  if (!path || path.length < 2) { done(); return; }
  let i = 1;
  const step = () => {
    const from = path[i - 1];
    const to = path[i];
    faceToward(unit, to.x, to.y);
    const t0 = performance.now();
    const anim = (now) => {
      const t = Math.min(1, (now - t0) / 130);
      unit.slideX = (to.x - from.x) * TILE * t;
      unit.slideY = (to.y - from.y) * TILE * t;
      if (t < 1) requestAnimationFrame(anim);
      else {
        unit.x = to.x; unit.y = to.y;
        unit.slideX = 0; unit.slideY = 0;
        i += 1;
        if (i < path.length) step();
        else done();
      }
    };
    requestAnimationFrame(anim);
  };
  // Start from the first tile so the slide reads correctly.
  unit.x = path[0].x; unit.y = path[0].y;
  step();
}

function moveActiveTo(x, y, done) {
  const u = state.active;
  const reach = state.reach || reachableTiles(state, u);
  const path = pathTo(reach, x, y);
  if (!path) { done(false); return; }
  state.undoFrom = { x: u.x, y: u.y };
  slideUnit(u, path, () => {
    state.moved = true;
    blip(240, 0.05, 'triangle', 0.02);
    done(true);
  });
}

// One strike, with hit roll, crit, counter, and the reason read aloud in the
// log so a miss always explains itself.
function strike(attacker, defender, opts = {}) {
  faceToward(attacker, defender.x, defender.y);
  const fc = forecastAttack(state, attacker, defender, {
    hitBonus: attacker.side === 'hero' ? state.boons.keen : 0,
    dmgBonus: opts.dmgBonus || 0,
  });
  const ranged = manhattan(attacker, defender) > 1;
  if (ranged) {
    state.fx.push({
      kind: 'shot', color: attacker.side === 'hero' ? '#ffd98a' : '#c9ff8a',
      x1: BOARD_X + attacker.x * TILE + 32, y1: BOARD_Y + attacker.y * TILE + 26,
      x2: BOARD_X + defender.x * TILE + 32, y2: BOARD_Y + defender.y * TILE + 26,
      born: performance.now(), life: 320,
    });
  } else {
    state.fx.push({
      kind: 'slash', color: '#ffffff',
      x: BOARD_X + defender.x * TILE + 32, y: BOARD_Y + defender.y * TILE + 32,
      born: performance.now(), life: 340,
    });
  }
  const roll = rng() * 100;
  if (roll > fc.hit) {
    floatText(defender, 'MISS', '#b8aed4', 20);
    const why = fc.reasons.find((r) => r.includes('cover')) || 'the angle was wrong';
    logLine(`${attacker.name} misses ${defender.name} (${fc.hit}% — ${why}).`);
    blip(190, 0.08, 'square', 0.03);
    return { hit: false, fc };
  }
  const crit = rng() * 100 < fc.crit;
  const dmg = crit ? fc.critDmg : fc.dmg;
  const res = applyDamage(defender, dmg);
  defender.flashUntil = performance.now() + 180;
  floatText(defender, crit ? `CRIT -${dmg}!` : `-${dmg}`, crit ? '#ffe14f' : '#ffffff', crit ? 26 : 21);
  burst(defender, crit ? '#ffe14f' : '#ffb03c');
  if (attacker.side === 'hero') state.stats.dealt += dmg;
  else state.stats.taken += dmg;
  logLine(`${attacker.name} hits ${defender.name} for ${dmg}${crit ? ' (CRIT)' : ''}${fc.flank !== 'front' ? ` — ${fc.flank} attack` : ''}${res.absorbed ? ` (${res.absorbed} shielded)` : ''}.`);
  blip(crit ? 520 : 380, 0.09, 'square', 0.045);
  if (attacker.ability.id === 'venom' && defender.hp > 0) {
    defender.status.poison = Math.max(defender.status.poison, 2);
    floatText(defender, 'Poisoned', '#6fd94f', 15);
  }
  if (res.died) onDeath(defender, attacker.name);
  return { hit: true, fc, dmg, died: res.died };
}

function counterStrike(defender, attacker, fc) {
  if (!fc.counter || defender.hp <= 0 || attacker.hp <= 0) return;
  faceToward(defender, attacker.x, attacker.y);
  if (rng() * 100 > fc.counter.hit) {
    floatText(attacker, 'counter miss', '#b8aed4', 15);
    logLine(`${defender.name} counters — and misses.`);
    return;
  }
  const res = applyDamage(attacker, fc.counter.dmg);
  attacker.flashUntil = performance.now() + 180;
  floatText(attacker, `counter -${fc.counter.dmg}`, '#ff9a5a', 17);
  if (attacker.side === 'hero') state.stats.taken += fc.counter.dmg;
  else state.stats.dealt += fc.counter.dmg;
  logLine(`${defender.name} counters ${attacker.name} for ${fc.counter.dmg}.`);
  if (res.died) onDeath(attacker, defender.name + '’s counter');
}

function finishActivation() {
  const u = state.active;
  if (u && u.hp > 0) {
    const bite = emberBite(state, u, u.side === 'foe' ? state.boons.burn : 0);
    if (bite) {
      floatText(u, bite.label, '#ff7a3c', 17);
      logLine(`${u.name} ends the turn in ember — ${bite.label}.`);
      if (u.hp <= 0) onDeath(u, 'the ember ground');
    }
    if (u.status.slow > 0) u.status.slow -= 1;
  }
  state.busy = false;
  state.phase = 'move';
  state.targetTiles = null;
  state.forecastTarget = null;
  refreshDanger();
  setTimeout(nextActivation, 260);
}

// --- Abilities ---------------------------------------------------------------

function useAbility(u, targetTile) {
  const ab = u.ability;
  u.cd = Math.max(1, ab.cd - (u.side === 'hero' ? state.boons.cdCut : 0));
  const target = targetTile ? unitAt(state, targetTile.x, targetTile.y) : null;
  if (ab.id === 'shieldwall' || ab.id === 'bulwark') {
    const amount = ab.id === 'shieldwall' ? 7 : 6;
    for (const ally of living(state.units, u.side)) {
      if (manhattan(ally, u) <= 1) {
        ally.shield += amount;
        floatText(ally, `⛨ +${amount}`, '#7ac9ff', 17);
      }
    }
    logLine(`${u.name} raises ${ab.name} — the line hardens.`);
    blip(300, 0.15, 'triangle', 0.05);
  } else if (ab.id === 'pierce' && target) {
    const dx = Math.sign(target.x - u.x);
    const dy = Math.sign(target.y - u.y);
    const behind = unitAt(state, target.x + dx, target.y + dy);
    const r = strike(u, target, { dmgBonus: 2 });
    if (behind && behind.side !== u.side && behind.hp > 0) {
      logLine(`The pike carries through to ${behind.name}!`);
      strike(u, behind, { dmgBonus: 0 });
    }
    if (r.hit) counterStrike(target, u, r.fc);
  } else if (ab.id === 'mark' && target) {
    target.status.mark = 2;
    target.status.slow = Math.max(target.status.slow, 1);
    floatText(target, '◎ Marked + pinned', '#ffe14f', 17);
    logLine(`${u.name} pins ${target.name} — marked for +4 damage, movement halved.`);
    blip(700, 0.1, 'square', 0.04);
  } else if (ab.id === 'ignite' && targetTile) {
    const lit = igniteTiles(state, targetTile.x, targetTile.y, 1);
    state.stats.ignited += lit.length;
    for (const t of lit) {
      const caught = unitAt(state, t.x, t.y);
      state.fx.push({
        kind: 'burst', color: '#ff7a3c', seed: rng() * 6,
        x: BOARD_X + t.x * TILE + 32, y: BOARD_Y + t.y * TILE + 32,
        born: performance.now(), life: 650,
      });
      if (caught && caught.side !== u.side) {
        caught.status.burn = Math.max(caught.status.burn, 2);
        floatText(caught, 'Burning!', '#ff7a3c', 16);
      }
    }
    logLine(`${u.name} ignites the ground — ${lit.length} tiles ablaze. Fire is a wall now.`);
    blip(160, 0.3, 'sawtooth', 0.05);
  } else if (ab.id === 'mend' && target) {
    const healed = Math.min(12, target.maxHp - target.hp);
    target.hp += healed;
    target.status.burn = 0;
    target.status.poison = 0;
    floatText(target, `+${healed} HP`, '#8fd94f', 21);
    burst(target, '#8fd94f');
    logLine(`${u.name} mends ${target.name} for ${healed} and cleanses the flames.`);
    blip(560, 0.18, 'triangle', 0.05);
  } else if (ab.id === 'emberwave') {
    const lit = igniteTiles(state, u.x, u.y, 1);
    state.stats.ignited += lit.length;
    for (const h of living(state.units, 'hero')) {
      if (manhattan(h, u) <= 2) {
        h.status.burn = Math.max(h.status.burn, 2);
        floatText(h, 'Burning!', '#ff7a3c', 16);
      }
    }
    banner('EMBER WAVE', '#ff5a4f', 1100);
    logLine(`${u.name} unleashes an Ember Wave — the throne room burns.`);
    blip(120, 0.4, 'sawtooth', 0.055);
  }
}

// --- Enemy activation ----------------------------------------------------------

function enemyAct(foe) {
  if (state.mode !== 'battle' || foe.hp <= 0 || state.active !== foe) { state.busy = false; return; }
  const plan = chooseEnemyAction(state, foe);
  state.inspect = foe;
  const reach = reachableTiles(state, foe);
  const path = pathTo(reach, plan.moveTo.x, plan.moveTo.y);
  slideUnit(foe, path && path.length > 1 ? path : [{ x: foe.x, y: foe.y }], () => {
    setTimeout(() => {
      if (plan.ability) {
        useAbility(foe, plan.target ? { x: plan.target.x, y: plan.target.y } : null);
        if (plan.ability === 'slam' && plan.target && plan.target.hp > 0) {
          const r = strike(foe, plan.target, { dmgBonus: 1 });
          if (r.hit && plan.target.hp > 0) {
            const dx = Math.sign(plan.target.x - foe.x);
            const dy = Math.sign(plan.target.y - foe.y);
            const nx = plan.target.x + dx, ny = plan.target.y + dy;
            if (nx >= 0 && ny >= 0 && nx < GRID_W && ny < GRID_H
              && !unitAt(state, nx, ny) && state.grid[ny][nx] !== '#' && state.grid[ny][nx] !== '~') {
              plan.target.x = nx; plan.target.y = ny;
              floatText(plan.target, 'Shoved!', '#ffb03c', 16);
              logLine(`${plan.target.name} is slammed back a tile.`);
            }
          }
          if (r.hit) counterStrike(plan.target, foe, r.fc);
        }
      } else if (plan.target && plan.target.hp > 0) {
        const r = strike(foe, plan.target);
        // Stinger flurry: a second fang from behind.
        if (foe.ability.id === 'flurry' && foe.cd <= 0 && r.fc.flank === 'back' && plan.target.hp > 0) {
          foe.cd = foe.ability.cd;
          logLine(`${foe.name} strikes again from the shadows!`);
          strike(foe, plan.target, { dmgBonus: -2 });
        }
        if (r.hit) counterStrike(plan.target, foe, r.fc);
      } else {
        logLine(`${foe.name} advances, watching the line.`);
      }
      finishActivation();
    }, 340);
  });
}

// --- Player actions --------------------------------------------------------------

function beginTargeting(kind) {
  const u = state.active;
  if (!u || u.side !== 'hero' || state.acted || state.busy) return;
  if (kind === 'attack') {
    state.phase = 'target';
    state.targetTiles = attackTiles(state, u);
  } else {
    if (u.cd > 0) { logLine(`${u.ability.name} is recharging (${u.cd} rounds).`); return; }
    const ab = u.ability;
    if (ab.range === 0) { // self ability resolves at once
      useAbility(u, null);
      state.acted = true;
      finishActivation();
      return;
    }
    state.phase = 'ability';
    const tiles = [];
    for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
      const d = manhattan(u, { x, y });
      if (d <= ab.range && d >= (ab.id === 'pierce' ? 1 : 0)) tiles.push({ x, y });
    }
    state.targetTiles = tiles;
  }
  blip(440, 0.05, 'square', 0.025);
}

function playerClickTile(x, y) {
  const u = state.active;
  const clicked = unitAt(state, x, y);
  if (clicked) state.inspect = clicked;
  if (!u || u.side !== 'hero' || state.busy || state.mode !== 'battle') return;
  state.cursor = { x, y };

  if (state.phase === 'move') {
    if (clicked && clicked.side === 'foe') {
      const fc = forecastAttack(state, u, clicked);
      if (fc.inRange && !state.acted) {
        state.forecastTarget = clicked;
        beginTargeting('attack');
        return;
      }
      state.forecastTarget = clicked;
      return;
    }
    if (!state.moved && state.reach && state.reach.has(key(x, y)) && !(x === u.x && y === u.y)) {
      state.busy = true;
      moveActiveTo(x, y, () => {
        state.busy = false;
        state.reach = reachableTiles(state, u);
        logLine(`${u.name} moves. Now attack, use ${u.ability.name}, or wait.`);
        refreshDanger();
      });
    }
    return;
  }
  if (state.phase === 'target') {
    if (clicked && clicked.side === 'foe' && state.targetTiles.some((t) => t.x === x && t.y === y)) {
      state.acted = true;
      const r = strike(u, clicked);
      setTimeout(() => {
        if (r.hit) counterStrike(clicked, u, r.fc);
        finishActivation();
      }, 380);
    } else {
      state.phase = 'move';
      state.targetTiles = null;
    }
    return;
  }
  if (state.phase === 'ability') {
    const inTiles = state.targetTiles.some((t) => t.x === x && t.y === y);
    const ab = u.ability;
    const valid = inTiles && (
      ab.id === 'ignite' ? true
      : ab.id === 'mend' ? clicked && clicked.side === 'hero'
      : clicked && clicked.side === 'foe'
    );
    if (valid) {
      state.acted = true;
      useAbility(u, { x, y });
      setTimeout(finishActivation, 420);
    } else {
      state.phase = 'move';
      state.targetTiles = null;
    }
  }
}

function applyBoon(boon) {
  state.boonNames.push(boon.name);
  for (const h of state.heroes) {
    if (boon.id === 'vigor') { h.maxHp += 6; h.hp = Math.min(h.maxHp, h.hp + 6); }
    if (boon.id === 'boots') h.mov += 1;
    if (boon.id === 'edge') h.atk += 1;
    if (boon.id === 'swift') h.spd += 2;
  }
  if (boon.id === 'keen') state.boons.keen += 8;
  if (boon.id === 'heart') state.boons.burn += 2;
  if (boon.id === 'ward') state.boons.ward += 6;
  if (boon.id === 'second') state.boons.cdCut += 1;
  logLine(`Boon claimed: ${boon.name}.`);
  startMap(state.mapIndex + 1);
}

// --- Input -----------------------------------------------------------------------

function eventTile(e) {
  const rect = canvas.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) / rect.width) * 1280;
  const my = ((e.clientY - rect.top) / rect.height) * 720;
  return { mx, my };
}
function tileFromMouse(mx, my) {
  const x = Math.floor((mx - BOARD_X) / TILE);
  const y = Math.floor((my - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H ? { x, y } : null;
}
function hitButton(mx, my, buttons) {
  return buttons.find((b) => mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) || null;
}

canvas.addEventListener('mousemove', (e) => {
  const { mx, my } = eventTile(e);
  state.hover = tileFromMouse(mx, my);
  if (state.mode === 'battle') {
    const b = hitButton(mx, my, actionButtons(state));
    state.hoverButton = b ? b.id : null;
    const u = state.active;
    if (state.hover && u && u.side === 'hero') {
      const over = unitAt(state, state.hover.x, state.hover.y);
      if (over) {
        state.inspect = over;
        state.forecastTarget = over.side === 'foe' ? over : state.forecastTarget;
      }
      state.hoverPath = state.phase === 'move' && !state.moved && state.reach
        ? pathTo(state.reach, state.hover.x, state.hover.y) : null;
    }
  } else if (state.mode === 'title') {
    const b = hitButton(mx, my, titleButtons());
    state.hoverButton = b ? b.id : null;
  } else if (state.mode === 'boon') {
    const b = hitButton(mx, my, boonCards(state));
    state.hoverButton = b ? b.id : null;
  }
});

canvas.addEventListener('click', (e) => {
  const { mx, my } = eventTile(e);
  if (state.helpOn) { state.helpOn = false; return; }
  if (state.mode === 'title') {
    const b = hitButton(mx, my, titleButtons());
    if (b) startCampaign(b.id === 'hard');
    return;
  }
  if (state.mode === 'boon') {
    const c = hitButton(mx, my, boonCards(state));
    if (c) applyBoon(c);
    return;
  }
  if (state.mode === 'victory' || state.mode === 'defeat') {
    if (hitButton(mx, my, [endButton()])) { state.mode = 'title'; }
    return;
  }
  const b = hitButton(mx, my, actionButtons(state));
  if (b && b.enabled) return pressButton(b.id);
  const t = tileFromMouse(mx, my);
  if (t) playerClickTile(t.x, t.y);
});

function pressButton(id) {
  const u = state.active;
  if (id === 'attack') beginTargeting('attack');
  else if (id === 'ability') beginTargeting('ability');
  else if (id === 'wait' && u && u.side === 'hero' && !state.busy) {
    logLine(`${u.name} waits, watching the ember line.`);
    finishActivation();
  } else if (id === 'undo' && state.undoFrom && !state.acted) {
    u.x = state.undoFrom.x; u.y = state.undoFrom.y;
    state.moved = false;
    state.phase = 'move';
    state.reach = reachableTiles(state, u);
    logLine(`${u.name} steps back.`);
  } else if (id === 'danger') {
    state.dangerOn = !state.dangerOn;
    refreshDanger();
  } else if (id === 'help') {
    state.helpOn = true;
  }
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (state.helpOn) { if (k === 'h' || k === 'escape') state.helpOn = false; return; }
  if (state.mode === 'title') {
    if (k === 'enter' || k === ' ') startCampaign(false);
    if (k === 'h') state.helpOn = true;
    return;
  }
  if (state.mode === 'boon') {
    const idx = ['1', '2', '3'].indexOf(k);
    if (idx >= 0 && state.boonChoices[idx]) applyBoon(state.boonChoices[idx]);
    return;
  }
  if (state.mode === 'victory' || state.mode === 'defeat') {
    if (k === 'enter' || k === ' ') state.mode = 'title';
    return;
  }
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: null };
  if (k === 'd' && !e.shiftKey && state.cursor) {
    // D is both "move right" (WASD) and danger toggle; danger wins, arrows move.
    state.dangerOn = !state.dangerOn;
    refreshDanger();
    return;
  }
  if (moves[k]) {
    state.cursor = {
      x: clamp(state.cursor.x + moves[k][0], 0, GRID_W - 1),
      y: clamp(state.cursor.y + moves[k][1], 0, GRID_H - 1),
    };
    state.hover = state.cursor;
    const over = unitAt(state, state.cursor.x, state.cursor.y);
    if (over) { state.inspect = over; if (over.side === 'foe') state.forecastTarget = over; }
    e.preventDefault();
    return;
  }
  if (k === 'enter') playerClickTile(state.cursor.x, state.cursor.y);
  else if (k === '1') beginTargeting('attack');
  else if (k === '2') beginTargeting('ability');
  else if (k === ' ') { pressButton('wait'); e.preventDefault(); }
  else if (k === 'u') pressButton('undo');
  else if (k === 'h') state.helpOn = true;
  else if (k === 'escape') {
    state.phase = 'move';
    state.targetTiles = null;
    state.forecastTarget = null;
  }
});

// --- Staged screenshot scenes -----------------------------------------------------
// ?shot=battle|ember|boon|boss builds a real mid-game state through the same
// code paths a player reaches, so screenshots are honest renders.

function stageShot(name) {
  startCampaign(false);
  if (name === 'battle') {
    // Round 2 at the ford: Sable flanked the Aegis, Wren marked it, forecast up.
    state.round = 2;
    const [brann, sable, wren, odile, mira] = state.heroes;
    Object.assign(brann, { x: 6, y: 4, hp: 31, shield: 7 });
    Object.assign(sable, { x: 8, y: 6, hp: 24, facing: { x: 1, y: 0 } });
    Object.assign(wren, { x: 5, y: 2, hp: 22 });
    Object.assign(odile, { x: 5, y: 5, hp: 19 });
    Object.assign(mira, { x: 3, y: 6, hp: 23 });
    const foes = living(state.units, 'foe');
    const aegis = foes.find((f) => f.kind === 'aegis');
    // Aegis in the ruins, facing away: backstab vs cover = a real 90% read.
    Object.assign(aegis, { x: 9, y: 6, hp: 24, facing: { x: 1, y: 0 } });
    aegis.status.mark = 2;
    const husks = foes.filter((f) => f.kind === 'husk');
    Object.assign(husks[0], { x: 9, y: 3, hp: 18 });
    husks[0].status.burn = 1;
    Object.assign(husks[1], { x: 7, y: 7, hp: 26 });
    state.order = buildTurnOrder(state.units);
    state.orderIndex = state.order.indexOf(sable);
    state.active = sable;
    state.inspect = sable;
    state.phase = 'target';
    state.targetTiles = attackTiles(state, sable);
    state.forecastTarget = aegis;
    state.hover = { x: 9, y: 6 };
    state.cursor = { x: 9, y: 6 };
    state.dangerOn = true;
    refreshDanger();
    state.log = [
      'Wren pins the Aegis — marked for +4 damage.',
      'Odile ignites the ford bank. Fire is a wall now.',
      'Sable slips behind the Aegis. Flank ready.',
    ];
    floatText(aegis, '◎ Marked', '#ffe14f', 16);
  } else if (name === 'ember') {
    startMap(1);
    state.round = 3;
    state.holdRounds = 2;
    const [brann, sable, wren, odile, mira] = state.heroes;
    Object.assign(brann, { x: 5, y: 3, hp: 26, shield: 7 });
    Object.assign(sable, { x: 7, y: 5, hp: 20 });
    Object.assign(wren, { x: 4, y: 2, hp: 18 });
    Object.assign(odile, { x: 6, y: 6, hp: 21 });
    Object.assign(mira, { x: 5, y: 5, hp: 23 });
    igniteTiles(state, 8, 3, 1);
    igniteTiles(state, 3, 6, 1);
    const foes = living(state.units, 'foe');
    foes.forEach((f, i) => {
      const spots = [[8, 3], [9, 4], [10, 7], [8, 5], [2, 1], [3, 7], [10, 1], [9, 6]];
      Object.assign(f, { x: spots[i][0], y: spots[i][1], hp: Math.ceil(f.maxHp * 0.7) });
    });
    foes[0].status.burn = 2;
    foes[1].status.poison = 1;
    state.order = buildTurnOrder(state.units);
    state.orderIndex = state.order.indexOf(odile);
    state.active = odile;
    state.inspect = odile;
    state.phase = 'ability';
    state.targetTiles = [];
    for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
      if (manhattan(odile, { x, y }) <= 3) state.targetTiles.push({ x, y });
    }
    state.hover = { x: 8, y: 4 };
    state.cursor = { x: 8, y: 4 };
    state.dangerOn = true;
    refreshDanger();
    state.log = [
      'Brann holds the shrine (2/3) behind his shieldwall.',
      'Ember spreads — the cinderwood catches fire!',
      'Odile lines up another Ignite. The lane is closing.',
    ];
  } else if (name === 'boon') {
    state.heroes.forEach((h, i) => { h.hp = [30, 22, 19, 17, 23][i]; });
    state.boonChoices = [BOONS[3], BOONS[1], BOONS[6]];
    state.mode = 'boon';
    state.hoverButton = 'heart';
  } else if (name === 'boss') {
    state.boonNames = ['Cinder Heart', 'Ashrunner Boots'];
    state.boons.burn = 2;
    for (const h of state.heroes) h.mov += 1;
    startMap(2);
    state.round = 4;
    const [brann, sable, wren, odile, mira] = state.heroes;
    Object.assign(brann, { x: 6, y: 4, hp: 27, shield: 7 });
    Object.assign(sable, { x: 4, y: 3, hp: 21 });
    Object.assign(wren, { x: 5, y: 5, hp: 20 });
    Object.assign(odile, { x: 8, y: 5, hp: 18 });
    Object.assign(mira, { x: 7, y: 6, hp: 23 });
    const foes = living(state.units, 'foe');
    const warlord = foes.find((f) => f.kind === 'warlord');
    Object.assign(warlord, { x: 5, y: 2, hp: 38, facing: { x: 0, y: 1 } });
    warlord.status.mark = 1;
    warlord.status.burn = 1;
    state.order = buildTurnOrder(state.units);
    state.orderIndex = state.order.indexOf(wren);
    state.active = wren;
    state.inspect = wren;
    state.phase = 'move';
    state.reach = reachableTiles(state, wren);
    state.hover = { x: 5, y: 4 };
    state.cursor = { x: 5, y: 4 };
    state.hoverPath = pathTo(state.reach, 5, 4);
    state.forecastTarget = warlord;
    state.dangerOn = true;
    refreshDanger();
    state.log = [
      'The Warlord unleashes an Ember Wave!',
      'Wren marks the Warlord from the ruins.',
      'Brann holds the shrine steps. One more round.',
    ];
  }
  state.banner = null; // staged scenes show the board, not the announcement
  state.busy = false;
}

const shot = params.get('shot');
if (shot) stageShot(shot);
else if (params.get('help')) state.helpOn = true;

function frame(now) {
  state.fx = state.fx.filter((fx) => now - fx.born < fx.life);
  drawGame(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for headless play-tests; harmless in the browser.
window.__emberline = { state, startCampaign, playerClickTile, pressButton, beginTargeting };
