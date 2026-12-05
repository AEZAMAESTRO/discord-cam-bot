import WebSocket from 'ws';
const PORT = 9444;
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find(t => t.type === 'page' && /claude/i.test(t.url));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let id = 0;
const send = (m, p = {}) => new Promise(res => { const mid = ++id; const h = (raw) => { const x = JSON.parse(raw); if (x.id === mid) { ws.off('message', h); res(x.result); } }; ws.on('message', h); ws.send(JSON.stringify({ id: mid, method: m, params: p })); });

// arm a click counter to know whether events arrive
await send('Runtime.evaluate', { expression: `window.__c=0; document.addEventListener('click',()=>window.__c++,true); 'ok'` });

const el = await send('Runtime.evaluate', { expression: `(() => { const s=[...document.querySelectorAll('*')].find(e=>(e.innerText||'').trim()==='Continue with Google' && e.children.length===0); if(!s) return 'none'; return s.tagName + ' | parent=' + s.parentElement.tagName; })()`, returnByValue: true });
console.log('elem:', el.result.value);

const clicked = await send('Runtime.evaluate', { expression: `(() => { const s=[...document.querySelectorAll('*')].find(e=>(e.innerText||'').trim()==='Continue with Google' && e.children.length===0); if(!s) return 'none'; (s.closest('button,a,div[role=button]') || s).click(); return 'clicked'; })()`, returnByValue: true });
console.log('js click:', clicked.result.value);
await new Promise(r => setTimeout(r, 8000));

const c = await send('Runtime.evaluate', { expression: `String(window.__c) + ' | ' + location.href.slice(0, 80)`, returnByValue: true });
console.log('clicks seen:', c.result.value);
const after = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
console.log('pages:', after.filter(t => t.type === 'page').map(t => t.url.slice(0, 85)).join(' | '));
ws.close(); process.exit(0);
