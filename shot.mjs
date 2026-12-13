// Screenshot helper for Ember Pact: drives headless Chrome over CDP and
// captures one URL as a JPEG.
//   node shot.mjs <url> <out.jpg> [width] [height]
// Waits until window.__shotReady is true, then captures. Chrome itself is
// launched separately with --remote-debugging-port=9222.
const url = process.argv[2];
const out = process.argv[3];
const width = Number(process.argv[4] || 1280);
const height = Number(process.argv[5] || 720);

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

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
const current = await send('Runtime.evaluate', { expression: 'location.href', returnByValue: true });
if (current?.result?.result?.value !== url) {
  await send('Page.navigate', { url });
}

let ready = false;
for (let i = 0; i < 100; i += 1) {
  await new Promise((r) => setTimeout(r, 100));
  const res = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
  if (res?.result?.result?.value === true) {
    ready = true;
    break;
  }
}
if (!ready) {
  console.error('shot never became ready; errors:', errors.join(' | ') || '(none)');
  process.exit(1);
}
await new Promise((r) => setTimeout(r, 400));
const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
const data = shot?.result?.data;
if (!data) {
  console.error('no screenshot data');
  process.exit(1);
}
const { writeFileSync } = await import('node:fs');
const buf = Buffer.from(data, 'base64');
writeFileSync(out, buf);
console.log(JSON.stringify({ out, bytes: buf.length, errors }));
ws.close();
process.exit(0);
