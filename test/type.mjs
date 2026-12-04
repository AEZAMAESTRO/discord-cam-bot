import WebSocket from 'ws';
const PORT = Number(process.env.CDP_PORT || 9444);
const [sel, text] = process.argv.slice(2);
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && /^https?:/.test(t.url));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
// focus
await send('Runtime.evaluate', { expression: `(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.focus();e.select&&e.select();})()` });
// real typing
await send('Input.insertText', { text });
const r = await send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(sel)}).value`, returnByValue: true });
console.log('value now:', JSON.stringify(r.result.value));
ws.close(); process.exit(0);
