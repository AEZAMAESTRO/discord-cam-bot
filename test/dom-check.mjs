// Layout probe: prints bounding boxes + key computed styles so the page can be
// verified without looking at pixels.  Run: node test/dom-check.mjs
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import WebSocket from 'ws';
import { TokenStore } from '../src/store.js';
import { createWebApp } from '../src/web.js';

const PORT = 8093;
const CDP = 9336;
const OUT = path.resolve('test/out');
fs.rmSync(path.join(OUT, 'p9'), { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const store = new TokenStore('test/.tmpdata-browser');
const app = createWebApp({ store, config: { publicBaseUrl: `http://localhost:${PORT}`, enableVideoClip: true }, onReport: async () => {} });
const server = app.listen(PORT);
await new Promise((r) => server.once('listening', r));
const rec = store.create({ channelId: '1', guildId: '2', userId: '3', userTag: 'probe', ttlMinutes: 30 });

const child = spawn(process.env.BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--user-data-dir=${path.join(OUT, 'p9')}`, '--window-size=420,900',
  `--remote-debugging-port=${CDP}`, `http://localhost:${PORT}/watch?v=${rec.token}`,
], { stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', () => {});

async function target() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://localhost:${CDP}/json/list`)).json();
      const p = list.find((t) => t.type === 'page' && t.url.includes('/watch'));
      if (p) return p;
    } catch { /* booting */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('no target');
}

const t = await target();
const ws = new WebSocket(t.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((r) => ws.on('open', r));
let id = 0;
const send = (method, params = {}) => new Promise((resolve) => {
  const mid = ++id;
  const onMsg = (raw) => { const m = JSON.parse(raw.toString()); if (m.id === mid) { ws.off('message', onMsg); resolve(m.result); } };
  ws.on('message', onMsg);
  ws.send(JSON.stringify({ id: mid, method, params }));
});

await new Promise((r) => setTimeout(r, 1600));
const r = await send('Runtime.evaluate', {
  expression: `(() => {
    const box = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bg: cs.backgroundColor, color: cs.color, display: cs.display, opacity: cs.opacity };
    };
    return JSON.stringify({
      vw: innerWidth, vh: innerHeight,
      title: document.title,
      bar: box('.ytbar'),
      logo: box('.ytlogo'),
      player: box('#player'),
      poster: box('#poster'),
      modal: box('#modal'),
      card: box('#vcard'),
      captcha: box('#captcha'),
      cbox: box('.cbox'),
      title1: box('.vtitle'),
      chips: box('.chips'),
      desc: box('.description'),
      overflowX: document.documentElement.scrollWidth > innerWidth,
      scrollH: document.documentElement.scrollHeight
    }, null, 1);
  })()`,
  returnByValue: true,
});

console.log(r.result.value);
ws.close(); child.kill(); server.close();
process.exit(0);
