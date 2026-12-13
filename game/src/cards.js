// Ember Pact — deck, draw pile, discard pile, and card effects.
// A card instance is { uid, id } where id names a CARD_DEFS entry.

import { CARD_DEFS, HAND_LIMIT } from './config.js';
import { rngShuffle } from './random.js';

let uidCounter = 1;

export function makeCard(id) {
  return { uid: uidCounter++, id };
}

export function makeDeck(ids) {
  return ids.map((id) => makeCard(id));
}

export function defOf(card) {
  return CARD_DEFS[card.id];
}

// Draw n cards into state.hand, reshuffling the discard pile when needed.
export function drawCards(state, n) {
  for (let i = 0; i < n; i++) {
    if (state.hand.length >= HAND_LIMIT) return;
    if (state.drawPile.length === 0) {
      if (state.discardPile.length === 0) return;
      state.drawPile = rngShuffle(state.rng, state.discardPile);
      state.discardPile = [];
    }
    state.hand.push(state.drawPile.pop());
  }
}

export function discardHand(state) {
  state.discardPile.push(...state.hand);
  state.hand = [];
}

// Damage a target after block absorbs what it can. Returns damage dealt to HP.
export function dealDamage(target, raw) {
  const dmg = Math.max(0, raw);
  const absorbed = Math.min(target.block ?? 0, dmg);
  target.block = (target.block ?? 0) - absorbed;
  const toHp = dmg - absorbed;
  target.hp = Math.max(0, target.hp - toHp);
  return toHp;
}

export function heal(target, amount) {
  target.hp = Math.min(target.maxHp, target.hp + amount);
}

// Apply a played card. Returns a log line for the combat feed, or ''.
export function applyCard(state, card, targetEnemy) {
  const def = defOf(card);
  const p = state.player;
  let log = '';
  if (def.dmg !== undefined) {
    const extra = def.burnBonus && targetEnemy ? targetEnemy.burn ?? 0 : 0;
    let base = def.dmg + extra + (p.strength ?? 0);
    // A Weakened player hits 25% softer.
    if ((p.weak ?? 0) > 0) base = Math.max(1, Math.floor(base * 0.75));
    if (def.target === 'all') {
      let total = 0;
      for (const e of state.enemies) {
        if (e.hp <= 0) continue;
        total += dealDamage(e, base);
        if (def.burn) e.burn = (e.burn ?? 0) + def.burn;
      }
      log = `${def.name} hits all enemies for ${base}.`;
      void total;
    } else if (targetEnemy) {
      const dealt = dealDamage(targetEnemy, base);
      if (def.burn) targetEnemy.burn = (targetEnemy.burn ?? 0) + def.burn;
      log = `${def.name} hits ${targetEnemy.name} for ${dealt}.`;
    }
  }
  if (def.block !== undefined) {
    p.block = (p.block ?? 0) + def.block;
    log = log || `${def.name}: +${def.block} Block.`;
  }
  if (def.thorns !== undefined) {
    p.thorns = (p.thorns ?? 0) + def.thorns;
    log = log || `${def.name}: +${def.thorns} Thorns.`;
  }
  if (def.weak !== undefined && targetEnemy) {
    targetEnemy.weak = (targetEnemy.weak ?? 0) + def.weak;
    log = log || `${def.name}: ${targetEnemy.name} is Weakened.`;
  }
  if (def.energy !== undefined) {
    p.energy += def.energy;
    log = log || `${def.name}: +${def.energy} Energy.`;
  }
  if (def.draw !== undefined) {
    drawCards(state, def.draw);
    log = log || `${def.name}: drew ${def.draw}.`;
  }
  if (def.heal !== undefined) {
    heal(p, def.heal);
    log = log || `${def.name}: healed ${def.heal}.`;
  }
  return log;
}

// Burn ticks at the end of a side's turn: each burn stack deals 1, then halves.
export function tickBurn(target) {
  const burn = target.burn ?? 0;
  if (burn <= 0) return 0;
  const dealt = dealDamage(target, burn);
  target.burn = Math.floor(burn / 2);
  return dealt;
}
