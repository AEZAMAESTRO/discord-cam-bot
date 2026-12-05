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
  const m = JSON.parse(raw);
  if (m.method === 'Network.requestWillBeSent') urls.push(m.params.request.url);
  if (m.method === 'Page.frameNavigated') urls.push('NAV ' + m.params.frame.url);
});
await send('Network.enable', {});
await send('Page.enable', {});
await send('Runtime.evaluate', { expression: `window.scrollTo(0,0)` });
await new Promise(r => setTimeout(r, 500));
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 1053, y: 398, button: 'left', clickCount: 1 });
await new Promise(r => setTimeout(r, 80));
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 1053, y: 398, button: 'left', clickCount: 1 });
await new Promise(r => setTimeout(r, 7000));
console.log('requests:', urls.filter(u => !/\.(png|jpg|css|woff|svg)/.test(u)).slice(-12).join('\n  '));
const after = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
console.log('\ntargets:', after.map(t => t.type + ' ' + t.url.slice(0, 70)).join('\n  '));
ws.close(); process.exit(0);
