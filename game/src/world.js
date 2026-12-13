// Ember Pact — game state machine: title, map, combat, reward, rest,
// treasure, victory, defeat. One run up the Ashen Spire.

import {
  PLAYER_MAX_HP, ENERGY_PER_TURN, DRAW_PER_TURN, REWARD_POOL, STARTER_DECK, CARD_DEFS,
} from './config.js';
import { makeRng, rngPick, rngShuffle } from './random.js';
import { makeDeck, makeCard, drawCards, discardHand, applyCard, tickBurn } from './cards.js';
import { spawnEnemy, pickIntent, enemyAct, endEnemyTurn } from './enemies.js';
import { buildMap, nodeById, openNext, encounterFor } from './map.js';

export const SCREENS = ['title', 'map', 'combat', 'reward', 'rest', 'treasure', 'victory', 'defeat'];

export function newRun(seed) {
  const rng = makeRng(seed);
  const state = {
    seed,
    rng,
    screen: 'title',
    turn: 0,
    floor: 0,
    stats: { cardsPlayed: 0, damageDealt: 0, kills: 0, roomsCleared: 0 },
    player: {
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      block: 0,
      energy: ENERGY_PER_TURN,
      maxEnergy: ENERGY_PER_TURN,
      strength: 0,
      weak: 0,
      burn: 0,
      thorns: 0,
    },
    deck: makeDeck(STARTER_DECK),
    drawPile: [],
    discardPile: [],
    hand: [],
    enemies: [],
    map: buildMap(rng),
    reward: null, // { options: [cardId], kind: 'combat' | 'treasure' }
    log: ['The spire waits.'],
    selectedCard: null, // uid of the hand card awaiting a target
    message: '',
    best: 0,
  };
  return state;
}

export function startRun(state) {
  state.screen = 'map';
  state.log = ['Climb begins. Choose your first room.'];
  state.message = '';
}

function log(state, line) {
  state.log.push(line);
  if (state.log.length > 5) state.log.shift();
}

// ---- Rooms ----

export function enterNode(state, node) {
  if (!node || !node.available || node.done) return false;
  state.map.currentId = node.id;
  state.floor = node.stage + 1;
  switch (node.kind) {
    case 'combat':
    case 'elite':
    case 'boss':
      startCombat(state, node);
      return true;
    case 'rest':
      state.screen = 'rest';
      log(state, 'A quiet ember-shrine. Rest a while.');
      return true;
    case 'treasure':
      state.reward = { kind: 'treasure', options: rewardOptions(state, 3) };
      state.screen = 'treasure';
      log(state, 'A cache of ember-cards, yours for the taking.');
      return true;
    default:
      return false;
  }
}

function rewardOptions(state, n) {
  const pool = rngShuffle(state.rng, REWARD_POOL);
  return pool.slice(0, n);
}

// ---- Combat ----

export function startCombat(state, node) {
  const kinds = encounterFor(node.kind, node.stage, state.rng);
  state.enemies = kinds.map((k) => spawnEnemy(k, node.stage + 1, state.rng));
  state.drawPile = rngShuffle(state.rng, state.deck);
  state.discardPile = [];
  state.hand = [];
  state.turn = 1;
  state.selectedCard = null;
  state.player.block = 0;
  state.player.energy = state.player.maxEnergy;
  state.player.thorns = 0;
  drawCards(state, DRAW_PER_TURN);
  for (const e of state.enemies) pickIntent(e, state.rng);
  state.screen = 'combat';
  log(state, `${node.kind === 'boss' ? 'The Hollow Flame stirs!' : node.kind === 'elite' ? 'An elite bars the way!' : 'Fiends approach!'}`);
}

export function livingEnemies(state) {
  return state.enemies.filter((e) => e.hp > 0);
}

export function canPlay(state, card) {
  if (state.screen !== 'combat') return false;
  const def = CARD_DEFS[card.id];
  return state.player.energy >= def.cost;
}

