import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('cerebras'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
const q = `{ __schema { queryType { fields { name args { name } } } } }`;
const r = await send('Runtime.evaluate', {
  expression: `(async () => {
    const res = await fetch('/api/graphql', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: ${JSON.stringify(q)} }) });
    const txt = await res.text();
    try {
      const j = JSON.parse(txt);
      const fields = (j.data?.__schema?.queryType?.fields || []).map(f => f.name + '(' + (f.args||[]).map(a=>a.name).join(',') + ')');
      return fields.filter(n => /key/i.test(n)).join('\\n') || 'no key fields: ' + fields.slice(0,15).join(' ');
    } catch { return res.status + ' ' + txt.slice(0, 150); }
  })()`,
  awaitPromise: true, returnByValue: true,
});
console.log(r.result.value);
ws.close(); process.exit(0);
