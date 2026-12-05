import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('cerebras'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
await send('Browser.grantPermissions', { origin: 'https://cloud.cerebras.ai', permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
await new Promise(r => setTimeout(r, 300));

const box = await send('Runtime.evaluate', { expression: `(() => { const b=[...document.querySelectorAll('button')].find(e=>/generate api key/i.test(e.innerText)); if(!b) return 'none'; const r=b.getBoundingClientRect(); return JSON.stringify({x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}); })()`, returnByValue: true });
console.log('gen btn', box.result.value);
const p2 = JSON.parse(box.result.value);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p2.x, y: p2.y, button: 'left', buttons: 1, clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p2.x, y: p2.y, button: 'left', buttons: 0, clickCount: 1 });
await new Promise(r => setTimeout(r, 2500));

const txt = await send('Runtime.evaluate', { expression: `document.body.innerText`, returnByValue: true });
const rows = txt.result.value.split('\n').filter(l => l.includes('csk-'));
console.log('key rows:', JSON.stringify(rows));
const full = txt.result.value.match(/csk-[A-Za-z0-9_-]{20,}/);
console.log('full key in DOM:', full ? full[0] : 'none');
const clip = await send('Runtime.evaluate', { expression: `navigator.clipboard.readText()`, awaitPromise: true, returnByValue: true });
console.log('clipboard:', JSON.stringify(clip.result.value));
ws.close(); process.exit(0);
