import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('cerebras'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
const box = await send('Runtime.evaluate', { expression: `(() => { const b=[...document.querySelectorAll('button')].find(e=>/start with limited free credits/i.test(e.innerText)); if(!b) return 'none'; const r=b.getBoundingClientRect(); return JSON.stringify({x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),disabled:b.disabled}); })()`, returnByValue: true });
console.log('free btn', box.result.value);
const p2 = JSON.parse(box.result.value);
if (p2.x && !p2.disabled) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p2.x, y: p2.y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p2.x, y: p2.y, button: 'left', buttons: 0, clickCount: 1 });
  await new Promise(r => setTimeout(r, 6000));
}
const after = await send('Runtime.evaluate', { expression: `document.body.innerText.slice(0,300)`, returnByValue: true });
console.log('page now:', after.result.value.replace(/\n+/g, ' | ').slice(0, 260));
ws.close(); process.exit(0);
