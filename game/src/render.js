// EMBERLINE rendering: the board with its move/range/danger overlays, the
// initiative turn-order bar, the forecast panel that explains every number,
// and the title / boon-draft / victory screens. One job: draw the state.

import { GRID_W, GRID_H, TILE, BOARD_X, BOARD_Y, TERRAIN, MAPS, STATUS_INFO } from './data.js';
import { drawTerrainTile, drawUnitSprite, drawFlameIcon, tilePx } from './art.js';
import { key, forecastAttack, terrainAt } from './rules.js';

export const W = 1280;
export const H = 720;
const PANEL_X = 800;
const PANEL_W = 464;

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
export function text(ctx, str, x, y, size, color, align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function roundRect(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}

const ABILITY_SHORT = {
  shieldwall: 'Self + adjacent allies: 7 shield',
  pierce: 'Hits target + the foe behind it',
  mark: 'Mark: +4 dmg taken, pinned (rng 4)',
  ignite: 'Ignite a 3×3 patch (rng 3)',
  mend: 'Heal ally 12 + cleanse (rng 3)',
};

// Action buttons live in the right panel; main.js hit-tests the same rects.
export function actionButtons(state) {
  const u = state.active;
  const heroTurn = u && u.side === 'hero' && state.mode === 'battle' && !state.busy;
  const cd = u ? u.cd : 0;
  const defs = [
    { id: 'attack', label: '⚔ Attack', sub: u ? `${u.weapon} · rng ${u.range[0]}-${u.range[1]}` : '', enabled: heroTurn && !state.acted },
    { id: 'ability', label: `✦ ${u ? u.ability.name : 'Ability'}`, sub: cd > 0 ? `recharging · ${cd} round${cd > 1 ? 's' : ''}` : (u ? ABILITY_SHORT[u.ability.id] || '' : ''), enabled: heroTurn && !state.acted && cd <= 0 },
    { id: 'wait', label: '⏳ Wait', sub: 'End this hero’s turn (Space)', enabled: heroTurn },
    { id: 'undo', label: '↩ Undo move', sub: state.moved ? 'Step back before acting (U)' : 'No move to undo', enabled: heroTurn && state.moved && !state.acted },
    { id: 'danger', label: state.dangerOn ? '☠ Danger: ON' : '☠ Danger: off', sub: 'Tiles foes can hit next (D)', enabled: state.mode === 'battle' },
    { id: 'help', label: '? How to play', sub: 'Flanks, cover, ember, boons (H)', enabled: true },
  ];
  return defs.map((d, i) => ({
    ...d,
    x: PANEL_X + 14 + (i % 2) * 224,
    y: 252 + Math.floor(i / 2) * 62,
    w: 214, h: 54,
  }));
}

export function drawGame(ctx, state, time) {
  ctx.fillStyle = '#17141f';
  ctx.fillRect(0, 0, W, H);
  if (state.mode === 'title') return drawTitle(ctx, state, time);
  if (state.mode === 'boon') return drawBoonDraft(ctx, state, time);
  drawTopBar(ctx, state, time);
  drawBoard(ctx, state, time);
  drawPanel(ctx, state, time);
  drawBottomBar(ctx, state);
  if (state.mode === 'victory' || state.mode === 'defeat') drawEndOverlay(ctx, state, time);
  if (state.helpOn) drawHelp(ctx, state);
}

function drawTopBar(ctx, state, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, 76);
  grad.addColorStop(0, '#241c33');
  grad.addColorStop(1, '#1a1526');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 76);
  ctx.fillStyle = '#ff7a3c';
  ctx.fillRect(0, 74, W, 2);
  drawFlameIcon(ctx, 34, 38, 17, time);
  text(ctx, 'EMBERLINE', 58, 28, 26, '#ffd98a');
  text(ctx, MAPS[state.mapIndex].name, 58, 55, 14, '#b8aed4', 'left', 'normal');
  text(ctx, `ROUND ${state.round}`, 292, 30, 19, '#ffffff', 'center');
  if (state.mapIndex === 1) {
    text(ctx, `Shrine held ${state.holdRounds}/3`, 292, 56, 13, '#ffb03c', 'center');
  }
  // Initiative bar: who acts, in order, dead greyed, active ringed.
  text(ctx, 'TURN ORDER', 352, 16, 11, '#8a80a8');
  const order = state.order;
  order.forEach((u, i) => {
    const x = 352 + i * 56;
    const active = u === state.active && u.hp > 0;
    const done = state.orderIndex > i || u.hp <= 0;
    roundRect(ctx, x, 24, 50, 46, 8, active ? '#4a3418' : '#241e33', active ? '#ffb03c' : u.side === 'hero' ? '#5a4a2c' : '#5e2c2c');
    ctx.save();
    if (done) ctx.globalAlpha = 0.35;
    drawUnitSprite(ctx, u, x + 25, 46, time, { still: true, scale: 0.68 });
    ctx.restore();
    // mini HP
    ctx.fillStyle = '#111';
    ctx.fillRect(x + 5, 63, 40, 4);
    ctx.fillStyle = u.side === 'hero' ? '#8fd94f' : '#ff5a4f';
    ctx.fillRect(x + 5, 63, 40 * Math.max(0, u.hp / u.maxHp), 4);
    if (u.hp <= 0) text(ctx, '✕', x + 25, 46, 22, '#ff5a4f', 'center');
  });
  const foes = state.units.filter((u) => u.side === 'foe' && u.hp > 0).length;
  const heroes = state.units.filter((u) => u.side === 'hero' && u.hp > 0).length;
  text(ctx, `Heroes ${heroes}/5`, 1248, 26, 15, '#8fd94f', 'right');
  text(ctx, `Enemies ${foes}`, 1248, 50, 15, '#ff8a7a', 'right');
}

