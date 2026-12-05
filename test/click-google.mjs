import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('cerebras'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
const box = await send('Runtime.evaluate', { expression: `(() => { const b=[...document.querySelectorAll('button,a')].find(e=>e.innerText.trim()==='GOOGLE'); if(!b) return null; const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`, returnByValue: true });
if (!box.result.value) { console.log('no button'); process.exit(1); }
const { x, y } = JSON.parse(box.result.value);
console.log('clicking at', x, y);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
await new Promise(r => setTimeout(r, 6000));
const after = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
for (const t of after) if (/accounts\.google|google\.com\/o\/oauth/.test(t.url)) console.log('TARGET:', t.type, t.url.slice(0, 90));
ws.close(); process.exit(0);
