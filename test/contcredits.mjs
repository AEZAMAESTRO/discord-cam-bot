import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('cerebras'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
const click = async (x, y) => {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
};
await click(764, 455);  // free option
await new Promise(r => setTimeout(r, 700));
await click(764, 563);  // continue
await new Promise(r => setTimeout(r, 7000));
const t = await send('Runtime.evaluate', { expression: `(() => { const d=[...document.querySelectorAll('[role=dialog]')].map(x=>(x.innerText||'').replace(/\\s+/g,' ').slice(0,60)).filter(Boolean); return JSON.stringify({dialogs:d, url: location.href.slice(0,70)}); })()`, returnByValue: true });
console.log(t.result.value);
ws.close(); process.exit(0);
