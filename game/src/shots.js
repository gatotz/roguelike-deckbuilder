// Ember Pact — deterministic screenshot setups. The page reads ?shot=
// and builds a fixed, seeded state for each named shot, so screenshots
// are reproducible: title, combat, map, win.

import { newRun, startRun, startCombat } from './world.js';
import { makeCard } from './cards.js';
import { nodeById } from './map.js';
import { pickIntent } from './enemies.js';

// A fixed mid-combat hand, chosen for a readable screenshot.
const COMBAT_HAND = ['strike', 'ember', 'guard', 'cinder', 'focus'];
const COMBAT_DECK_EXTRA = ['heavy', 'spark', 'quickdraw', 'mend', 'ironwall'];

export function applyShot(state, name) {
  if (name === 'title') {
    state.screen = 'title';
    state.best = 3;
    return;
  }
  if (name === 'combat') {
    startRun(state);
    const node = state.map.nodes.find((n) => n.stage === 1 && n.kind === 'combat');
    state.map.currentId = node.id;
    state.floor = 2;
    startCombat(state, node);
    // Replace the random hand with the fixed showcase hand.
    state.hand = COMBAT_HAND.map((id) => makeCard(id));
    state.deck = [...state.deck, ...COMBAT_DECK_EXTRA.map((id) => makeCard(id))];
    state.drawPile = state.deck.slice(0, 8);
    state.discardPile = [makeCard('strike'), makeCard('guard')];
    state.player.energy = 3;
    state.player.hp = 47;
    state.player.block = 6;
    state.stats.roomsCleared = 1;
    // Two enemies with clear intents.
    const [a, b] = state.enemies;
    if (a) { a.hp = 14; a.maxHp = 24; a.burn = 2; pickIntent(a, state.rng); }
    if (b) { b.hp = 20; b.maxHp = 26; pickIntent(b, state.rng); }
    state.log = ['Ember Slash hits Ash Imp for 4.', 'Ash Imp attacks for 7.'];
    return;
  }
  if (name === 'map') {
    startRun(state);
    // Clear the first stage so the map shows progress + open paths.
    const first = state.map.nodes.find((n) => n.stage === 0);
    first.done = true;
    for (const n of state.map.nodes) n.available = false;
    for (const nextId of first.next) {
      const n = nodeById(state.map, nextId);
      if (n) n.available = true;
    }
    state.stats.roomsCleared = 1;
    state.floor = 2;
    state.player.hp = 52;
    state.screen = 'map';
    return;
  }
  if (name === 'win') {
    startRun(state);
    state.stats.roomsCleared = 5;
    state.stats.cardsPlayed = 47;
    state.stats.damageDealt = 312;
    state.deck.push(makeCard('heavy'), makeCard('cinder'), makeCard('focus'));
    state.screen = 'victory';
    return;
  }
  // Unknown shot: plain title.
  state.screen = 'title';
}

export function shotNames() {
  return ['title', 'combat', 'map', 'win'];
}
