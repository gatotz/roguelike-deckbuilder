// Ember Pact — bootstrap: canvas, game loop, shot mode, debug handle.

import { W, H } from './config.js';
import { newRun, loadBest } from './world.js';
import { draw } from './render.js';
import { attachInput } from './input.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : (Date.now() % 2147483647);
const shot = params.get('shot');

let state = newRun(seed);
state.best = loadBest();
if (shot) applyShot(state, shot);

function restart() {
  const next = newRun((seed + 1) % 2147483647);
  next.best = loadBest();
  state = next;
  window.__ember = state;
}

// Debug handle for play-testing: window.__ember is the live state.
window.__ember = state;

attachInput(() => state, canvas, restart);

function frame(t) {
  draw(state, ctx, t);
  frames += 1;
  if (frames === 2) window.__shotReady = true;
  requestAnimationFrame(frame);
}
let frames = 0;
requestAnimationFrame(frame);
