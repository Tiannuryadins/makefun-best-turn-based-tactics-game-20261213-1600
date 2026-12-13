// EMBERLINE data: hero classes, enemy kinds, terrain, the three campaign maps,
// and the boons drafted between maps. Pure data, no logic, so the dossier
// outline reads like a roster: every class and enemy is named here.

export const GRID_W = 12;
export const GRID_H = 9;
export const TILE = 64;
export const BOARD_X = 16;
export const BOARD_Y = 84;

// Terrain keyed by the map character. cost = movement points to enter,
// cover = hit-chance penalty for anyone shooting into it, def = flat damage
// soaked while standing there. Ember is the hook: burning ground that hurts,
// spreads into forest, and turns the map itself into a weapon.
export const TERRAIN = {
  '.': { name: 'Ashen Plain', cost: 1, cover: 0, def: 0, pass: true, blurb: 'Open ground. No cover, no mercy.' },
  F: { name: 'Cinderwood', cost: 2, cover: 25, def: 1, pass: true, blurb: 'Forest: -25% to be hit, +1 DEF. Burns beautifully.' },
  H: { name: 'High Ground', cost: 2, cover: 0, def: 1, pass: true, blurb: 'Hill: +10% hit, +1 range for bows, +1 DEF.' },
  R: { name: 'Old Ruins', cost: 1, cover: 20, def: 2, pass: true, blurb: 'Ruins: -20% to be hit, +2 DEF.' },
  M: { name: 'Silt Mud', cost: 3, cover: 0, def: 0, pass: true, blurb: 'Mud: costs 3 move to slog through.' },
  '~': { name: 'Blackwater', cost: 99, cover: 0, def: 0, pass: false, blurb: 'Deep water. Nobody crosses here.' },
  B: { name: 'Plank Bridge', cost: 1, cover: 0, def: 0, pass: true, blurb: 'A narrow bridge. Hold it or burn it.' },
  '#': { name: 'Basalt Wall', cost: 99, cover: 0, def: 0, pass: false, blurb: 'Solid basalt. Blocks movement and shots.' },
  S: { name: 'Ember Shrine', cost: 1, cover: 10, def: 1, pass: true, blurb: 'Shrine: heals 5 HP at the start of your turn.' },
  E: { name: 'Ember Ground', cost: 1, cover: 0, def: 0, pass: true, blurb: 'Burning ground: 3 damage when your turn ends on it.' },
};

// The five heroes. Each has a silhouette, a range band, and one ability on a
// cooldown that combos with the others: mark feeds damage, ember feeds burn,
// shieldwall feeds the front line, mend keeps the line standing.
export const HEROES = [
  {
    id: 'brann', name: 'Brann', cls: 'Warden', glyph: 'shield', color: '#e8b34b', trim: '#7a4a1e',
    hp: 38, atk: 10, def: 4, mov: 4, spd: 5, range: [1, 1], weapon: 'Oathmaul',
    ability: { id: 'shieldwall', name: 'Shieldwall', cd: 3, range: 0, blurb: 'Brann and adjacent allies gain 7 shield.' },
    quote: 'Stand behind me. That is the whole plan.',
  },
  {
    id: 'sable', name: 'Sable', cls: 'Lancer', glyph: 'lance', color: '#4fc3d9', trim: '#14505e',
    hp: 28, atk: 12, def: 2, mov: 6, spd: 8, range: [1, 1], weapon: 'Gale Pike',
    ability: { id: 'pierce', name: 'Piercing Rush', cd: 3, range: 1, blurb: 'Strike through: hits the target and the foe behind it.' },
    quote: 'Six steps, one line, no survivors in it.',
  },
  {
    id: 'wren', name: 'Wren', cls: 'Archer', glyph: 'bow', color: '#8fd94f', trim: '#335e14',
    hp: 24, atk: 11, def: 1, mov: 5, spd: 9, range: [2, 4], weapon: 'Thornbow',
    ability: { id: 'mark', name: 'Pinning Mark', cd: 2, range: 4, blurb: 'Mark a foe: it takes +4 damage from every hit.' },
    quote: 'I do not miss. The hill helps, but still.',
  },
  {
    id: 'odile', name: 'Odile', cls: 'Pyromancer', glyph: 'flame', color: '#ff7a3c', trim: '#6e2408',
    hp: 23, atk: 13, def: 1, mov: 4, spd: 6, range: [1, 3], weapon: 'Cinder Orb',
    ability: { id: 'ignite', name: 'Ignite', cd: 3, range: 3, blurb: 'Set a 3x3 patch ablaze: ember ground + burn.' },
    quote: 'Every forest is a wall waiting for a match.',
  },
  {
    id: 'mira', name: 'Mira', cls: 'Mender', glyph: 'staff', color: '#e8e3ff', trim: '#5a4a8a',
    hp: 25, atk: 8, def: 2, mov: 5, spd: 7, range: [1, 2], weapon: 'Dawn Staff',
    ability: { id: 'mend', name: 'Mend', cd: 2, range: 3, blurb: 'Heal an ally 12 HP and cleanse burn and poison.' },
    quote: 'Nobody falls on my watch. Nobody.',
  },
];

