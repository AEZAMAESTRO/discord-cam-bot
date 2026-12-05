import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('cerebras'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
const expr = `(async () => {
  const org = 'org_3wm3cxtv28rrhn8wjvfdd2yy';
  const proj = 'prj_459w83m2t9562wftpxj3n6ww';
  const paths = [
    '/api/api-keys', '/api/keys', '/api/v1/api-keys',
    '/api/orgs/' + org + '/api-keys', '/api/orgs/' + org + '/projects/' + proj + '/api-keys',
    '/api/projects/' + proj + '/api-keys', '/api/user/api-keys'
  ];
  const out = [];
  for (const p of paths) {
    try {
      const r = await fetch(p, { credentials: 'include' });
      const t = await r.text();
      out.push(p + ' -> ' + r.status + ' ' + t.slice(0, 120).replace(/\\s+/g, ' '));
    } catch (e) { out.push(p + ' -> ERR ' + e.message); }
  }
  return out.join('\\n');
})()`;
const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
console.log(r.result.value);
ws.close(); process.exit(0);
