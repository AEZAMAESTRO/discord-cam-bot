import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('discord.com'));
if (!page) { console.log('no page'); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
let token = null;
ws.on('message', (raw) => {
  const m = JSON.parse(raw);
  if (!/ExtraInfo/.test(m.method || '')) return;
  const h = m.params?.headers || {};
  for (const k of Object.keys(h)) if (k.toLowerCase() === 'authorization') { const v = h[k]; if (v && v.split('.').length === 3) token = v; }
});
await send('Network.enable', {});
await send('Page.enable', {});
await send('Page.navigate', { url: 'https://discord.com/developers/applications' });
await new Promise(r => setTimeout(r, 12000));
console.log(token ? 'TOKEN=' + token : 'none');
ws.close(); process.exit(0);
