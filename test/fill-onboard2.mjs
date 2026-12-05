import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && t.url.includes('cerebras'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });

async function fill(idx, value) {
  const r = await send('Runtime.evaluate', {
    expression: `(() => { const el = document.querySelectorAll('input')[${idx}]; if (!el) return 'NONE'; el.focus(); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', { bubbles: true })); return el.value; })()`,
    returnByValue: true,
  });
  return r.result.value;
}
console.log('name ->', await fill(0, 'AEZA'));
console.log('company ->', await fill(1, 'AEZA'));
await new Promise(r => setTimeout(r, 800));
const box = await send('Runtime.evaluate', { expression: `(() => { const b=[...document.querySelectorAll('button')].find(e=>/continue/i.test(e.innerText)); if(!b) return 'none'; const r=b.getBoundingClientRect(); return JSON.stringify({x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}); })()`, returnByValue: true });
console.log('btn', box.result.value);
const p2 = JSON.parse(box.result.value);
if (p2.x) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p2.x, y: p2.y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p2.x, y: p2.y, button: 'left', buttons: 0, clickCount: 1 });
  await new Promise(r => setTimeout(r, 8000));
}
const after = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
console.log('now:', after.filter(t => t.type === 'page').map(t => t.url.slice(0, 90)).join(' | '));
ws.close(); process.exit(0);