// Play a hand card. For targeted cards, targetEnemy may be null (auto-pick).
export function playCard(state, uid, targetEnemy) {
  if (state.screen !== 'combat') return false;
  const idx = state.hand.findIndex((c) => c.uid === uid);
  if (idx === -1) return false;
  const card = state.hand[idx];
  const def = CARD_DEFS[card.id];
  if (state.player.energy < def.cost) {
    state.message = 'Not enough energy.';
    return false;
  }
  let target = targetEnemy ?? null;
  if (def.target === 'enemy') {
    if (!target || target.hp <= 0) target = livingEnemies(state)[0] ?? null;
    if (!target) return false;
  }
  const hpBefore = state.enemies.reduce((s, e) => s + e.hp, 0);
  state.player.energy -= def.cost;
  const line = applyCard(state, card, target);
  const hpAfter = state.enemies.reduce((s, e) => s + e.hp, 0);
  state.stats.damageDealt += Math.max(0, hpBefore - hpAfter);
  state.stats.cardsPlayed += 1;
  state.hand.splice(idx, 1);
  state.discardPile.push(card);
  state.selectedCard = null;
  state.message = '';
  if (line) log(state, line);
  // Player-side burn ticks after playing? No: burn ticks at end of enemy turn.
  checkCombatEnd(state);
  return true;
}

// Player's own weak: attacks deal 25% less, applied inside applyCard
// (cards.js scales damage while the player is Weakened).

export function endTurn(state) {
  if (state.screen !== 'combat') return;
  state.selectedCard = null;
  // Enemies act.
  for (const e of livingEnemies(state)) {
    const line = enemyAct(state, e);
    if (line) log(state, line);
    if (state.player.hp <= 0) {
      defeat(state);
      return;
    }
  }
  // Burn ticks on enemies and on the player.
  for (const line of endEnemyTurn(state)) log(state, line);
  const playerBurn = tickBurn(state.player);
  if (playerBurn > 0) log(state, `You burn for ${playerBurn}.`);
  if (state.player.hp <= 0) {
    defeat(state);
    return;
  }
  // Weak fades by 1 each round.
  if (state.player.weak > 0) state.player.weak -= 1;
  for (const e of state.enemies) {
    if (e.weak > 0) e.weak -= 1;
    e.block = 0; // enemy block resets each round
  }
  // New turn for the player.
  discardHand(state);
  state.player.block = 0;
  state.player.energy = state.player.maxEnergy;
  state.turn += 1;
  drawCards(state, DRAW_PER_TURN);
  for (const e of livingEnemies(state)) pickIntent(e, state.rng);
  checkCombatEnd(state);
}

function checkCombatEnd(state) {
  if (state.screen !== 'combat') return;
  if (livingEnemies(state).length === 0) {
    const node = nodeById(state.map, state.map.currentId);
    state.stats.roomsCleared += 1;
    if (node && node.kind === 'boss') {
      victory(state);
      return;
    }
    // Heal a little after every fight.
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + 6);
    openNext(state.map, state.map.currentId);
    state.reward = { kind: 'combat', options: rewardOptions(state, 3) };
    state.screen = 'reward';
    log(state, 'Victory! Choose a card, then pick your next room.');
  }
}

export function chooseReward(state, cardId) {
  if (!state.reward) return false;
  if (cardId) {
    state.deck.push(makeCard(cardId));
    log(state, `Added ${CARD_DEFS[cardId].name} to your deck.`);
  } else {
    log(state, 'You leave the cards behind.');
  }
  state.reward = null;
  state.screen = 'map';
  return true;
}

export function restHeal(state) {
  const node = nodeById(state.map, state.map.currentId);
  const amount = Math.floor(state.player.maxHp * 0.3);
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + amount);
  log(state, `You rest by the shrine and recover ${amount} HP.`);
  openNext(state.map, state.map.currentId);
  state.screen = 'map';
}

export function restUpgrade(state) {
  // Upgrade: add a second copy of a random deck card, sharpened.
  const idx = Math.floor(state.rng() * state.deck.length);
  const card = state.deck[idx];
  const def = CARD_DEFS[card.id];
  log(state, `The shrine sharpens your ${def.name}. (It will hit harder next fight.)`);
  // Sharpening is modelled as a permanent +1 strength for the run.
  state.player.strength += 1;
  openNext(state.map, state.map.currentId);
  state.screen = 'map';
}

export function victory(state) {
  state.screen = 'victory';
  const best = Math.max(state.best, state.stats.roomsCleared);
  state.best = best;
  try {
    const prev = Number(localStorage.getItem('ember-pact-best') ?? 0);
    if (best > prev) localStorage.setItem('ember-pact-best', String(best));
  } catch { /* storage unavailable */ }
  log(state, 'The Hollow Flame is out. The spire is yours!');
}

export function defeat(state) {
  state.screen = 'defeat';
  log(state, 'The embers fade. Your run ends here.');
}

export function loadBest() {
  try {
    return Number(localStorage.getItem('ember-pact-best') ?? 0);
  } catch {
    return 0;
  }
}
