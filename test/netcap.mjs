import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('cerebras'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
const urls = [];
ws.on('message', (raw) => {
  try {
    const m = JSON.parse(raw);
    if (m.method === 'Network.requestWillBeSent') urls.push(m.params.request.url);
  } catch {}
});
await send('Network.enable', {});
await send('Page.reload', { ignoreCache: false });
await new Promise(r => setTimeout(r, 12000));
const api = [...new Set(urls.filter(u => !/\.(js|css|png|svg|woff2?|jpg|ico)(\?|$)/.test(u)))];
console.log(api.slice(0, 25).join('\n'));
ws.close(); process.exit(0);
