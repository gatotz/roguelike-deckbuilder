// Focused probe: click one Strike card, then click the enemy, and dump state.
const url = process.argv[2];
const list = await (await fetch('http://127.0.0.1:9222/json')).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (msg) => {
  const data = JSON.parse(msg.data);
  if (data.id !== undefined && pending.has(data.id)) { pending.get(data.id)(data); pending.delete(data.id); }
  else if (data.method === 'Runtime.exceptionThrown') errors.push(JSON.stringify(data.params.exceptionDetails).slice(0, 400));
};
await new Promise((r) => { ws.onopen = r; });
function send(method, params = {}) {
  const mid = ++id;
  return new Promise((resolve) => { pending.set(mid, resolve); ws.send(JSON.stringify({ id: mid, method, params })); });
}
async function evalJs(expr) {
  const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  return res?.result?.result?.value;
}
async function click(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url });
await sleep(1200);
await click(640, 502); // start
await sleep(300);
await click(230, 210); // first map node
await sleep(300);
console.log('combat:', await evalJs(`JSON.stringify({screen: window.__ember.screen, hand: window.__ember.hand.map(c=>c.id), energy: window.__ember.player.energy, enemies: window.__ember.enemies.map(e=>({hp:e.hp}))})`));
// Find a strike in hand and click it.
const hand = await evalJs(`JSON.stringify(window.__ember.hand.map((c,i)=>({i, id:c.id, uid:c.uid})))`);
console.log('hand:', hand);
const cards = JSON.parse(hand);
const strike = cards.find((c) => c.id === 'strike' || c.id === 'ember');
if (strike) {
  const n = cards.length, w = 148, gap = 8;
  const x = (1280 - (n * w + (n - 1) * gap)) / 2 + strike.i * (w + gap) + w / 2;
  console.log('clicking card', strike.id, 'at', x, 598);
  await click(x, 598);
  await sleep(300);
  console.log('after card click: selectedCard =', await evalJs(`window.__ember.selectedCard`), 'message =', await evalJs(`window.__ember.message`));
  console.log('clicking enemy at 640,191');
  await click(640, 191);
  await sleep(300);
  console.log('after enemy click:', await evalJs(`JSON.stringify({enemies: window.__ember.enemies.map(e=>e.hp), energy: window.__ember.player.energy, hand: window.__ember.hand.map(c=>c.id), log: window.__ember.log.slice(-3)})`));
}
console.log('ERRORS:', errors.length ? errors.join(' | ') : '(none)');
ws.close();
process.exit(0);