function drawBoard(ctx, state, time) {
  // Frame
  roundRect(ctx, BOARD_X - 6, BOARD_Y - 6, GRID_W * TILE + 12, GRID_H * TILE + 12, 10, '#241c33', '#4a3a5e');
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    drawTerrainTile(ctx, state.grid[y][x], x, y, time);
  }
  const active = state.active;
  const heroTurn = active && active.side === 'hero' && state.mode === 'battle';

  // Move range (blue) then attack range (red rim) — never hiding the board.
  if (heroTurn && state.phase === 'move' && state.reach) {
    for (const node of state.reach.values()) {
      const { px, py } = tilePx(node.x, node.y);
      ctx.fillStyle = 'rgba(80,160,255,0.15)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(140,200,255,0.8)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  }
  if (heroTurn && (state.phase === 'target' || state.phase === 'ability') && state.targetTiles) {
    for (const t of state.targetTiles) {
      const { px, py } = tilePx(t.x, t.y);
      ctx.fillStyle = state.phase === 'ability' ? 'rgba(255,230,150,0.20)' : 'rgba(255,70,60,0.26)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = state.phase === 'ability' ? '#ffb03c' : '#ff5a4f';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  }
  // Danger telegraph on top: purple rim + hatch, so it coexists with the
  // move/attack tints instead of hiding under them.
  if (state.dangerOn && state.danger) {
    for (const k of state.danger) {
      const [x, y] = k.split(',').map(Number);
      const { px, py } = tilePx(x, y);
      ctx.fillStyle = 'rgba(190,70,235,0.13)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(215,110,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px + 3, py + TILE - 3);
      ctx.lineTo(px + 16, py + TILE - 3);
      ctx.moveTo(px + 3, py + TILE - 3);
      ctx.lineTo(px + 3, py + TILE - 16);
      ctx.moveTo(px + TILE - 3, py + 3);
      ctx.lineTo(px + TILE - 16, py + 3);
      ctx.moveTo(px + TILE - 3, py + 3);
      ctx.lineTo(px + TILE - 3, py + 16);
      ctx.stroke();
    }
  }
  // Ignite preview: the 3x3 that would burn.
  if (state.hover && state.phase === 'ability' && active && active.ability.id === 'ignite') {
    ctx.fillStyle = 'rgba(255,122,60,0.45)';
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = state.hover.x + dx, y = state.hover.y + dy;
      if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) continue;
      const { px, py } = tilePx(x, y);
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
    }
  }
  // Path preview dots.
  if (state.hoverPath && state.hoverPath.length > 1) {
    ctx.fillStyle = '#ffffff';
    for (const p of state.hoverPath.slice(1)) {
      const { px, py } = tilePx(p.x, p.y);
      ctx.beginPath(); ctx.arc(px + 32, py + 32, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Objective marker on the shrine / boss.
  if (state.mapIndex === 1) {
    const { px, py } = tilePx(5, 3);
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(px - 2, py - 2, TILE * 2 + 4, TILE * 2 + 4);
    ctx.setLineDash([]);
    text(ctx, 'HOLD THE SHRINE', px + 64, py - 12, 13, '#ffd98a', 'center');
  }

  // Units, back row first.
  const sorted = state.units.filter((u) => u.hp > 0).slice().sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    const { px, py } = tilePx(u.x, u.y);
    const cx = px + 32 + (u.slideX || 0);
    const cy = py + 34 + (u.slideY || 0);
    if (u === active) {
      const pulse = 0.6 + Math.sin(time / 220) * 0.4;
      ctx.strokeStyle = `rgba(255,217,138,${pulse})`;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
      text(ctx, '▼', cx, py - 4 + Math.sin(time / 220) * 3, 16, '#ffd98a', 'center');
    }
    drawUnitSprite(ctx, u, cx, cy, time, { flash: u.flashUntil > time });
    drawUnitBars(ctx, u, px, py, time);
  }
  // Cursor / hover frame.
  const cur = state.hover || state.cursor;
  if (cur && state.mode === 'battle') {
    const { px, py } = tilePx(cur.x, cur.y);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    const c = 13;
    for (const [ox, oy, sx, sy] of [[0, 0, 1, 1], [TILE, 0, -1, 1], [0, TILE, 1, -1], [TILE, TILE, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(px + ox + sx * c, py + oy);
      ctx.lineTo(px + ox, py + oy);
      ctx.lineTo(px + ox, py + oy + sy * c);
      ctx.stroke();
    }
  }
  drawFx(ctx, state, time);
}

function drawUnitBars(ctx, u, px, py, time) {
  const w = 52;
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(px + 6, py + 52, w, 8);
  ctx.fillStyle = u.hp / u.maxHp > 0.35 ? (u.side === 'hero' ? '#8fd94f' : '#ff5a4f') : '#ffb03c';
  ctx.fillRect(px + 7, py + 53, (w - 2) * Math.max(0, u.hp / u.maxHp), 6);
  if (u.shield > 0) {
    ctx.fillStyle = '#7ac9ff';
    ctx.fillRect(px + 7, py + 53, (w - 2) * Math.min(1, u.shield / u.maxHp), 3);
  }
  text(ctx, `${u.hp}`, px + 32, py + 56, 10, '#ffffff', 'center');
  // Status pips above the head.
  const pips = [];
  if (u.status.burn) pips.push(['♨', STATUS_INFO.burn.color]);
  if (u.status.poison) pips.push(['☣', STATUS_INFO.poison.color]);
  if (u.status.mark) pips.push(['◎', STATUS_INFO.mark.color]);
  if (u.status.slow) pips.push(['⛓', STATUS_INFO.slow.color]);
  if (u.shield > 0) pips.push(['⛨', STATUS_INFO.shield.color]);
  pips.forEach(([g, col], i) => {
    text(ctx, g, px + 32 + (i - (pips.length - 1) / 2) * 15, py + 7, 13, col, 'center');
  });
  if (u.side === 'foe' && u.cls === 'Ember Warlord') {
    text(ctx, 'WARLORD', px + 32, py - 8, 11, '#ff8a7a', 'center');
  }
}

function drawFx(ctx, state, time) {
  for (const fx of state.fx) {
    const age = (time - fx.born) / fx.life;
    if (age < 0 || age > 1) continue;
    if (fx.kind === 'float') {
      ctx.globalAlpha = 1 - age * age;
      text(ctx, fx.label, fx.x, fx.y - age * 44, fx.size || 20, fx.color, 'center');
      ctx.globalAlpha = 1;
    } else if (fx.kind === 'shot') {
      const x = fx.x1 + (fx.x2 - fx.x1) * age;
      const y = fx.y1 + (fx.y2 - fx.y1) * age - Math.sin(age * Math.PI) * 26;
      ctx.fillStyle = fx.color;
      ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (fx.x2 - fx.x1) * 0.06, y + 8); ctx.stroke();
    } else if (fx.kind === 'burst') {
      ctx.globalAlpha = 1 - age;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + fx.seed;
        const r = 8 + age * 34;
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.arc(fx.x + Math.cos(a) * r, fx.y + Math.sin(a) * r - age * 14, 3.5 - age * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (fx.kind === 'slash') {
      ctx.globalAlpha = 1 - age;
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 5 - age * 3;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 26, -0.9 + age * 1.6, 0.4 + age * 1.6);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  if (state.banner && time < state.banner.until) {
    const a = Math.min(1, (state.banner.until - time) / 400);
    ctx.globalAlpha = a;
    roundRect(ctx, 190, 330, 420, 64, 12, 'rgba(20,14,30,0.88)', state.banner.color);
    text(ctx, state.banner.label, 400, 362, 30, state.banner.color, 'center');
    ctx.globalAlpha = 1;
  }
}

function drawPanel(ctx, state, time) {
  roundRect(ctx, PANEL_X, BOARD_Y, PANEL_W, GRID_H * TILE, 10, '#201a2e', '#4a3a5e');
  const u = state.inspect || state.active;
  if (!u) return;
  // Unit card.
  roundRect(ctx, PANEL_X + 14, BOARD_Y + 12, PANEL_W - 28, 140, 10, '#2a2138', u.side === 'hero' ? '#8a6a2c' : '#8a3a3a');
  drawUnitSprite(ctx, u, PANEL_X + 62, BOARD_Y + 74, time, { still: true });
  const who = u.side === 'hero' ? `${u.name} · ${u.cls}` : u.cls;
  text(ctx, who, PANEL_X + 112, BOARD_Y + 36, 23, '#ffffff');
  text(ctx, u.side === 'hero' ? `“${u.quote}”` : `${u.ability.name}: ${u.ability.blurb}`, PANEL_X + 112, BOARD_Y + 60, 12.5, '#b8aed4', 'left', 'italic');
  // HP bar
  ctx.fillStyle = '#111';
  ctx.fillRect(PANEL_X + 112, BOARD_Y + 74, 300, 16);
  ctx.fillStyle = u.side === 'hero' ? '#8fd94f' : '#ff5a4f';
  ctx.fillRect(PANEL_X + 113, BOARD_Y + 75, 298 * Math.max(0, u.hp / u.maxHp), 14);
  if (u.shield > 0) {
    ctx.fillStyle = '#7ac9ff';
    ctx.fillRect(PANEL_X + 113, BOARD_Y + 75, 298 * Math.min(1, u.shield / u.maxHp), 6);
  }
  text(ctx, `HP ${u.hp}/${u.maxHp}${u.shield ? `  ⛨${u.shield}` : ''}`, PANEL_X + 262, BOARD_Y + 82, 13, '#ffffff', 'center');
  const stats = `ATK ${u.atk}   DEF ${u.def}   MOV ${u.mov}   SPD ${u.spd}   RNG ${u.range[0]}-${u.range[1]}`;
  text(ctx, stats, PANEL_X + 112, BOARD_Y + 108, 15, '#ffd98a');
  const terr = terrainAt(state, u.x, u.y);
  const statusBits = Object.entries(u.status).filter(([, v]) => v > 0).map(([k]) => STATUS_INFO[k].label);
  text(ctx, `On ${terr.name}${statusBits.length ? ' · ' + statusBits.join(', ') : ''} · ${u.weapon}`, PANEL_X + 112, BOARD_Y + 130, 13, '#b8aed4', 'left', 'normal');
  if (u === state.active) {
    text(ctx, u.side === 'hero' ? 'YOUR MOVE' : 'ENEMY TURN', PANEL_X + PANEL_W - 24, BOARD_Y + 30, 13, u.side === 'hero' ? '#8fd94f' : '#ff8a7a', 'right');
  }

  // Buttons.
  for (const b of actionButtons(state)) {
    const hot = state.hoverButton === b.id && b.enabled;
    roundRect(ctx, b.x, b.y, b.w, b.h, 9, b.enabled ? (hot ? '#4a3418' : '#33264a') : '#241e33', b.enabled ? '#ffb03c' : '#3a3252');
    text(ctx, b.label, b.x + 14, b.y + 19, 16, b.enabled ? '#ffffff' : '#6e6488');
    text(ctx, truncate(b.sub, 40), b.x + 14, b.y + 40, 11, b.enabled ? '#b8aed4' : '#554c6e', 'left', 'normal');
  }

  drawForecastOrTerrain(ctx, state, time);
  drawLog(ctx, state);
}

function truncate(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }

function drawForecastOrTerrain(ctx, state, time) {
  const y = 448;
  const active = state.active;
  const target = state.forecastTarget;
  if (active && target && target !== active && target.side !== active.side) {
    const fc = forecastAttack(state, active, target, { hitBonus: active.side === 'hero' ? state.boons.keen : 0 });
    roundRect(ctx, PANEL_X + 14, y, PANEL_W - 28, 118, 10, '#33202a', '#ff5a4f');
    text(ctx, '⚔ FORECAST', PANEL_X + 28, y + 20, 15, '#ffb03c');
    text(ctx, `${active.side === 'hero' ? active.name : active.cls} → ${target.side === 'hero' ? target.name : target.cls}`, PANEL_X + PANEL_W - 28, y + 20, 14, '#ffffff', 'right');
    text(ctx, `${fc.hit}%`, PANEL_X + 70, y + 58, 34, fc.hit >= 75 ? '#8fd94f' : fc.hit >= 50 ? '#ffd98a' : '#ff8a7a', 'center');
    text(ctx, 'to hit', PANEL_X + 70, y + 86, 12, '#b8aed4', 'center', 'normal');
    text(ctx, `${fc.dmg}`, PANEL_X + 170, y + 58, 34, '#ffffff', 'center');
    text(ctx, `damage${fc.dmg >= target.hp + target.shield ? ' · LETHAL' : ''}`, PANEL_X + 170, y + 86, 12, fc.dmg >= target.hp + target.shield ? '#ff5a4f' : '#b8aed4', 'center', 'normal');
    text(ctx, `${fc.crit}%`, PANEL_X + 268, y + 58, 26, '#ffe14f', 'center');
    text(ctx, `crit → ${fc.critDmg}`, PANEL_X + 268, y + 86, 12, '#b8aed4', 'center', 'normal');
    if (fc.counter) {
      text(ctx, `${fc.counter.hit}%`, PANEL_X + 372, y + 58, 26, '#ff8a7a', 'center');
      text(ctx, `counter ${fc.counter.dmg}`, PANEL_X + 372, y + 86, 12, '#b8aed4', 'center', 'normal');
    } else {
      text(ctx, '—', PANEL_X + 372, y + 58, 26, '#6e6488', 'center');
      text(ctx, 'no counter', PANEL_X + 372, y + 86, 12, '#6e6488', 'center', 'normal');
    }
    const why = [fc.flank !== 'front' ? fc.flank.toUpperCase() + ' attack' : 'frontal', ...fc.reasons].join(' · ');
    text(ctx, why, PANEL_X + 28, y + 104, 12.5, '#ffd98a', 'left', 'normal');
    return;
  }
  const cur = state.hover || state.cursor || (active ? { x: active.x, y: active.y } : { x: 0, y: 0 });
  const ch = state.grid[cur.y][cur.x];
  const terr = TERRAIN[ch];
  roundRect(ctx, PANEL_X + 14, y, PANEL_W - 28, 118, 10, '#241e33', '#4a3a5e');
  ctx.save();
  ctx.translate(PANEL_X + 28 - BOARD_X, y + 16 - BOARD_Y);
  drawTerrainTile(ctx, ch, 0, 0, time);
  ctx.restore();
  text(ctx, terr.name, PANEL_X + 108, y + 34, 19, '#ffffff');
  wrapText(ctx, terr.blurb, PANEL_X + 108, y + 58, PANEL_W - 140, 14, '#b8aed4');
  text(ctx, `Objective: ${MAPS[state.mapIndex].objectiveText}`, PANEL_X + 28, y + 100, 13, '#ffd98a', 'left', 'normal');
}

function wrapText(ctx, str, x, y, maxW, size, color) {
  ctx.font = `normal ${size}px ${FONT}`;
  const words = str.split(' ');
  let line = '', ly = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      text(ctx, line.trim(), x, ly, size, color, 'left', 'normal');
      line = ''; ly += size + 4;
    }
    line += w + ' ';
  }
  if (line.trim()) text(ctx, line.trim(), x, ly, size, color, 'left', 'normal');
  return ly;
}

function drawLog(ctx, state) {
  const y = 578;
  roundRect(ctx, PANEL_X + 14, y, PANEL_W - 28, 66, 10, '#1a1526', '#3a3252');
  const lines = state.log.slice(-3);
  lines.forEach((line, i) => {
    text(ctx, truncate(line, 58), PANEL_X + 28, y + 16 + i * 19, 13, i === lines.length - 1 ? '#ffffff' : '#8a80a8', 'left', 'normal');
  });
}

function drawBottomBar(ctx, state) {
  const hint = state.mode !== 'battle' ? ''
    : state.busy ? 'The enemy is moving…'
    : state.phase === 'move' ? `Click a blue tile to move ${state.active?.name || ''} — or press 1 to attack from here, 2 for ${state.active?.ability.name || 'ability'}, Space to wait.`
    : state.phase === 'target' ? 'Click a red-rimmed enemy to strike. The forecast shows hit, damage, crit and counter. Esc to go back.'
    : state.phase === 'ability' ? `Click a gold tile to use ${state.active?.ability.name}. Esc to cancel.`
    : '';
  text(ctx, hint, 16, 682, 15, '#e8e3ff', 'left', 'normal');
  const legend = [['#50a0ff', 'move'], ['#ff5a4f', 'attack range'], ['#b43cdc', 'danger (D)'], ['#ff7a3c', 'ember burns'], ['#ffd98a', 'active unit']];
  let x = 16;
  for (const [col, label] of legend) {
    ctx.fillStyle = col;
    ctx.fillRect(x, 700, 14, 10);
    text(ctx, label, x + 19, 705, 12, '#b8aed4', 'left', 'normal');
    x += 24 + label.length * 7.2;
  }
  if (state.boonNames.length) {
    text(ctx, 'Boons: ' + state.boonNames.join(' · '), 1264, 705, 12, '#ffb03c', 'right', 'normal');
  }
}

// --- Screens ---------------------------------------------------------------

export function titleButtons() {
  return [
    { id: 'start', label: '▶  Begin the campaign', x: 440, y: 560, w: 400, h: 58 },
    { id: 'hard', label: '☠  Hard mode', x: 440, y: 630, w: 400, h: 46 },
  ];
}

function drawTitle(ctx, state, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#1a1026');
  grad.addColorStop(0.6, '#2a1626');
  grad.addColorStop(1, '#3a1a14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Ember rain.
  for (let i = 0; i < 70; i++) {
    const x = (i * 173 + ((time / 24) * (1 + (i % 3))) % 1400) % 1300 - 10;
    const y = (i * 97 + time / (14 + (i % 5) * 4)) % 740 - 10;
    ctx.fillStyle = i % 3 ? 'rgba(255,150,70,0.7)' : 'rgba(255,220,140,0.9)';
    ctx.fillRect(x, y, 2.5, 2.5);
  }
  drawFlameIcon(ctx, 640, 108, 44, time);
  text(ctx, 'EMBERLINE', 640, 190, 84, '#ffd98a', 'center');
  text(ctx, 'Five heroes. Three burning maps. Fire is a wall you draw.', 640, 238, 21, '#e8e3ff', 'center', 'normal');
  // The squad, silhouettes in a row.
  state.squadPreview.forEach((u, i) => {
    const x = 340 + i * 150;
    drawUnitSprite(ctx, u, x, 330, time);
    text(ctx, u.name, x, 382, 17, '#ffffff', 'center');
    text(ctx, u.cls, x, 404, 13, '#ffb03c', 'center', 'normal');
  });
  const cards = [
    ['⚔ Flank & forecast', 'Side and back attacks hit harder. Every strike previews hit, damage, crit, counter — and why.'],
    ['♨ Ember spreads', 'Ignite the woods. Burning ground bites, spreads into forest, and walls off whole lanes.'],
    ['✦ Boons & bosses', 'Draft a boon after each map: hold the shrine, then take the Warlord’s crown.'],
  ];
  cards.forEach(([title, body], i) => {
    const x = 90 + i * 380;
    roundRect(ctx, x, 438, 350, 96, 12, 'rgba(32,26,46,0.92)', '#5a4a7a');
    text(ctx, title, x + 18, 462, 17, '#ffd98a');
    wrapText(ctx, body, x + 18, 488, 316, 14, '#cfc6e8');
  });
  for (const b of titleButtons()) {
    const hot = state.hoverButton === b.id;
    roundRect(ctx, b.x, b.y, b.w, b.h, 12, hot ? '#6e3410' : '#4a2410', '#ffb03c');
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, b.id === 'start' ? 24 : 18, '#ffe9c9', 'center');
  }
  text(ctx, 'Mouse + keyboard · Enter to start · H for how to play', 640, 700, 13, '#8a80a8', 'center', 'normal');
  if (state.helpOn) drawHelp(ctx, state);
}

export function boonCards(state) {
  return state.boonChoices.map((b, i) => ({ ...b, x: 90 + i * 380, y: 300, w: 350, h: 168 }));
}

function drawBoonDraft(ctx, state, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#14261c');
  grad.addColorStop(1, '#1a1526');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  text(ctx, '✦ MAP CLEARED ✦', 640, 70, 44, '#8fd94f', 'center');
  text(ctx, `${MAPS[state.mapIndex].name} is yours. The squad catches its breath (+50% HP).`, 640, 112, 18, '#e8e3ff', 'center', 'normal');
  text(ctx, 'Choose one boon — it lasts the whole campaign:', 640, 152, 18, '#ffd98a', 'center');
  // Squad roster with HP.
  state.heroes.forEach((u, i) => {
    const x = 240 + i * 170;
    roundRect(ctx, x - 70, 182, 140, 92, 10, '#201a2e', '#4a3a5e');
    drawUnitSprite(ctx, u, x, 220, time, { still: true, scale: 0.8 });
    text(ctx, `${u.name} · ${u.cls}`, x, 248, 13, '#ffffff', 'center');
    ctx.fillStyle = '#111'; ctx.fillRect(x - 52, 258, 104, 8);
    ctx.fillStyle = '#8fd94f'; ctx.fillRect(x - 51, 259, 102 * Math.max(0, u.hp / u.maxHp), 6);
  });
  boonCards(state).forEach((c, i) => {
    const hot = state.hoverButton === c.id;
    roundRect(ctx, c.x, c.y, c.w, c.h, 14, hot ? '#3a2c14' : '#241e33', '#ffb03c');
    text(ctx, c.icon, c.x + c.w / 2, c.y + 44, 42, '#ffb03c', 'center');
    text(ctx, c.name, c.x + c.w / 2, c.y + 92, 24, '#ffffff', 'center');
    wrapText(ctx, c.blurb, c.x + 30, c.y + 122, c.w - 60, 16, '#cfc6e8');
    text(ctx, `press ${i + 1}`, c.x + c.w - 18, c.y + c.h - 16, 12, '#8a80a8', 'right', 'normal');
  });
  const next = MAPS[state.mapIndex + 1];
  if (next) {
    text(ctx, `Next: ${next.name} — ${next.objectiveText}`, 640, 512, 18, '#ffd98a', 'center');
    text(ctx, next.intro, 640, 542, 15, '#b8aed4', 'center', 'normal');
  }
  text(ctx, 'Click a boon, or press 1 · 2 · 3 — boons stack for the whole campaign', 640, 596, 14, '#8a80a8', 'center', 'normal');
}

function drawEndOverlay(ctx, state, time) {
  ctx.fillStyle = 'rgba(10,8,18,0.72)';
  ctx.fillRect(0, 0, W, H);
  const win = state.mode === 'victory';
  drawFlameIcon(ctx, 640, 170, 40, time);
  text(ctx, win ? 'THE EMBER IS YOURS' : 'THE LINE BREAKS', 640, 252, 56, win ? '#ffd98a' : '#ff8a7a', 'center');
  text(ctx, win
    ? 'The Warlord’s crown cools in the ash. The valley can grow green again.'
    : 'The squad falls, but embers remember. Re-form the line and try again.',
  640, 300, 18, '#e8e3ff', 'center', 'normal');
  const s = state.stats;
  const rows = [
    ['Rounds fought', s.rounds], ['Enemies defeated', s.kills], ['Heroes fallen', s.fallen],
    ['Damage dealt', s.dealt], ['Damage taken', s.taken], ['Tiles ignited', s.ignited],
    ['Boons claimed', state.boonNames.join(', ') || 'none'],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, 470, 352 + i * 32, 17, '#b8aed4', 'right', 'normal');
    text(ctx, String(v), 490, 352 + i * 32, 17, '#ffffff');
  });
  roundRect(ctx, 490, 592, 300, 54, 12, '#4a2410', '#ffb03c');
  text(ctx, win ? '▶ Play again' : '↺ Try again', 640, 619, 22, '#ffe9c9', 'center');
}

export function endButton() { return { id: 'again', x: 490, y: 592, w: 300, h: 54 }; }

function drawHelp(ctx, state) {
  ctx.fillStyle = 'rgba(10,8,18,0.82)';
  ctx.fillRect(0, 0, W, H);
  roundRect(ctx, 240, 70, 800, 580, 16, '#201a2e', '#ffb03c');
  text(ctx, 'HOW TO PLAY EMBERLINE', 640, 112, 30, '#ffd98a', 'center');
  const lines = [
    ['Turn order', 'Speed decides. The bar up top shows who acts next — heroes and foes interleaved.'],
    ['Move, then act', 'Click a blue tile to move (terrain costs differ), then Attack, use an Ability, or Wait. Undo steps back.'],
    ['Forecast', 'Hover an enemy in range: hit %, damage, crit and counter, with the reasons spelled out.'],
    ['Flanking', 'Units face where they last moved or struck. Side +15% hit/+2 dmg, back +25%/+4 and big crits.'],
    ['Cover & height', 'Forest and ruins cut enemy accuracy. Hills add hit and bow range. Mud slows, walls block shots.'],
    ['Ember', 'Odile ignites 3×3. Ember ground deals 3 to whoever ends a turn in it and spreads into forest each round.'],
    ['Combos', 'Wren marks (+4 dmg taken), Sable pierces a line, Brann shields the front, Mira mends and cleanses.'],
    ['Danger', 'Press D to see every tile foes can hit next activation. Plan around the purple.'],
    ['Campaign', 'Rout the ford, hold the shrine, kill the Warlord. Draft a boon after each map.'],
    ['Keys', 'Arrows/WASD cursor · Enter confirm · 1 attack · 2 ability · Space wait · U undo · D danger · H help'],
  ];
  lines.forEach(([k, v], i) => {
    text(ctx, k, 280, 162 + i * 46, 16, '#ffb03c');
    wrapText(ctx, v, 420, 162 + i * 46, 580, 14.5, '#e8e3ff');
  });
  text(ctx, 'Click anywhere or press H / Esc to close', 640, 622, 14, '#8a80a8', 'center', 'normal');
}
