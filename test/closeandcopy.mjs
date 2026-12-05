import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('cerebras'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
await send('Browser.grantPermissions', { origin: 'https://cloud.cerebras.ai', permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
const click = async (x, y) => { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); };

await click(983, 73);                 // close payment dialog
await new Promise(r => setTimeout(r, 1200));
await click(1414, 109);               // GENERATE API KEY
await new Promise(r => setTimeout(r, 2500));

const rowInfo = await send('Runtime.evaluate', { expression: `(() => { const rows=[...document.querySelectorAll('tr')].filter(r=>(r.innerText||'').includes('csk-')); return JSON.stringify({count: rows.length, texts: rows.map(r=>(r.innerText||'').split('\\n').filter(l=>l.includes('csk-'))[0])}); })()`, returnByValue: true });
console.log('rows:', rowInfo.result.value);

// click the copy icon of the first row
const cb = await send('Runtime.evaluate', { expression: `(() => { const rows=[...document.querySelectorAll('tr')].filter(r=>(r.innerText||'').includes('csk-')); const row=rows[0]; if(!row) return 'none'; const b=row.querySelector('button[aria-label*="Copy"]'); const r=b.getBoundingClientRect(); return JSON.stringify({x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2)}); })()`, returnByValue: true });
console.log('copy btn', cb.result.value);
const c = JSON.parse(cb.result.value);
if (c.x) { await click(c.x, c.y); await new Promise(r => setTimeout(r, 1500)); }
const clip = await send('Runtime.evaluate', { expression: `navigator.clipboard.readText()`, awaitPromise: true, returnByValue: true });
console.log('CLIP:', JSON.stringify(clip.result.value));
ws.close(); process.exit(0);