// Enemy kinds. Each one teaches a different answer: flank the Aegis, rush the
// Spitter, never cluster for the Warlord, do not let the Stinger behind you.
export const ENEMIES = {
  husk: {
    cls: 'Husk Brute', glyph: 'husk', color: '#9a8f7a', trim: '#4a4234',
    hp: 26, atk: 8, def: 2, mov: 4, spd: 4, range: [1, 1], weapon: 'Slab Fists',
    ability: { id: 'slam', name: 'Slam', cd: 3, blurb: 'Knocks its target back a tile.' },
  },
  stinger: {
    cls: 'Stinger', glyph: 'stinger', color: '#c94fd9', trim: '#4e145e',
    hp: 18, atk: 7, def: 1, mov: 7, spd: 11, range: [1, 1], weapon: 'Twin Fangs',
    ability: { id: 'flurry', name: 'Flurry', cd: 3, blurb: 'Strikes twice when it attacks from behind.' },
  },
  spitter: {
    cls: 'Spitter', glyph: 'spitter', color: '#6fd94f', trim: '#2c5e14',
    hp: 17, atk: 6, def: 0, mov: 4, spd: 6, range: [2, 3], weapon: 'Venom Sac',
    ability: { id: 'venom', name: 'Venom', cd: 0, blurb: 'Its hits poison: 2 damage a round.' },
  },
  aegis: {
    cls: 'Aegis', glyph: 'aegis', color: '#7a86c9', trim: '#2c3464',
    hp: 30, atk: 6, def: 4, mov: 3, spd: 3, range: [1, 1], weapon: 'Tower Shield',
    ability: { id: 'bulwark', name: 'Bulwark', cd: 3, blurb: 'Shields itself and adjacent allies for 6.' },
  },
  warlord: {
    cls: 'Ember Warlord', glyph: 'warlord', color: '#ff4f4f', trim: '#5e0f0f',
    hp: 48, atk: 11, def: 3, mov: 4, spd: 7, range: [1, 2], weapon: 'Kingsbrand',
    ability: { id: 'emberwave', name: 'Ember Wave', cd: 4, blurb: 'Ignites the ground around it and burns the caught.' },
  },
};

