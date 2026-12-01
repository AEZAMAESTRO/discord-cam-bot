// Visual/layout check: screenshots the poster state and the finished state,
// then reports layout metrics so the player frame can be verified headlessly.
// Run: node test/visual-check.mjs

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';
import { TokenStore } from '../src/store.js';
import { createWebApp } from '../src/web.js';

const PORT = 8094;
const CDP_PORT = 9335;
const OUT = path.resolve('test/out');
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(path.join(OUT, 'p3'), { recursive: true, force: true });

const store = new TokenStore('test/.tmpdata-browser');
const app = createWebApp({
  store,
  config: { publicBaseUrl: `http://localhost:${PORT}`, enableVideoClip: true },
  onReport: async () => {},
});
const server = app.listen(PORT);
await new Promise((r) => server.once('listening', r));

const rec = store.create({ channelId: '1', guildId: '2', userId: '3', userTag: 'visual', ttlMinutes: 30 });
const browser = process.env.BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const child = spawn(browser, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
  `--user-data-dir=${path.join(OUT, 'p3')}`,
  '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
  '--window-size=760,980', '--force-device-scale-factor=1',
  `--remote-debugging-port=${CDP_PORT}`,
  `http://localhost:${PORT}/g/${rec.token}`,
], { stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', () => {});

async function target() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://localhost:${CDP_PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page' && t.url.includes('/g/'));
      if (page) return page;
    } catch { /* booting */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('no target');
}

const t = await target();
const ws = new WebSocket(t.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((r) => ws.on('open', r));
let id = 0;
const send = (method, params = {}) => new Promise((resolve) => {
  const mid = ++id;
  const onMsg = (raw) => {
    const m = JSON.parse(raw.toString());
    if (m.id === mid) { ws.off('message', onMsg); resolve(m.result); }
  };
  ws.on('message', onMsg);
  ws.send(JSON.stringify({ id: mid, method, params }));
});

await send('Runtime.enable');
await send('Runtime.evaluate', { expression: "document.getElementById('cbox').click()" });
const metrics = async () => {
  const r = await send('Runtime.evaluate', {
    expression: `(() => {
      const p = document.getElementById('player');
      const pb = document.getElementById('playBtn');
      const po = document.getElementById('poster');
      const cs = getComputedStyle(pb);
      const b = p.getBoundingClientRect();
      return JSON.stringify({
        player: { w: Math.round(b.width), h: Math.round(b.height), ratio: +(b.width / b.height).toFixed(3) },
        playBtn: { w: Math.round(pb.getBoundingClientRect().width), visible: cs.opacity, top: Math.round(pb.getBoundingClientRect().top) },
        posterOpacity: getComputedStyle(po).opacity,
        controlsOpacity: getComputedStyle(document.getElementById('controls')).opacity,
        timelineFill: document.getElementById('fill').style.width,
        timeText: document.getElementById('tcur').textContent + ' / ' + document.getElementById('tdur').textContent,
        startedClass: p.className,
        title: document.querySelector('h1').textContent,
      });
    })()`,
    returnByValue: true,
  });
  return JSON.parse(r.result.value);
};

await new Promise((r) => setTimeout(r, 700));
const shotA = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(path.join(OUT, 'poster.png'), Buffer.from(shotA.data, 'base64'));
const before = await metrics();

// wait for finish
for (let i = 0; i < 50; i++) {
  await new Promise((r) => setTimeout(r, 400));
  const r = await send('Runtime.evaluate', {
    expression: "document.getElementById('done').hidden === false || document.getElementById('fail').hidden === false",
    returnByValue: true,
  });
  if (r.result?.value) break;
}
await new Promise((r) => setTimeout(r, 500));
const shotB = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(path.join(OUT, 'finished.png'), Buffer.from(shotB.data, 'base64'));
const after = await metrics();

console.log('BEFORE PLAY:', JSON.stringify(before, null, 2));
console.log('AFTER:', JSON.stringify(after, null, 2));

const ok = [
  ['player is 16:9', Math.abs(before.player.ratio - 1.7778) < 0.02],
  ['play button visible before start', Number(before.playBtn.visible) === 1],
  ['play button hidden after start', Number(after.playBtn.visible) === 0],
  ['poster hides on play', Number(after.posterOpacity) === 0],
  ['timeline completes', after.timelineFill === '100%'],
  ['time reaches end', after.timeText.startsWith('0:09')],
];
let bad = 0;
for (const [name, cond] of ok) { console.log(`${cond ? '  ✅' : '  ❌'} ${name}`); if (!cond) bad++; }

ws.close(); child.kill(); server.close();
process.exit(bad ? 1 : 0);
