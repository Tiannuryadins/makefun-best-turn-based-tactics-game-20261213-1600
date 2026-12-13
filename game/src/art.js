// EMBERLINE art: every tile and every unit drawn in code on canvas. Terrain
// reads at a glance (forest is trees, hill is chevrons, ember is flame), and
// each class has a silhouette you can name from across the board — shield,
// lance, bow, flame, staff against husk, stinger, spitter, aegis, warlord.

import { TILE, BOARD_X, BOARD_Y } from './data.js';

export const tilePx = (x, y) => ({ px: BOARD_X + x * TILE, py: BOARD_Y + y * TILE });

// Small deterministic hash so trees and stones sit still between frames.
function hash(x, y, n) {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

const GROUND = {
  '.': ['#3d3830', '#45403a'], F: ['#2e4030', '#354a36'], H: ['#57503c', '#605842'],
  R: ['#4a464e', '#524e58'], M: ['#4a3d2c', '#54452f'], '~': ['#1d3a4a', '#22465a'],
  B: ['#6b5233', '#755a38'], '#': ['#2c2c34', '#34343e'], S: ['#5a4632', '#645036'],
  E: ['#4a2418', '#552a1a'],
};

export function drawTerrainTile(ctx, ch, x, y, time) {
  const { px, py } = tilePx(x, y);
  const [a, b] = GROUND[ch] || GROUND['.'];
  ctx.fillStyle = (x + y) % 2 ? a : b;
  ctx.fillRect(px, py, TILE, TILE);
  // Speckle so big plains never look like empty paper.
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(px + 6 + hash(x, y, i) * 50, py + 6 + hash(y, x, i + 9) * 50, 3, 2);
  }
  if (ch === 'F') drawCinderwood(ctx, px, py, x, y, time);
  else if (ch === 'H') drawHill(ctx, px, py);
  else if (ch === 'R') drawRuins(ctx, px, py, x, y);
  else if (ch === 'M') drawMud(ctx, px, py, x, y);
  else if (ch === '~') drawWater(ctx, px, py, x, y, time);
  else if (ch === 'B') drawBridge(ctx, px, py);
  else if (ch === '#') drawBasalt(ctx, px, py, x, y);
  else if (ch === 'S') drawShrine(ctx, px, py, time);
  else if (ch === 'E') drawEmberGround(ctx, px, py, x, y, time);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawCinderwood(ctx, px, py, x, y, time) {
  for (let i = 0; i < 3; i++) {
    const tx = px + 14 + hash(x, y, i * 3) * 36;
    const ty = py + 40 + hash(y, x, i * 5) * 14;
    const sway = Math.sin(time / 900 + i + x) * 1.5;
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(tx - 2, ty - 8, 4, 10);
    ctx.fillStyle = i === 1 ? '#2f6b3a' : '#27592f';
    ctx.beginPath();
    ctx.moveTo(tx + sway, ty - 34);
    ctx.lineTo(tx - 13, ty - 6);
    ctx.lineTo(tx + 13, ty - 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3d8a4a';
    ctx.beginPath();
    ctx.moveTo(tx + sway, ty - 34);
    ctx.lineTo(tx - 7, ty - 16);
    ctx.lineTo(tx + 7, ty - 16);
    ctx.closePath(); ctx.fill();
  }
}

function drawHill(ctx, px, py) {
  ctx.strokeStyle = 'rgba(255,230,170,0.55)';
  ctx.lineWidth = 3;
  for (const [ox, oy, s] of [[32, 22, 15], [20, 42, 11], [44, 42, 11]]) {
    ctx.beginPath();
    ctx.moveTo(px + ox - s, py + oy + 8);
    ctx.lineTo(px + ox, py + oy - 8);
    ctx.lineTo(px + ox + s, py + oy + 8);
    ctx.stroke();
  }
}

function drawRuins(ctx, px, py, x, y) {
  ctx.fillStyle = '#8a8594';
  ctx.fillRect(px + 8, py + 30, 10, 26);
  ctx.fillRect(px + 44, py + 18, 10, 38);
  ctx.fillStyle = '#6e6a78';
  ctx.fillRect(px + 6, py + 26, 14, 6);
  ctx.fillRect(px + 42, py + 14, 14, 6);
  ctx.fillRect(px + 24, py + 48, 16, 7);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(px + 8 + hash(x, y, 1) * 4, py + 38, 3, 12);
}

function drawMud(ctx, px, py, x, y) {
  ctx.fillStyle = 'rgba(30,22,14,0.55)';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(px + 12 + hash(x, y, i) * 40, py + 14 + hash(y, x, i + 4) * 36, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWater(ctx, px, py, x, y, time) {
  ctx.strokeStyle = 'rgba(140,210,240,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const wy = py + 14 + i * 18 + Math.sin(time / 600 + x + i) * 2;
    ctx.beginPath();
    ctx.moveTo(px + 8, wy);
    ctx.quadraticCurveTo(px + 22, wy - 5, px + 36, wy);
    ctx.quadraticCurveTo(px + 48, wy + 5, px + 58, wy);
    ctx.stroke();
  }
}

function drawBridge(ctx, px, py) {
  ctx.fillStyle = '#1d3a4a';
  ctx.fillRect(px, py, TILE, 10);
  ctx.fillRect(px, py + TILE - 10, TILE, 10);
  ctx.fillStyle = '#8a6a42';
  for (let i = 0; i < 5; i++) ctx.fillRect(px + 4 + i * 12, py + 8, 9, TILE - 16);
  ctx.fillStyle = '#6b5233';
  ctx.fillRect(px, py + 6, TILE, 5);
  ctx.fillRect(px, py + TILE - 11, TILE, 5);
}

function drawBasalt(ctx, px, py, x, y) {
  ctx.fillStyle = '#3e3e4a';
  ctx.beginPath();
  ctx.moveTo(px + 6, py + 62); ctx.lineTo(px + 14, py + 14); ctx.lineTo(px + 32, py + 4);
  ctx.lineTo(px + 50, py + 16); ctx.lineTo(px + 58, py + 62); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#55555f';
  ctx.beginPath();
  ctx.moveTo(px + 32, py + 4); ctx.lineTo(px + 50, py + 16); ctx.lineTo(px + 58, py + 62);
  ctx.lineTo(px + 38, py + 62); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,122,60,0.7)';
  ctx.fillRect(px + 26 + hash(x, y, 2) * 10, py + 30, 2, 16);
}

function drawShrine(ctx, px, py, time) {
  ctx.fillStyle = '#8a6a42';
  ctx.fillRect(px + 10, py + 48, 44, 8);
  ctx.fillRect(px + 14, py + 22, 6, 28);
  ctx.fillRect(px + 44, py + 22, 6, 28);
  ctx.fillRect(px + 8, py + 14, 48, 8);
  const flick = Math.sin(time / 140) * 2;
  const grad = ctx.createRadialGradient(px + 32, py + 38, 2, px + 32, py + 38, 20);
  grad.addColorStop(0, 'rgba(255,220,140,0.95)');
  grad.addColorStop(0.5, 'rgba(255,140,50,0.75)');
  grad.addColorStop(1, 'rgba(255,90,30,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(px + 32, py + 38, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.moveTo(px + 32 + flick, py + 22);
  ctx.quadraticCurveTo(px + 40, py + 36, px + 32, py + 46);
  ctx.quadraticCurveTo(px + 24, py + 36, px + 32 + flick, py + 22);
  ctx.fill();
}

function drawEmberGround(ctx, px, py, x, y, time) {
  ctx.fillStyle = 'rgba(20,10,6,0.6)';
  ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
  for (let i = 0; i < 5; i++) {
    const fx = px + 10 + hash(x, y, i * 7) * 44;
    const fy = py + 48 - hash(y, x, i * 3) * 10;
    const h = 14 + Math.sin(time / 160 + i * 2 + x) * 5 + hash(x, y, i) * 10;
    ctx.fillStyle = i % 2 ? '#ff7a3c' : '#ffb03c';
    ctx.beginPath();
    ctx.moveTo(fx, fy - h);
    ctx.quadraticCurveTo(fx + 6, fy - h / 2, fx, fy);
    ctx.quadraticCurveTo(fx - 6, fy - h / 2, fx, fy - h);
    ctx.fill();
  }
  ctx.fillStyle = '#ffe14f';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(px + 8 + hash(x, y, i + 20) * 48, py + 50 - ((time / 30 + i * 17) % 40), 2, 2);
  }
}

// --- Units ---------------------------------------------------------------
// Drawn facing right; flip = -1 mirrors. cx/cy = tile centre, s = scale.

export function drawUnitSprite(ctx, unit, cx, cy, time, opts = {}) {
  const flip = (unit.facing && unit.facing.x < 0) ? -1 : 1;
  const bob = opts.still ? 0 : Math.sin(time / 420 + (unit.bobSeed || 0)) * 1.6;
  const hurt = opts.flash ? '#ffffff' : null;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(flip * (opts.scale || 1), opts.scale || 1);
  // Ground shadow + side ring: gold for heroes, blood-red for foes.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(0, 24 - bob, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === 'hero' ? '#ffd98a' : '#ff5a4f';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(0, 24 - bob, 18, 6.5, 0, 0, Math.PI * 2); ctx.stroke();

  const body = hurt || unit.color;
  const trim = hurt || unit.trim;
  const skin = hurt || (unit.side === 'hero' ? '#f2c79b' : '#b8a888');
  const draw = SPRITES[unit.glyph] || SPRITES.husk;
  draw(ctx, body, trim, skin, time);
  ctx.restore();
}

function torso(ctx, body, trim, w = 13, h = 20) {
  ctx.fillStyle = trim;
  ctx.fillRect(-w / 2 - 2, 6, 6, 16); // legs
  ctx.fillRect(w / 2 - 4, 6, 6, 16);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-w / 2, -12); ctx.lineTo(w / 2, -12); ctx.lineTo(w / 2 - 2, 10); ctx.lineTo(-w / 2 + 2, 10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(-w / 2, 4, w, 4); // belt
}

function head(ctx, skin, hair) {
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -19, 7.5, 0, Math.PI * 2); ctx.fill();
  if (hair) {
    ctx.fillStyle = hair;
    ctx.beginPath(); ctx.arc(0, -22, 7.5, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-7.5, -22, 4, 12);
  }
  ctx.fillStyle = '#222';
  ctx.fillRect(3, -20, 2.4, 2.4); // eye
}

const SPRITES = {
  shield(ctx, body, trim, skin) {
    torso(ctx, body, trim, 16, 22);
    head(ctx, skin, '#5a3a1e');
    ctx.fillStyle = '#c9c9d4'; // great helm crest
    ctx.fillRect(-2, -32, 5, 7);
    ctx.fillStyle = body; // the tower shield IS the silhouette
    ctx.beginPath();
    ctx.moveTo(8, -16); ctx.lineTo(24, -16); ctx.lineTo(24, 8); ctx.lineTo(16, 22); ctx.lineTo(8, 8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = trim; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffe14f';
    ctx.beginPath(); ctx.arc(16, -2, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a8a94'; ctx.lineWidth = 3.5; // maul over shoulder
    ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(-18, -22); ctx.stroke();
    ctx.fillStyle = '#6e6a78'; ctx.fillRect(-24, -30, 11, 9);
  },
  lance(ctx, body, trim, skin) {
    torso(ctx, body, trim, 12, 20);
    head(ctx, skin, '#1e2a3a');
    ctx.fillStyle = body; // wind scarf trailing
    ctx.beginPath();
    ctx.moveTo(-4, -14); ctx.quadraticCurveTo(-24, -18, -28, -6); ctx.quadraticCurveTo(-16, -8, -4, -8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#d9d9e4'; ctx.lineWidth = 3; // the long pike, diagonal
    ctx.beginPath(); ctx.moveTo(-14, 16); ctx.lineTo(26, -24); ctx.stroke();
    ctx.fillStyle = '#ffe14f';
    ctx.beginPath(); ctx.moveTo(26, -24); ctx.lineTo(20, -16); ctx.lineTo(28, -15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.fillRect(-8, -14, 16, 5); // pauldron band
  },
  bow(ctx, body, trim, skin) {
    torso(ctx, body, trim, 11, 20);
    head(ctx, skin, '#7a4a1e');
    ctx.fillStyle = trim; // hood point
    ctx.beginPath(); ctx.moveTo(-8, -24); ctx.lineTo(2, -34); ctx.lineTo(7, -22); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a5a2c'; ctx.lineWidth = 3.5; // bow arc
    ctx.beginPath(); ctx.arc(14, -6, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(14 + 17 * Math.cos(-1.25), -6 + 17 * Math.sin(-1.25));
    ctx.lineTo(14 + 17 * Math.cos(1.25), -6 + 17 * Math.sin(1.25));
    ctx.stroke();
    ctx.strokeStyle = '#e8e3d4'; ctx.lineWidth = 2; // nocked arrow
    ctx.beginPath(); ctx.moveTo(2, -6); ctx.lineTo(28, -6); ctx.stroke();
    ctx.fillStyle = trim; ctx.fillRect(-13, -16, 6, 16); // quiver
    ctx.fillStyle = '#e8e3d4'; ctx.fillRect(-12, -21, 2, 6); ctx.fillRect(-9, -20, 2, 5);
  },
  flame(ctx, body, trim, skin, time) {
    ctx.fillStyle = trim; // robe cone
    ctx.beginPath();
    ctx.moveTo(-13, 22); ctx.lineTo(-6, -12); ctx.lineTo(7, -12); ctx.lineTo(14, 22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-9, 22); ctx.lineTo(-4, -10); ctx.lineTo(5, -10); ctx.lineTo(10, 22);
    ctx.closePath(); ctx.fill();
    head(ctx, skin, '#3a1408');
    ctx.fillStyle = body; // flame-shaped hat
    const flick = Math.sin(time / 150) * 2;
    ctx.beginPath();
    ctx.moveTo(-9, -24); ctx.quadraticCurveTo(0 + flick, -44, 6, -26);
    ctx.quadraticCurveTo(10, -20, 8, -22); ctx.lineTo(-8, -22);
    ctx.closePath(); ctx.fill();
    const grad = ctx.createRadialGradient(18, -8, 1, 18, -8, 13); // cinder orb
    grad.addColorStop(0, '#fff2c9'); grad.addColorStop(0.5, '#ffb03c'); grad.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(18, -8, 13, 0, Math.PI * 2); ctx.fill();
  },
  staff(ctx, body, trim, skin, time) {
    ctx.fillStyle = body; // dawn robe
    ctx.beginPath();
    ctx.moveTo(-12, 22); ctx.lineTo(-6, -12); ctx.lineTo(7, -12); ctx.lineTo(13, 22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim;
    ctx.fillRect(-7, 2, 14, 4);
    head(ctx, skin, '#e8d98a');
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3.5; // tall staff
    ctx.beginPath(); ctx.moveTo(15, 22); ctx.lineTo(15, -26); ctx.stroke();
    const glow = 0.75 + Math.sin(time / 300) * 0.25;
    ctx.fillStyle = `rgba(255,225,140,${glow})`; // dawn cross
    ctx.fillRect(12.5, -34, 5, 14);
    ctx.fillRect(8, -30, 14, 5);
  },
  husk(ctx, body, trim, skin) {
    torso(ctx, body, trim, 20, 24);
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(2, -18, 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8e3d4'; // horns
    ctx.beginPath(); ctx.moveTo(-5, -24); ctx.lineTo(-14, -34); ctx.lineTo(-1, -27); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(9, -24); ctx.lineTo(16, -34); ctx.lineTo(12, -26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff4f4f'; ctx.fillRect(6, -20, 3, 3); // ember eye
    ctx.fillStyle = trim; // slab arms
    ctx.fillRect(10, -10, 9, 24);
    ctx.fillRect(-19, -10, 9, 24);
    ctx.fillStyle = '#6e6250';
    ctx.fillRect(8, 12, 13, 10); ctx.fillRect(-21, 12, 13, 10);
  },
  stinger(ctx, body, trim, skin) {
    torso(ctx, body, trim, 10, 19);
    head(ctx, skin, '#2c0f3a');
    ctx.fillStyle = body; // wing-like cloak shards
    ctx.beginPath(); ctx.moveTo(-4, -12); ctx.lineTo(-24, -26); ctx.lineTo(-16, -2); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-4, -4); ctx.lineTo(-22, 2); ctx.lineTo(-12, 12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8d9ff'; ctx.lineWidth = 3; // twin fangs
    ctx.beginPath(); ctx.moveTo(6, -2); ctx.lineTo(24, -14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, 6); ctx.lineTo(22, 14); ctx.stroke();
    ctx.fillStyle = '#ff4fd9'; ctx.fillRect(3, -21, 2.6, 2.6);
  },
  spitter(ctx, body, trim, skin, time) {
    torso(ctx, body, trim, 13, 20);
    head(ctx, skin, null);
    const pulse = 1 + Math.sin(time / 260) * 0.12;
    ctx.fillStyle = body; // the venom sac IS the silhouette
    ctx.beginPath(); ctx.ellipse(-13, -6, 10 * pulse, 13 * pulse, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(220,255,170,0.8)';
    ctx.beginPath(); ctx.arc(-16, -12, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = trim; ctx.lineWidth = 4; // spit tube arm
    ctx.beginPath(); ctx.moveTo(6, -4); ctx.lineTo(22, -10); ctx.stroke();
    ctx.fillStyle = '#c9ff8a';
    ctx.beginPath(); ctx.arc(24, -11, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c5e14'; ctx.fillRect(2, -20, 3, 3);
  },
  aegis(ctx, body, trim, skin) {
    torso(ctx, body, trim, 15, 22);
    head(ctx, skin, null);
    ctx.fillStyle = '#9aa4d9'; // full helm
    ctx.beginPath(); ctx.arc(0, -20, 8.5, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-8.5, -20, 17, 6);
    ctx.fillStyle = '#222'; ctx.fillRect(0, -18, 7, 2.5); // visor slit
    ctx.fillStyle = body; // wall shield, wider than the warden's
    ctx.fillRect(6, -20, 20, 42);
    ctx.strokeStyle = trim; ctx.lineWidth = 3; ctx.strokeRect(6, -20, 20, 42);
    ctx.strokeStyle = '#c9d4ff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(16, -16); ctx.lineTo(16, 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(23, 0); ctx.stroke();
  },
  warlord(ctx, body, trim, skin, time) {
    ctx.fillStyle = trim; // ember cape
    ctx.beginPath();
    ctx.moveTo(-6, -14); ctx.quadraticCurveTo(-30, 0, -24, 24); ctx.lineTo(-4, 22);
    ctx.closePath(); ctx.fill();
    torso(ctx, body, trim, 16, 23);
    head(ctx, skin, '#1a0505');
    ctx.fillStyle = '#ffb03c'; // crown of three ember spikes
    for (const dx of [-7, 0, 7]) {
      ctx.beginPath();
      ctx.moveTo(dx - 3, -26); ctx.lineTo(dx, -40 - (dx === 0 ? 4 : 0)); ctx.lineTo(dx + 3, -26);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#d9d9e4'; ctx.lineWidth = 4; // Kingsbrand, held high
    ctx.beginPath(); ctx.moveTo(8, -4); ctx.lineTo(26, -28); ctx.stroke();
    ctx.fillStyle = '#ff7a3c';
    const flick = Math.sin(time / 130) * 2;
    ctx.beginPath();
    ctx.moveTo(26 + flick, -42); ctx.quadraticCurveTo(33, -30, 26, -24);
    ctx.quadraticCurveTo(20, -30, 26 + flick, -42);
    ctx.fill();
    ctx.fillStyle = '#ff4f4f'; ctx.fillRect(3, -20, 3, 3);
  },
};

export function drawFlameIcon(ctx, cx, cy, s, time) {
  const flick = Math.sin(time / 150 + cx) * s * 0.12;
  ctx.fillStyle = '#ff7a3c';
  ctx.beginPath();
  ctx.moveTo(cx + flick, cy - s);
  ctx.quadraticCurveTo(cx + s * 0.7, cy - s * 0.2, cx, cy + s * 0.6);
  ctx.quadraticCurveTo(cx - s * 0.7, cy - s * 0.2, cx + flick, cy - s);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.moveTo(cx + flick * 0.6, cy - s * 0.45);
  ctx.quadraticCurveTo(cx + s * 0.35, cy, cx, cy + s * 0.45);
  ctx.quadraticCurveTo(cx - s * 0.35, cy, cx + flick * 0.6, cy - s * 0.45);
  ctx.fill();
}
