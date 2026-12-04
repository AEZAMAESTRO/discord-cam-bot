// Tiny CDP driver against the user's real Edge (port 9444).
//   node test/edge.mjs text
//   node test/edge.mjs eval "document.title"
//   node test/edge.mjs goto "https://..."
//   node test/edge.mjs click "css selector"
//   node test/edge.mjs type "css selector" "value"
import WebSocket from 'ws';

const PORT = Number(process.env.CDP_PORT || 9444);
const [cmd, a, b] = process.argv.slice(2);

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const match = process.env.CDP_MATCH;
const page = (match ? list.find((t) => t.type === 'page' && t.url.includes(match)) : null)
  || list.find((t) => t.type === 'page' && /^https?:/.test(t.url) && !t.url.startsWith('chrome://'))
  || list.find((t) => t.type === 'page');
if (!page) { console.error('no page target'); process.exit(1); }

const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((r) => ws.on('open', r));
let id = 0;
const send = (method, params = {}) => new Promise((resolve) => {
  const mid = ++id;
  const onMsg = (raw) => { const m = JSON.parse(raw.toString()); if (m.id === mid) { ws.off('message', onMsg); resolve(m.result); } };
  ws.on('message', onMsg);
  ws.send(JSON.stringify({ id: mid, method, params }));
});

const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r?.exceptionDetails) return `ERROR: ${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description || ''}`;
  return r?.result?.value;
};

if (cmd === 'goto') {
  await send('Page.enable');
  await send('Page.navigate', { url: a });
  console.log('navigated');
} else if (cmd === 'text') {
  console.log(String(await evalJs('document.body.innerText')).slice(0, 2500));
} else if (cmd === 'eval') {
  console.log(JSON.stringify(await evalJs(a), null, 1));
} else if (cmd === 'click') {
  console.log(await evalJs(`(() => {
    const el = document.querySelector(${JSON.stringify(a)});
    if (!el) return 'not found';
    el.scrollIntoView({block:'center'});
    el.click();
    return 'clicked ' + (el.tagName || '');
  })()`));
} else if (cmd === 'type') {
  console.log(await evalJs(`(() => {
    const el = document.querySelector(${JSON.stringify(a)});
    if (!el) return 'not found';
    el.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, ${JSON.stringify(b)});
    el.dispatchEvent(new Event('input', {bubbles:true}));
    el.dispatchEvent(new Event('change', {bubbles:true}));
    return 'typed';
  })()`));
} else {
  console.log('unknown cmd');
}

ws.close();
process.exit(0);