// Three maps, three objectives. Deployment lists are [kindOrHeroIndex, x, y].
export const MAPS = [
  {
    id: 'ford', name: '1 · The Cinder Ford', objective: 'rout',
    objectiveText: 'Rout the raiding party — defeat every enemy.',
    intro: 'Raiders hold the ford. The bridge is narrow, the woods are dry, and Odile is smiling.',
    rows: [
      '....FF....HH',
      '..F....~~.H.',
      '....R.~~....',
      '.FF...BB..F.',
      '....M.BB...E',
      '..H...~~....',
      '.H..F.~~.R..',
      '....F....FF.',
      'HH......F...',
    ],
    heroes: [[0, 1, 4], [1, 2, 3], [2, 1, 6], [3, 2, 5], [4, 0, 4]],
    foes: [
      ['husk', 9, 3], ['stinger', 10, 5], ['spitter', 11, 2], ['husk', 8, 6],
      ['stinger', 11, 7], ['spitter', 9, 1], ['aegis', 10, 4],
    ],
  },
  {
    id: 'shrine', name: '2 · Shrine of the Last Ember', objective: 'hold',
    objectiveText: 'Hold the shrine: end 3 rounds with a hero on it, or rout them.',
    intro: 'The shrine still burns. Keep a hero standing in its light while the Hollow come in waves.',
    rows: [
      'FF....##..FF',
      '.F..R....R..',
      '...FF.SS.F..',
      '..R..SSSS...',
      '....FSS..M..',
      '.H....##....',
      '.HH.F....F..',
      '..F...MM..F.',
      '....FF....HH',
    ],
    heroes: [[0, 4, 4], [1, 3, 6], [2, 2, 4], [3, 3, 3], [4, 4, 6]],
    foes: [
      ['stinger', 10, 1], ['husk', 11, 4], ['spitter', 10, 7], ['aegis', 9, 4],
      ['stinger', 1, 0], ['husk', 0, 8], ['spitter', 11, 0], ['stinger', 11, 8],
    ],
  },
  {
    id: 'throne', name: '3 · The Warlord’s Throne', objective: 'boss',
    objectiveText: 'Defeat the Ember Warlord. His guard will not make it easy.',
    intro: 'He took the ember crown and set the valley alight. Take it back, tile by burning tile.',
    rows: [
      '##..FF....##',
      '#...F..H...#',
      '...R....R...',
      '.F...EE...F.',
      '..M..EE..M..',
      '.F...SS...F.',
      '...F....F...',
      '.HH..RR..HH.',
      'HH........HH',
    ],
    heroes: [[0, 5, 7], [1, 4, 8], [2, 3, 7], [3, 7, 8], [4, 6, 7]],
    foes: [
      ['warlord', 5, 1], ['aegis', 4, 2], ['aegis', 7, 2], ['spitter', 2, 1],
      ['spitter', 9, 1], ['stinger', 1, 4], ['stinger', 10, 4], ['husk', 4, 4],
    ],
  },
];

// Boons drafted after each map (choose 1 of 3). They stack across the run.
export const BOONS = [
  { id: 'vigor', name: 'Ember Vigor', icon: '♥', blurb: 'Every hero +6 max HP and heals 6.' },
  { id: 'boots', name: 'Ashrunner Boots', icon: '»', blurb: 'Every hero +1 movement.' },
  { id: 'keen', name: 'Keen Eyes', icon: '◎', blurb: 'Every hero +8% hit chance.' },
  { id: 'heart', name: 'Cinder Heart', icon: '♨', blurb: 'Burn and ember ground deal +2 damage.' },
  { id: 'ward', name: 'Dawn Ward', icon: '✦', blurb: 'Heroes start each map with 6 shield.' },
  { id: 'edge', name: 'Sharpened Edge', icon: '†', blurb: 'Every hero +1 attack.' },
  { id: 'swift', name: 'Swift Blood', icon: '↯', blurb: 'Every hero +2 speed — earlier in the turn order.' },
  { id: 'second', name: 'Second Wind', icon: '↺', blurb: 'Abilities recharge 1 round faster.' },
];

export const STATUS_INFO = {
  burn: { label: 'Burn', color: '#ff7a3c', blurb: '3 damage at the start of its turn.' },
  poison: { label: 'Poison', color: '#6fd94f', blurb: '2 damage at the start of its turn.' },
  mark: { label: 'Marked', color: '#ffe14f', blurb: 'Takes +4 damage from every hit.' },
  shield: { label: 'Shield', color: '#7ac9ff', blurb: 'Absorbs damage before HP.' },
  slow: { label: 'Pinned', color: '#c9c9c9', blurb: 'Movement halved this turn.' },
};
