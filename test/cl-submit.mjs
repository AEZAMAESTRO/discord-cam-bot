import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && /claude/i.test(t.url));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
const click = async (x, y) => { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); };

await send('Runtime.evaluate', { expression: `(() => { const i = document.querySelector('input[placeholder="my-dev-key"]'); if (!i) return 'no input'; i.focus(); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; s.call(i,'aeza-bot'); i.dispatchEvent(new Event('input',{bubbles:true})); return i.value; })()`, returnByValue: true });

const btn = await send('Runtime.evaluate', { expression: `(() => { const d=[...document.querySelectorAll('[role=dialog]')].find(x=>/Create API key/i.test(x.innerText)); const b=[...d.querySelectorAll('button')].find(e=>/^(create|create key|add)$/i.test((e.innerText||'').trim())); if(!b) return 'none: ' + [...d.querySelectorAll('button')].map(x=>x.innerText.trim()).join(','); const r=b.getBoundingClientRect(); return JSON.stringify({x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2)}); })()`, returnByValue: true });
console.log('submit', btn.result.value);
const p = JSON.parse(btn.result.value);
if (p.x) { await click(p.x, p.y); await new Promise(r => setTimeout(r, 3500)); }

const keys = await send('Runtime.evaluate', { expression: `JSON.stringify(window.__keys || [])`, returnByValue: true });
const arr = JSON.parse(keys.result.value);
console.log('captured bodies:', arr.length);
for (const b of arr) { const m = b.match(/sk-ant-[A-Za-z0-9_-]{20,}/); if (m) console.log('KEY:', m[0]); }
const dlg = await send('Runtime.evaluate', { expression: `[...document.querySelectorAll('[role=dialog]')].map(d => d.innerText.replace(/\\s+/g,' ').slice(0,200)).join(' || ')`, returnByValue: true });
console.log('dialog now:', dlg.result.value);
ws.close(); process.exit(0);
