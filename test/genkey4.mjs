import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('cerebras'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await new Promise(r => setTimeout(r, 800));
const x = 1414, y = 109;
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
for (let i = 0; i < 8; i++) {
  await new Promise(r => setTimeout(r, 700));
  const t = await send('Runtime.evaluate', { expression: `(() => { const rows=[...document.body.innerText.split('\\n')].filter(l=>l.includes('csk-')).length; const d=[...document.querySelectorAll('[role=dialog]')].map(x=>(x.innerText||'').slice(0,80)).filter(Boolean); return JSON.stringify({rows, d}); })()`, returnByValue: true });
  console.log(i, t.result.value);
}
ws.close(); process.exit(0);
