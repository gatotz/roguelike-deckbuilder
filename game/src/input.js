// Ember Pact — mouse + keyboard input. Hit-tests against the layout
// render.js computes, so clicks land exactly where things are drawn.

import { CARD_DEFS } from './config.js';
import { layout } from './render.js';
import { enterNode, playCard, endTurn, chooseReward, restHeal, restUpgrade, startRun } from './world.js';
import { sfx, unlockAudio } from './audio.js';

function inside(mx, my, r) {
  return mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h;
}

function insideCircle(mx, my, c) {
  const dx = mx - c.x;
  const dy = my - c.y;
  return dx * dx + dy * dy <= c.r * c.r;
}

export function attachInput(getState, canvas, onRestart) {
  canvas.addEventListener('mousemove', (ev) => {
    const state = getState();
    const rect = canvas.getBoundingClientRect();
    const mx = (ev.clientX - rect.left) * (canvas.width / rect.width);
    const my = (ev.clientY - rect.top) * (canvas.height / rect.height);
    state.mouse = { x: mx, y: my };
    // Hover a hand card.
    state.hoverCard = null;
    if (state.screen === 'combat') {
      const L = layout(state);
      for (const slot of L.cards) {
        if (inside(mx, my, slot)) state.hoverCard = slot.uid;
      }
    }
  });

  canvas.addEventListener('click', (ev) => {
    unlockAudio();
    const state = getState();
    const rect = canvas.getBoundingClientRect();
    const mx = (ev.clientX - rect.left) * (canvas.width / rect.width);
    const my = (ev.clientY - rect.top) * (canvas.height / rect.height);
    handleClick(state, mx, my, onRestart);
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    const state = getState();
    const k = ev.key.toLowerCase();
    if (k === 'd') {
      if (['combat', 'map'].includes(state.screen)) {
        state.showDeck = !state.showDeck;
        sfx.click();
      }
      return;
    }
    if (k === 'escape') {
      state.showDeck = false;
      state.selectedCard = null;
      return;
    }
    if (state.showDeck) return;
    if (state.screen === 'combat') {
      if (k === 'e' || k === ' ') {
        ev.preventDefault();
        endTurn(state);
        sfx.draw();
        return;
      }
      const n = Number.parseInt(k, 10);
      if (n >= 1 && n <= 9) {
        const card = state.hand[n - 1];
        if (card) clickCard(state, card);
      }
    } else if (state.screen === 'title' && (k === 'enter' || k === ' ')) {
      ev.preventDefault();
      startRun(state);
      sfx.pick();
    } else if ((state.screen === 'victory' || state.screen === 'defeat') && k === 'enter') {
      onRestart();
    }
  });
}

function clickCard(state, card) {
  const def = CARD_DEFS[card.id];
  if (state.player.energy < def.cost) {
    state.message = 'Not enough energy.';
    return;
  }
  if (def.target === 'enemy') {
    // Select the card, then the player clicks an enemy (or Enter plays it
    // on the first living enemy via keyboard).
    if (state.selectedCard === card.uid) {
      const first = state.enemies.find((e) => e.hp > 0);
      if (first) {
        if (playCard(state, card.uid, first)) sfx.hit();
      }
    } else {
      state.selectedCard = card.uid;
      sfx.click();
    }
  } else {
    if (playCard(state, card.uid, null)) {
      if (def.type === 'attack') sfx.hit();
      else sfx.play();
    }
  }
}

function handleClick(state, mx, my, onRestart) {
  if (state.showDeck) {
    state.showDeck = false;
    return;
  }
  const L = layout(state);
  // Buttons first.
  for (const b of L.buttons) {
    if (!inside(mx, my, b)) continue;
    if (b.id === 'start') {
      startRun(state);
      sfx.pick();
      return;
    }
    if (b.id === 'again') {
      onRestart();
      return;
    }
    if (b.id === 'endTurn') {
      endTurn(state);
      sfx.draw();
      return;
    }
    if (b.id === 'deck' || b.id === 'discard') {
      state.showDeck = true;
      sfx.click();
      return;
    }
    if (b.id === 'skip') {
      chooseReward(state, null);
      sfx.click();
      return;
    }
    if (b.id === 'restHeal') {
      restHeal(state);
      sfx.pick();
      return;
    }
    if (b.id === 'restUpgrade') {
      restUpgrade(state);
      sfx.pick();
      return;
    }
  }

  if (state.screen === 'combat') {
    // Clicking an enemy while a card is selected targets it.
    for (const slot of L.enemies) {
      if (inside(mx, my, slot) && state.selectedCard) {
        if (playCard(state, state.selectedCard, slot.enemy)) sfx.hit();
        return;
      }
    }
    // Clicking a hand card selects / plays it.
    for (const slot of L.cards) {
      if (inside(mx, my, slot)) {
        const card = state.hand.find((c) => c.uid === slot.uid);
        if (card) clickCard(state, card);
        return;
      }
    }
    // Clicked elsewhere: deselect.
    state.selectedCard = null;
  }

  if (state.screen === 'map') {
    for (const slot of L.nodes) {
      if (insideCircle(mx, my, slot)) {
        if (enterNode(state, slot.node)) sfx.pick();
        return;
      }
    }
  }

  if (state.screen === 'reward' || state.screen === 'treasure') {
    for (const slot of L.rewardCards) {
      if (inside(mx, my, slot)) {
        chooseReward(state, slot.id);
        sfx.pick();
        return;
      }
    }
  }
}
