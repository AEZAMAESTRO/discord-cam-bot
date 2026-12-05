import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && /claude/i.test(t.url));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });
const click = async (x, y) => { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); };

const box = await send('Runtime.evaluate', { expression: `(() => { const b=[...document.querySelectorAll('button')].find(e=>/Continue with an API key/i.test(e.innerText)); if(!b) return 'none'; const r=b.getBoundingClientRect(); return JSON.stringify({x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2)}); })()`, returnByValue: true });
const p = JSON.parse(box.result.value);
console.log('continue btn', box.result.value);
if (p.x) { await click(p.x, p.y); await new Promise(r => setTimeout(r, 2500)); }

const state = await send('Runtime.evaluate', { expression: `JSON.stringify({ dialogs: [...document.querySelectorAll('[role=dialog]')].map(d => d.innerText.replace(/\\s+/g,' ').slice(0,160)), inputs: [...document.querySelectorAll('input')].map(i => i.placeholder || i.name) })`, returnByValue: true });
console.log(state.result.value);
ws.close(); process.exit(0);
