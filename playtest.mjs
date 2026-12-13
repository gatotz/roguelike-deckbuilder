// Play-test driver for Ember Pact: loads the game over CDP and plays a
// full run with real mouse clicks (title -> map -> combat -> reward ->
// next room), re-reading the hand before every click so positions are
// always current. Reports the live state plus any JS errors.
//   node playtest.mjs <url>
const url = process.argv[2];

const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((t) => t.type === 'page');
if (!page) {
  console.error('no page target');
  process.exit(1);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (msg) => {
  const data = JSON.parse(msg.data);
  if (data.id !== undefined && pending.has(data.id)) {
    pending.get(data.id)(data);
    pending.delete(data.id);
  } else if (data.method === 'Runtime.exceptionThrown') {
    errors.push(JSON.stringify(data.params.exceptionDetails).slice(0, 500));
  }
};
await new Promise((resolve) => { ws.onopen = resolve; });
function send(method, params = {}) {
  const mid = ++id;
  return new Promise((resolve) => {
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
}
async function evalJs(expr) {
  const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (res?.result?.exceptionDetails) return { error: JSON.stringify(res.result.exceptionDetails).slice(0, 400) };
  return res?.result?.result?.value;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function click(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(180);
}
function handPos(n, i) {
  const w = 148, gap = 8;
  return { x: (1280 - (n * w + (n - 1) * gap)) / 2 + i * (w + gap) + w / 2, y: 598 };
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url });
await sleep(1500);

const snap = async () => evalJs(`(() => { const s = window.__ember; if (!s) return 'no-state';
  return JSON.stringify({ screen: s.screen, hp: s.player.hp, energy: s.player.energy, hand: s.hand.map(c => c.id), enemies: s.enemies.map(e => e.hp), turn: s.turn, floor: s.floor, deck: s.deck.length, log: s.log.slice(-2) }); })()`);

console.log('0 title:', await snap());
await click(640, 502); // CLIMB THE SPIRE
await sleep(400);
console.log('1 map:', await snap());
await click(230, 210); // first map node (stage 0, lane 0)
await sleep(400);
console.log('2 combat:', await snap());

// Play up to 8 combats / 40 turns, advancing through reward + map each time.
for (let step = 0; step < 40; step += 1) {
  const st = JSON.parse(await snap());
  console.log(`step ${step}:`, await snap());
  if (st.screen === 'victory' || st.screen === 'defeat') break;
  if (st.screen === 'reward' || st.screen === 'treasure') {
    // Click the first reward card (centered at 640, 348).
    await click(640, 348);
    await sleep(400);
    continue;
  }
  if (st.screen === 'map') {
    // Click the first available node: probe the state for its position.
    const pos = await evalJs(`(() => { const s = window.__ember; const xs = [230, 440, 650, 860, 1070]; const ys = [210, 360, 510]; const n = s.map.nodes.find(n => n.available && !n.done); if (!n) return null; return JSON.stringify({ x: xs[n.stage] ?? 1070, y: n.kind === 'boss' ? 360 : ys[n.lane] }); })()`);
    if (!pos) { console.log('no available node'); break; }
    const p = JSON.parse(pos);
    await click(p.x, p.y);
    await sleep(400);
    continue;
  }
  if (st.screen === 'rest') {
    await click(640 - 180, 345); // Rest (heal)
    await sleep(400);
    continue;
  }
  if (st.screen !== 'combat') break;
  // Combat: play every playable attack, then every playable skill, then end turn.
  let played = true;
  let guard = 0;
  while (played && guard < 12) {
    guard += 1;
    const cur = JSON.parse(await snap());
    if (cur.screen !== 'combat') { played = false; break; }
    const hand = cur.hand;
    // Prefer an attack we can afford; otherwise a skill.
    const idx = hand.findIndex((id) => ['strike', 'ember', 'spark', 'heavy', 'cinder', 'backdraft'].includes(id));
    const sidx = hand.findIndex((id) => ['guard', 'ironwall', 'focus', 'quickdraw', 'secondwind', 'mend', 'thorn', 'smoke'].includes(id));
    const pickIdx = idx !== -1 ? idx : sidx;
    if (pickIdx === -1) { played = false; break; }
    const before = cur.enemies.join(',');
    const p = handPos(hand.length, pickIdx);
    await click(p.x, p.y);
    const sel = await evalJs(`window.__ember.selectedCard`);
    if (sel) {
      const epos = await evalJs(`(() => { const s = window.__ember; const alive = s.enemies.filter(e => e.hp > 0); if (!alive.length) return null; const ew = 170; const total = alive.length * ew + (alive.length - 1) * 36; return JSON.stringify({ x: (1280 - total) / 2 + ew / 2, y: 191 }); })()`);
      if (epos) await click(JSON.parse(epos).x, JSON.parse(epos).y);
    }
    const after = JSON.parse(await snap());
    if (after.screen !== 'combat') { played = false; break; }
    if (after.hand.length === cur.hand.length && after.energy === cur.energy && after.enemies.join(',') === before) {
      // Nothing changed (e.g. not enough energy): stop playing this turn.
      played = false;
    }
  }
  // End turn.
  await click(1160, 660);
  await sleep(400);
}
console.log('final:', await snap());
console.log('ERRORS:', errors.length ? errors.join(' | ') : '(none)');
ws.close();
process.exit(0);
