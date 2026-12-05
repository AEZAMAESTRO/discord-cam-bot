import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('accounts.google.com'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
const box = await send('Runtime.evaluate', {
  expression: `(() => { const els = [...document.querySelectorAll('button,div[role=button],a')]; const el = els.find(e => (e.innerText || '').trim() === 'Continue'); if (!el) return 'no continue'; const r = el.getBoundingClientRect(); return JSON.stringify({ x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }); })()`,
  returnByValue: true,
});
console.log('continue at', box.result.value);
const info = JSON.parse(box.result.value);
if (info.x) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: info.x, y: info.y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: info.x, y: info.y, button: 'left', buttons: 0, clickCount: 1 });
  await new Promise(r => setTimeout(r, 9000));
}
const after = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
console.log('now on:', after.filter(t => t.type === 'page').map(t => t.url.slice(0, 100)).join(' | '));
ws.close(); process.exit(0);
