// Ember Pact — configuration: canvas, palette, cards, enemies, map.
// Original game: an ember-warden climbs the Ashen Spire, fighting fiends
// with a deck of ember cards. No art assets: everything is drawn in code.

export const W = 1280;
export const H = 720;

export const COLORS = {
  bg: '#171019',
  bg2: '#221626',
  panel: '#2a1c2e',
  panelEdge: '#4a2f4d',
  gold: '#f2b544',
  ember: '#ff7a2f',
  emberHot: '#ffb347',
  red: '#e5484d',
  green: '#46c07a',
  blue: '#5aa9e6',
  purple: '#b07fe8',
  ink: '#f5ead9',
  dim: '#b9a6b3',
  faint: '#7d6b7a',
  cardBg: '#2e2133',
  cardEdge: '#6b4a72',
  hand: '#241722',
  hpBar: '#e5484d',
  block: '#5aa9e6',
};

// ---- Cards ----
// type: attack | skill. target: enemy | all | none.
// dmg / block / draw / energy / heal / burn / weak / thorns as the effect needs.
export const CARD_DEFS = {
  strike:     { name: 'Strike',      cost: 1, type: 'attack', target: 'enemy', text: 'Deal 6 damage.', dmg: 6 },
  heavy:      { name: 'Heavy Blow',  cost: 2, type: 'attack', target: 'enemy', text: 'Deal 11 damage.', dmg: 11 },
  spark:      { name: 'Spark',       cost: 0, type: 'attack', target: 'enemy', text: 'Deal 3 damage.', dmg: 3 },
  ember:      { name: 'Ember Slash', cost: 1, type: 'attack', target: 'enemy', text: 'Deal 4 damage. Apply 2 Burn.', dmg: 4, burn: 2 },
  cinder:     { name: 'Cinder Burst', cost: 2, type: 'attack', target: 'all',  text: 'Deal 8 damage to ALL enemies.', dmg: 8 },
  backdraft:  { name: 'Backdraft',   cost: 1, type: 'attack', target: 'enemy', text: 'Deal 4 damage + its Burn.', dmg: 4, burnBonus: true },
  guard:      { name: 'Guard',       cost: 1, type: 'skill',  target: 'none', text: 'Gain 5 Block.', block: 5 },
  ironwall:   { name: 'Iron Wall',   cost: 2, type: 'skill',  target: 'none', text: 'Gain 11 Block.', block: 11 },
  thorn:      { name: 'Thornmail',   cost: 1, type: 'skill',  target: 'none', text: 'Gain 4 Block. Gain 3 Thorns.', block: 4, thorns: 3 },
  smoke:      { name: 'Smokescreen', cost: 1, type: 'skill',  target: 'enemy', text: 'Gain 6 Block. Weaken target.', block: 6, weak: 1 },
  focus:      { name: 'Focus',       cost: 1, type: 'skill',  target: 'none', text: 'Gain 2 Energy.', energy: 2 },
  quickdraw:  { name: 'Quick Draw',  cost: 0, type: 'skill',  target: 'none', text: 'Draw 2 cards.', draw: 2 },
  secondwind: { name: 'Second Wind', cost: 1, type: 'skill',  target: 'none', text: 'Draw 1 card. Gain 1 Energy.', draw: 1, energy: 1 },
  mend:       { name: 'Mend',        cost: 1, type: 'skill',  target: 'none', text: 'Heal 4 HP.', heal: 4 },
};

export const STARTER_DECK = [
  'strike', 'strike', 'strike', 'strike', 'strike',
  'guard', 'guard', 'guard', 'guard', 'ember',
];

// Cards that can appear as combat rewards / treasure.
export const REWARD_POOL = [
  'strike', 'heavy', 'spark', 'ember', 'cinder', 'backdraft',
  'guard', 'ironwall', 'thorn', 'smoke', 'focus', 'quickdraw', 'secondwind', 'mend',
];

// ---- Enemies ----
// moves: { kind, ... } kind = attack | block | buff | weak | burn | attackBurn
// hp: [min, max] base, scaled by stage. glyph: drawn symbol on the enemy tile.
export const ENEMY_DEFS = {
  imp: {
    name: 'Ash Imp', glyph: 'I', color: '#e5484d', hp: [16, 22],
    moves: [
      { kind: 'attack', dmg: 5, w: 3 },
      { kind: 'attack', dmg: 7, w: 2 },
      { kind: 'buff', strength: 2, w: 1 },
    ],
  },
  hound: {
    name: 'Cinder Hound', glyph: 'H', color: '#ff7a2f', hp: [22, 28],
    moves: [
      { kind: 'attack', dmg: 7, w: 3 },
      { kind: 'attack', dmg: 9, w: 1 },
      { kind: 'buff', strength: 3, w: 1 },
    ],
  },
  cultist: {
    name: 'Ember Cultist', glyph: 'C', color: '#b07fe8', hp: [18, 24],
    moves: [
      { kind: 'attack', dmg: 5, w: 2 },
      { kind: 'weak', amount: 1, w: 2 },
      { kind: 'attackBurn', dmg: 4, burn: 2, w: 1 },
    ],
  },
  golem: {
    name: 'Ash Golem', glyph: 'G', color: '#8a8f98', hp: [34, 40], elite: true,
    moves: [
      { kind: 'attack', dmg: 10, w: 2 },
      { kind: 'block', amount: 10, w: 2 },
      { kind: 'attack', dmg: 13, w: 1 },
    ],
  },
  flame: {
    name: 'The Hollow Flame', glyph: 'F', color: '#ffb347', hp: [58, 62], boss: true,
    moves: [
      { kind: 'attack', dmg: 11, w: 2 },
      { kind: 'burn', amount: 3, w: 2 },
      { kind: 'block', amount: 12, w: 1 },
      { kind: 'attackBurn', dmg: 8, burn: 2, w: 1 },
    ],
  },
};

export const PLAYER_MAX_HP = 60;
export const ENERGY_PER_TURN = 3;
export const DRAW_PER_TURN = 5;
export const HAND_LIMIT = 10;

// Map: stages of rooms after the start. Each stage lists its lanes' room kinds.
export const MAP_STAGES = [
  ['combat', 'combat', 'combat'],
  ['combat', 'elite', 'combat'],
  ['combat', 'rest', 'combat'],
  ['elite', 'treasure', 'rest'],
];
export const BOSS_STAGE = 4; // stage index of the boss node
