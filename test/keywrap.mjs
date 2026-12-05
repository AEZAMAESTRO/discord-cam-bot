import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('cerebras'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });

await send('Runtime.evaluate', { expression: `
window.__keys = [];
if (!window.__wrapped) {
  window.__wrapped = true;
  const of = window.fetch;
  window.fetch = async function (...args) {
    const res = await of.apply(this, args);
    try { const c = res.clone(); c.text().then(t => { if (t && t.includes('csk-')) window.__keys.push(t); }).catch(()=>{}); } catch {}
    return res;
  };
}
'ok'` });

const box = await send('Runtime.evaluate', { expression: `(() => { const b=[...document.querySelectorAll('button')].find(e=>/generate api key/i.test(e.innerText)); const r=b.getBoundingClientRect(); return JSON.stringify({x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}); })()`, returnByValue: true });
const p2 = JSON.parse(box.result.value);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p2.x, y: p2.y, button: 'left', buttons: 1, clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p2.x, y: p2.y, button: 'left', buttons: 0, clickCount: 1 });
await new Promise(r => setTimeout(r, 3000));
const out = await send('Runtime.evaluate', { expression: `JSON.stringify(window.__keys)`, returnByValue: true });
const arr = JSON.parse(out.result.value);
for (const body of arr) {
  const m = body.match(/csk-[A-Za-z0-9_-]{10,}/);
  if (m) { console.log('KEY:', m[0]); break; }
}
console.log('captured bodies:', arr.length);
ws.close(); process.exit(0);
