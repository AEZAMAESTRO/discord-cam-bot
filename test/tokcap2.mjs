import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('/developers/applications'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
let token = null;
ws.on('message', (raw) => {
  const m = JSON.parse(raw);
  if (m.method === 'Network.requestWillBeSent') {
    const h = m.params.request.headers || {};
    for (const k of Object.keys(h)) if (k.toLowerCase() === 'authorization') { const v = h[k]; if (v && v.split('.').length === 3) token = v; }
  }
});
await send('Network.enable', {});
await send('Runtime.evaluate', { expression: `(()=>{const c=document.querySelectorAll('input[type=checkbox]')[4]; c.click(); c.click();})()` });
await new Promise(r => setTimeout(r, 9000));
console.log(token ? 'TOKEN=' + token : 'none');
ws.close(); process.exit(0);
