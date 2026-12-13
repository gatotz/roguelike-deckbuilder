// Ember Pact — canvas renderer: title, map, combat, reward, rest,
// treasure, victory, defeat, and the deck viewer. Also computes the
// hit-test layout that input.js uses, so clicks match what is drawn.

import { W, H, COLORS, CARD_DEFS } from './config.js';
import { livingEnemies } from './world.js';

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'center', font = 'Georgia, serif', bold = false) {
  ctx.fillStyle = color;
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxW, lineH, size, color) {
  ctx.fillStyle = color;
  ctx.font = `${size}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  const startY = y - ((lines.length - 1) * lineH) / 2;
  lines.forEach((l, i) => ctx.fillText(l, x, startY + i * lineH));
  return lines.length;
}

function bar(ctx, x, y, w, h, frac, fill, bg = '#3a2430') {
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = fill;
    roundRect(ctx, x, y, Math.max(h, w * Math.min(1, frac)), h, h / 2);
    ctx.fill();
  }
}

// ---- Cards ----

export function cardSize() {
  return { w: 148, h: 196 };
}

export function drawCard(ctx, card, x, y, opts = {}) {
  const { w, h } = cardSize();
  const def = CARD_DEFS[card.id];
  const selected = opts.selected ?? false;
  const playable = opts.playable ?? true;
  const hover = opts.hover ?? false;
  const cy = y + (selected ? -18 : 0);
  ctx.save();
  if (!playable) ctx.globalAlpha = 0.55;
  ctx.fillStyle = COLORS.cardBg;
  ctx.strokeStyle = def.type === 'attack' ? COLORS.ember : COLORS.blue;
  ctx.lineWidth = selected ? 4 : hover ? 3 : 2;
  roundRect(ctx, x, cy, w, h, 12);
  ctx.fill();
  ctx.stroke();
  // Cost orb.
  ctx.fillStyle = COLORS.blue;
  ctx.beginPath();
  ctx.arc(x + 22, cy + 22, 17, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, String(def.cost), x + 22, cy + 23, 20, '#fff', 'center', 'Georgia, serif', true);
  // Name, centred in the space right of the cost orb so long names never
  // run into it.
  text(ctx, def.name, x + 92, cy + 24, 15, COLORS.ink, 'center', 'Georgia, serif', true);
  // Art glyph.
  ctx.fillStyle = def.type === 'attack' ? '#3d1a12' : '#12283d';
  roundRect(ctx, x + 14, cy + 46, w - 28, 62, 8);
  ctx.fill();
  text(ctx, def.type === 'attack' ? '⚔' : '✦', x + w / 2, cy + 78, 30, def.type === 'attack' ? COLORS.emberHot : COLORS.blue, 'center', 'Georgia, serif', true);
  // Type + target.
  text(ctx, def.type === 'attack' ? 'ATTACK' : 'SKILL', x + w / 2, cy + 122, 11, COLORS.dim, 'center', 'system-ui, sans-serif', true);
  wrapText(ctx, def.text, x + w / 2, cy + 156, w - 20, 17, 13, COLORS.ink);
  ctx.restore();
  return { x, y: cy, w, h };
}

// ---- Layout (hit regions) ----

export function layout(state) {
  const L = { cards: [], enemies: [], buttons: [], nodes: [], rewardCards: [] };
  if (state.screen === 'combat') {
    const { w, h } = cardSize();
    const n = state.hand.length;
    const gap = 8;
    const total = n * w + (n - 1) * gap;
    let x = (W - total) / 2;
    const y = H - h - 24;
    state.hand.forEach((card) => {
      L.cards.push({ uid: card.uid, x, y, w, h });
      x += w + gap;
    });
    const alive = livingEnemies(state);
    const ew = 170;
    const eh = 190;
    const etotal = alive.length * ew + (alive.length - 1) * 36;
    let ex = (W - etotal) / 2;
    const ey = 96;
    for (const e of alive) {
      L.enemies.push({ enemy: e, x: ex, y: ey, w: ew, h: eh });
      ex += ew + 36;
    }
    L.buttons.push({ id: 'endTurn', x: W - 190, y: H - 88, w: 160, h: 56 });
    L.buttons.push({ id: 'deck', x: W - 190, y: 8, w: 90, h: 36 });
    L.buttons.push({ id: 'discard', x: W - 96, y: 8, w: 88, h: 36 });
  }
  if (state.screen === 'map') {
    const xs = [230, 440, 650, 860, 1070];
    const ys = [210, 360, 510];
    for (const node of state.map.nodes) {
      const x = xs[node.stage] ?? 1070;
      const y = node.kind === 'boss' ? 360 : ys[node.lane];
      L.nodes.push({ node, x, y, r: node.kind === 'boss' ? 46 : 34 });
    }
    L.buttons.push({ id: 'deck', x: W - 190, y: 8, w: 90, h: 36 });
  }
  if (state.screen === 'reward' || state.screen === 'treasure') {
    const { w, h } = cardSize();
    const n = (state.reward?.options ?? []).length;
    const total = n * (w + 24);
    let x = (W - total) / 2 + 12;
    const y = 250;
    (state.reward?.options ?? []).forEach((id, i) => {
      L.rewardCards.push({ id, index: i, x, y, w, h });
      x += w + 24;
    });
    L.buttons.push({ id: 'skip', x: W / 2 - 70, y: 500, w: 140, h: 48 });
  }
  if (state.screen === 'rest') {
    L.buttons.push({ id: 'restHeal', x: W / 2 - 330, y: 300, w: 300, h: 90 });
    L.buttons.push({ id: 'restUpgrade', x: W / 2 + 30, y: 300, w: 300, h: 90 });
  }
  if (state.screen === 'title') {
    L.buttons.push({ id: 'start', x: W / 2 - 130, y: 470, w: 260, h: 64 });
  }
  if (state.screen === 'victory' || state.screen === 'defeat') {
    L.buttons.push({ id: 'again', x: W / 2 - 130, y: 480, w: 260, h: 60 });
  }
  return L;
}

// ---- Screens ----

function drawTopBar(ctx, state) {
  ctx.fillStyle = COLORS.bg2;
  ctx.fillRect(0, 0, W, 52);
  ctx.fillStyle = COLORS.panelEdge;
  ctx.fillRect(0, 52, W, 2);
  const p = state.player;
  text(ctx, 'EMBER PACT', 24, 27, 20, COLORS.emberHot, 'left', 'Georgia, serif', true);
  text(ctx, `Floor ${state.floor}  ·  Room ${state.stats.roomsCleared} cleared`, W / 2, 27, 15, COLORS.dim, 'center', 'system-ui, sans-serif');
  // HP bar.
  bar(ctx, 210, 18, 170, 16, p.hp / p.maxHp, COLORS.hpBar);
  text(ctx, `${p.hp}/${p.maxHp}`, 295, 27, 13, '#fff', 'center', 'system-ui, sans-serif', true);
  if ((p.block ?? 0) > 0) text(ctx, `🛡 ${p.block}`, 400, 27, 14, COLORS.blue, 'left', 'system-ui, sans-serif', true);
}

function drawEnemy(ctx, e, x, y, w, h, t) {
  // Intent bubble.
  if (e.intent) {
    const label = e.intent.label;
    ctx.fillStyle = '#3a2028';
    ctx.strokeStyle = COLORS.ember;
    ctx.lineWidth = 1.5;
    const bw = ctx.measureText(label).width + 90;
    const bx = x + w / 2 - Math.min(150, bw) / 2;
    roundRect(ctx, bx, y - 34, Math.min(150, bw), 26, 13);
    ctx.fill();
    ctx.stroke();
    const icon = e.intent.kind === 'attack' || e.intent.kind === 'attackBurn' ? '⚔' : e.intent.kind === 'block' ? '🛡' : e.intent.kind === 'buff' ? '▲' : e.intent.kind === 'weak' ? '▼' : '🔥';
    text(ctx, `${icon} ${label}`, x + w / 2, y - 20, 13, COLORS.ink, 'center', 'system-ui, sans-serif', true);
  }
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = e.color;
  ctx.lineWidth = e.boss ? 3 : 2;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  // Glyph medallion.
  const pulse = 1 + 0.04 * Math.sin(t / 300);
  ctx.save();
  ctx.translate(x + w / 2, y + 78);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = e.color;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c1016';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(e.glyph, 0, 2);
  ctx.restore();
  text(ctx, e.name, x + w / 2, y + 130, 17, COLORS.ink, 'center', 'Georgia, serif', true);
  // One status line: elite/boss tag plus block, burn, weak, strength.
  const parts = [];
  if (e.elite) parts.push('★ ELITE ★');
  if (e.boss) parts.push('★ BOSS ★');
  if ((e.block ?? 0) > 0) parts.push(`🛡${e.block}`);
  if ((e.burn ?? 0) > 0) parts.push(`🔥${e.burn}`);
  if ((e.weak ?? 0) > 0) parts.push(`▼${e.weak}`);
  if ((e.strength ?? 0) > 0) parts.push(`▲${e.strength}`);
  if (parts.length > 0) {
    text(ctx, parts.join('  '), x + w / 2, y + 152, e.elite || e.boss ? 11 : 12, e.elite || e.boss ? COLORS.gold : COLORS.dim, 'center', 'system-ui, sans-serif');
  }
  bar(ctx, x + 16, y + h - 30, w - 32, 12, e.hp / e.maxHp, COLORS.hpBar);
  text(ctx, `${e.hp}/${e.maxHp}`, x + w / 2, y + h - 23, 11, '#fff', 'center', 'system-ui, sans-serif', true);
}

function drawPlayerPanel(ctx, state) {
  const p = state.player;
  const x = 56, y = 348, w = 240, h = 96;
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.ember;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.ember;
  ctx.beginPath();
  ctx.arc(x + 40, y + 48, 26, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, '♦', x + 40, y + 50, 26, '#1c1016', 'center', 'Georgia, serif', true);
  text(ctx, 'Ember Warden', x + 76, y + 30, 16, COLORS.ink, 'left', 'Georgia, serif', true);
  text(ctx, `HP ${p.hp}/${p.maxHp}`, x + 76, y + 56, 14, COLORS.dim, 'left', 'system-ui, sans-serif');
  const statuses = [];
  if ((p.block ?? 0) > 0) statuses.push(`🛡 ${p.block}`);
  if ((p.thorns ?? 0) > 0) statuses.push(`Thorns ${p.thorns}`);
  if ((p.weak ?? 0) > 0) statuses.push(`Weak ${p.weak}`);
  if ((p.burn ?? 0) > 0) statuses.push(`Burn ${p.burn}`);
  if ((p.strength ?? 0) > 0) statuses.push(`Str +${p.strength}`);
  text(ctx, statuses.join('  ') || 'Ready.', x + 76, y + 78, 12, COLORS.dim, 'left', 'system-ui, sans-serif');
}

function drawCombat(ctx, state, L, t) {
  drawTopBar(ctx, state);
  for (const slot of L.enemies) drawEnemy(ctx, slot.enemy, slot.x, slot.y, slot.w, slot.h, t);
  drawPlayerPanel(ctx, state);
  // Turn + log.
  text(ctx, `Turn ${state.turn}`, W - 190, 96, 16, COLORS.gold, 'center', 'system-ui, sans-serif', true);
  ctx.textAlign = 'left';
  state.log.slice(-3).forEach((line, i) => {
    text(ctx, line, W / 2 - 60, 356 + i * 20, 13, i === 2 ? COLORS.dim : COLORS.faint, 'left', 'system-ui, sans-serif');
  });
  // Energy orb.
  const p = state.player;
  ctx.fillStyle = '#12324a';
  ctx.strokeStyle = COLORS.blue;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(86, 620, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  text(ctx, `${p.energy}`, 86, 606, 26, '#fff', 'center', 'Georgia, serif', true);
  text(ctx, 'ENERGY', 86, 640, 10, COLORS.blue, 'center', 'system-ui, sans-serif', true);
  // Piles.
  text(ctx, `Draw ${state.drawPile.length}`, 200, 636, 13, COLORS.dim, 'left', 'system-ui, sans-serif');
  text(ctx, `Discard ${state.discardPile.length}`, 200, 658, 13, COLORS.dim, 'left', 'system-ui, sans-serif');
  // End turn button.
  const btn = L.buttons.find((b) => b.id === 'endTurn');
  ctx.fillStyle = COLORS.ember;
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fill();
  text(ctx, 'END TURN', btn.x + btn.w / 2, btn.y + btn.h / 2 + 1, 18, '#1c1016', 'center', 'system-ui, sans-serif', true);
  text(ctx, '[E]', btn.x + btn.w / 2, btn.y + btn.h + 14, 11, COLORS.faint, 'center', 'system-ui, sans-serif');
  // Hand.
  state.hand.forEach((card, i) => {
    const slot = L.cards[i];
    const def = CARD_DEFS[card.id];
    const playable = p.energy >= def.cost;
    drawCard(ctx, card, slot.x, slot.y, {
      selected: state.selectedCard === card.uid,
      playable,
      hover: state.hoverCard === card.uid,
    });
  });
  if (state.selectedCard) {
    text(ctx, 'Now click an enemy to target it.', W / 2, 470, 15, COLORS.emberHot, 'center', 'system-ui, sans-serif', true);
  }
  if (state.message) text(ctx, state.message, W / 2, 446, 14, COLORS.red, 'center', 'system-ui, sans-serif');
  // Deck viewer button labels.
  const deckBtn = L.buttons.find((b) => b.id === 'deck');
  const discBtn = L.buttons.find((b) => b.id === 'discard');
  if (deckBtn) {
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, deckBtn.x, deckBtn.y, deckBtn.w, deckBtn.h, 8);
    ctx.fill();
    text(ctx, `Deck ${state.deck.length} [D]`, deckBtn.x + deckBtn.w / 2, deckBtn.y + 19, 12, COLORS.ink, 'center', 'system-ui, sans-serif');
  }
  if (discBtn) {
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, discBtn.x, discBtn.y, discBtn.w, discBtn.h, 8);
    ctx.fill();
    text(ctx, `Discard ${state.discardPile.length}`, discBtn.x + discBtn.w / 2, discBtn.y + 19, 12, COLORS.ink, 'center', 'system-ui, sans-serif');
  }
}

const ROOM_LABEL = {
  combat: '⚔ Combat',
  elite: '★ Elite',
  rest: '✦ Rest',
  treasure: '◆ Treasure',
  boss: '🔥 Boss',
};

function drawMap(ctx, state, L, t) {
  drawTopBar(ctx, state);
  text(ctx, 'THE ASHEN SPIRE', W / 2, 92, 30, COLORS.emberHot, 'center', 'Georgia, serif', true);
  text(ctx, 'Choose your next room — the boss waits at the end.', W / 2, 124, 15, COLORS.dim, 'center', 'system-ui, sans-serif');
  // Edges.
  const byId = new Map(L.nodes.map((n) => [n.node.id, n]));
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  for (const slot of L.nodes) {
    for (const nextId of slot.node.next) {
      const to = byId.get(nextId);
      if (!to) continue;
      ctx.beginPath();
      ctx.moveTo(slot.x, slot.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
  }
  // Nodes.
  for (const slot of L.nodes) {
    const n = slot.node;
    const pulse = n.available ? 1 + 0.06 * Math.sin(t / 250) : 1;
    ctx.save();
    ctx.translate(slot.x, slot.y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = n.done ? '#3d2f12' : n.available ? '#1d3a24' : COLORS.panel;
    ctx.strokeStyle = n.done ? COLORS.gold : n.available ? COLORS.green : COLORS.panelEdge;
    ctx.lineWidth = n.available ? 4 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, slot.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const glyph = { combat: '⚔', elite: '★', rest: '✦', treasure: '◆', boss: '🔥' }[n.kind] ?? '?';
    text(ctx, glyph, 0, 1, n.kind === 'boss' ? 30 : 24, n.available || n.done ? COLORS.ink : COLORS.faint, 'center', 'Georgia, serif', true);
    ctx.restore();
    text(ctx, ROOM_LABEL[n.kind], slot.x, slot.y + slot.r + 16, 12, n.available ? COLORS.green : COLORS.dim, 'center', 'system-ui, sans-serif', true);
  }
  text(ctx, 'Legend: ⚔ fight  ·  ★ elite  ·  ✦ rest & heal  ·  ◆ treasure  ·  🔥 boss', W / 2, 640, 13, COLORS.faint, 'center', 'system-ui, sans-serif');
  const deckBtn = L.buttons.find((b) => b.id === 'deck');
  if (deckBtn) {
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, deckBtn.x, deckBtn.y, deckBtn.w, deckBtn.h, 8);
    ctx.fill();
    text(ctx, `Deck ${state.deck.length} [D]`, deckBtn.x + deckBtn.w / 2, deckBtn.y + 19, 12, COLORS.ink, 'center', 'system-ui, sans-serif');
  }
}

function drawReward(ctx, state, L, title, sub) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);
  text(ctx, title, W / 2, 150, 34, COLORS.emberHot, 'center', 'Georgia, serif', true);
  text(ctx, sub, W / 2, 190, 15, COLORS.dim, 'center', 'system-ui, sans-serif');
  (state.reward?.options ?? []).forEach((id, i) => {
    const slot = L.rewardCards[i];
    drawCard(ctx, { uid: -1 - i, id }, slot.x, slot.y, { playable: true });
  });
  const skip = L.buttons.find((b) => b.id === 'skip');
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, skip.x, skip.y, skip.w, skip.h, 10);
  ctx.fill();
  ctx.stroke();
  text(ctx, 'Skip', skip.x + skip.w / 2, skip.y + skip.h / 2 + 1, 16, COLORS.ink, 'center', 'system-ui, sans-serif', true);
}

function drawRest(ctx, state, L) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'EMBER SHRINE', W / 2, 150, 34, COLORS.emberHot, 'center', 'Georgia, serif', true);
  text(ctx, 'A quiet pocket of warmth. Choose one blessing.', W / 2, 190, 15, COLORS.dim, 'center', 'system-ui, sans-serif');
  for (const b of L.buttons) {
    ctx.fillStyle = COLORS.panel;
    ctx.strokeStyle = COLORS.ember;
    ctx.lineWidth = 2;
    roundRect(ctx, b.x, b.y, b.w, b.h, 12);
    ctx.fill();
    ctx.stroke();
    if (b.id === 'restHeal') {
      text(ctx, '✦  Rest', b.x + b.w / 2, b.y + 32, 20, COLORS.ink, 'center', 'Georgia, serif', true);
      text(ctx, `Heal ${Math.floor(state.player.maxHp * 0.3)} HP`, b.x + b.w / 2, b.y + 62, 14, COLORS.dim, 'center', 'system-ui, sans-serif');
    } else {
      text(ctx, '⚔  Sharpen', b.x + b.w / 2, b.y + 32, 20, COLORS.ink, 'center', 'Georgia, serif', true);
      text(ctx, '+1 Strength for the run', b.x + b.w / 2, b.y + 62, 14, COLORS.dim, 'center', 'system-ui, sans-serif');
    }
  }
}

function drawTitle(ctx, state, L, t) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);
  // Ember glow.
  const glow = ctx.createRadialGradient(W / 2, 250, 40, W / 2, 250, 320);
  glow.addColorStop(0, 'rgba(255,122,47,0.28)');
  glow.addColorStop(1, 'rgba(255,122,47,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  const bob = Math.sin(t / 500) * 4;
  text(ctx, '♦', W / 2, 150 + bob, 64, COLORS.ember, 'center', 'Georgia, serif', true);
  text(ctx, 'EMBER PACT', W / 2, 250, 72, COLORS.emberHot, 'center', 'Georgia, serif', true);
  text(ctx, 'A roguelike deckbuilder up the Ashen Spire', W / 2, 310, 20, COLORS.dim, 'center', 'Georgia, serif');
  const start = L.buttons.find((b) => b.id === 'start');
  ctx.fillStyle = COLORS.ember;
  roundRect(ctx, start.x, start.y, start.w, start.h, 14);
  ctx.fill();
  text(ctx, 'CLIMB THE SPIRE', start.x + start.w / 2, start.y + start.h / 2 + 1, 22, '#1c1016', 'center', 'system-ui, sans-serif', true);
  text(ctx, 'Build a deck. Fight fiends. Beat the Hollow Flame.', W / 2, 570, 15, COLORS.dim, 'center', 'system-ui, sans-serif');
  text(ctx, 'Mouse: click cards & rooms  ·  Keys: 1–7 play cards, E end turn, D deck', W / 2, 600, 13, COLORS.faint, 'center', 'system-ui, sans-serif');
  if (state.best > 0) text(ctx, `Best run: ${state.best} rooms cleared`, W / 2, 640, 13, COLORS.gold, 'center', 'system-ui, sans-serif');
}

function drawEnd(ctx, state, L, won) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 240, 40, W / 2, 240, 320);
  glow.addColorStop(0, won ? 'rgba(255,179,71,0.25)' : 'rgba(229,72,77,0.18)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  text(ctx, won ? 'THE SPIRE IS YOURS!' : 'THE EMBERS FADE', W / 2, 200, 46, won ? COLORS.emberHot : COLORS.red, 'center', 'Georgia, serif', true);
  text(ctx, won ? 'The Hollow Flame is out. The warden climbs down a legend.' : 'Your run ends here — but the deck remembers.', W / 2, 260, 17, COLORS.dim, 'center', 'Georgia, serif');
  const s = state.stats;
  text(ctx, `Rooms cleared: ${s.roomsCleared}   ·   Cards played: ${s.cardsPlayed}   ·   Damage dealt: ${s.damageDealt}`, W / 2, 330, 16, COLORS.ink, 'center', 'system-ui, sans-serif');
  text(ctx, `Deck size: ${state.deck.length} cards`, W / 2, 362, 14, COLORS.dim, 'center', 'system-ui, sans-serif');
  const again = L.buttons.find((b) => b.id === 'again');
  ctx.fillStyle = COLORS.ember;
  roundRect(ctx, again.x, again.y, again.w, again.h, 12);
  ctx.fill();
  text(ctx, 'PLAY AGAIN', again.x + again.w / 2, again.y + again.h / 2 + 1, 20, '#1c1016', 'center', 'system-ui, sans-serif', true);
}

function drawDeckViewer(ctx, state) {
  ctx.fillStyle = 'rgba(10,6,10,0.88)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, `YOUR DECK — ${state.deck.length} cards`, W / 2, 60, 28, COLORS.emberHot, 'center', 'Georgia, serif', true);
  text(ctx, 'Press D or Esc to close', W / 2, 92, 13, COLORS.dim, 'center', 'system-ui, sans-serif');
  const counts = new Map();
  for (const c of state.deck) counts.set(c.id, (counts.get(c.id) ?? 0) + 1);
  const ids = [...counts.keys()].sort();
  const { w, h } = cardSize();
  const perRow = 7;
  const gap = 12;
  const totalW = perRow * w + (perRow - 1) * gap;
  let x0 = (W - totalW) / 2;
  let y0 = 130;
  ids.forEach((id, i) => {
    const x = x0 + (i % perRow) * (w + gap);
    const y = y0 + Math.floor(i / perRow) * (h + 26);
    drawCard(ctx, { uid: -100 - i, id }, x, y, { playable: true });
    text(ctx, `×${counts.get(id)}`, x + w / 2, y + h + 12, 13, COLORS.gold, 'center', 'system-ui, sans-serif', true);
  });
}

export function draw(state, ctx, t) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);
  const L = layout(state);
  switch (state.screen) {
    case 'title': drawTitle(ctx, state, L, t); break;
    case 'map': drawMap(ctx, state, L, t); break;
    case 'combat': drawCombat(ctx, state, L, t); break;
    case 'reward': drawReward(ctx, state, L, 'VICTORY — CHOOSE A CARD', 'Add one card to your deck, or skip.'); break;
    case 'treasure': drawReward(ctx, state, L, 'TREASURE CACHE', 'Take one card for your deck, or skip.'); break;
    case 'rest': drawRest(ctx, state, L); break;
    case 'victory': drawEnd(ctx, state, L, true); break;
    case 'defeat': drawEnd(ctx, state, L, false); break;
    default: drawTitle(ctx, state, L, t); break;
  }
  if (state.showDeck) drawDeckViewer(ctx, state);
  return L;
}
