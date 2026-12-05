import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('cerebras'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });

await send('Browser.grantPermissions', { origin: 'https://cloud.cerebras.ai', permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });

// find the row containing the key and its buttons
const btn = await send('Runtime.evaluate', { expression: `(() => {
  const row = [...document.querySelectorAll('tr')].find(r => (r.innerText||'').includes('csk-'));
  if (!row) return 'no row';
  const btns = [...row.querySelectorAll('button, svg, [role=button]')].map(b => (b.getAttribute('aria-label')||b.title||b.tagName));
  const b = row.querySelector('button') || row.querySelector('[role=button]');
  if (!b) return 'no btn: ' + JSON.stringify(btns);
  const r = b.getBoundingClientRect();
  return JSON.stringify({ x: Math.round(r.x + r.width/2), y: Math.round(r.y + r.height/2), btns });
})()`, returnByValue: true });
console.log('row btn:', btn.result.value);
const info = JSON.parse(btn.result.value);
if (info.x) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: info.x, y: info.y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: info.x, y: info.y, button: 'left', buttons: 0, clickCount: 1 });
  await new Promise(r => setTimeout(r, 1500));
}
const clip = await send('Runtime.evaluate', { expression: `navigator.clipboard.readText().then(t => t).catch(e => 'ERR ' + e.message)`, awaitPromise: true, returnByValue: true });
console.log('clipboard:', clip.result.value);
ws.close(); process.exit(0);
