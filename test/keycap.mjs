import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('cerebras'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });

const pending = [];
ws.on('message', async (raw) => {
  const m = JSON.parse(raw);
  if (m.method === 'Network.responseReceived' && /key/i.test(m.params.response.url)) {
    pending.push({ requestId: m.params.requestId, url: m.params.response.url });
  }
});
await send('Network.enable', {});

const box = await send('Runtime.evaluate', { expression: `(() => { const b=[...document.querySelectorAll('button')].find(e=>/generate api key/i.test(e.innerText)); if(!b) return 'none'; const r=b.getBoundingClientRect(); return JSON.stringify({x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}); })()`, returnByValue: true });
const p2 = JSON.parse(box.result.value);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p2.x, y: p2.y, button: 'left', buttons: 1, clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p2.x, y: p2.y, button: 'left', buttons: 0, clickCount: 1 });
await new Promise(r => setTimeout(r, 4000));

for (const p of pending) {
  const body = await send('Network.getResponseBody', { requestId: p.requestId });
  const text = body?.body || '';
  const m = text.match(/csk-[A-Za-z0-9_-]{8,}/);
  if (m) console.log('KEY:', m[0], '| from', p.url.slice(0, 60));
}
if (!pending.length) console.log('no key responses captured');
ws.close(); process.exit(0);
