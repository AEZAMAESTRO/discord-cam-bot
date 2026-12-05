import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && /claude/i.test(t.url));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });

// capture any response containing a key
await send('Runtime.evaluate', { expression: `
window.__keys = [];
if (!window.__wrapped) {
  window.__wrapped = true;
  const of = window.fetch;
  window.fetch = async function (...a) {
    const r = await of.apply(this, a);
    try { const c = r.clone(); c.text().then(t => { if (t && t.includes('sk-ant')) window.__keys.push(t); }).catch(()=>{}); } catch {}
    return r;
  };
  const oo = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (...a) { this.addEventListener('load', () => { try { if (this.responseText && this.responseText.includes('sk-ant')) window.__keys.push(this.responseText); } catch {} }); return oo.apply(this, a); };
}
'ok'` });

const box = await send('Runtime.evaluate', { expression: `(() => { const b=[...document.querySelectorAll('button')].find(e=>(e.innerText||'').trim()==='Create key'); if(!b) return 'none'; const r=b.getBoundingClientRect(); return JSON.stringify({x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2)}); })()`, returnByValue: true });
console.log('btn', box.result.value);
const p = JSON.parse(box.result.value);
if (p.x) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', buttons: 0, clickCount: 1 });
  await new Promise(r => setTimeout(r, 2500));
}
const dlg = await send('Runtime.evaluate', { expression: `JSON.stringify([...document.querySelectorAll('[role=dialog]')].map(d => d.innerText.replace(/\\s+/g,' ').slice(0,200)))`, returnByValue: true });
console.log('dialogs:', dlg.result.value);
ws.close(); process.exit(0);
