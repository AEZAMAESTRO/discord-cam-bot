// Real-browser test with a Chromium fake camera: proves the page runs, grabs
// both frames, records the clip, builds the fingerprint and uploads.
// Run: node test/browser-test.mjs

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';
import { TokenStore } from '../src/store.js';
import { createWebApp } from '../src/web.js';

const PORT = 8097;
const CDP_PORT = 9334;
const OUT = path.resolve('test/out');
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(path.join(OUT, 'profile2'), { recursive: true, force: true });

let captured = null;
const store = new TokenStore('test/.tmpdata-browser');

const app = createWebApp({
  store,
  config: { publicBaseUrl: `http://localhost:${PORT}`, enableVideoClip: true },
  onReport: async (record, payload) => {
    captured = payload;
    const save = (name, dataUrl) => {
      if (dataUrl) fs.writeFileSync(path.join(OUT, name), Buffer.from(dataUrl.split(',')[1], 'base64'));
    };
    save('back.jpg', payload.photos?.back);
    save('front.jpg', payload.photos?.front);
    if (payload.video) save(payload.videoMime?.includes('mp4') ? 'clip.mp4' : 'clip.webm', payload.video);
    fs.writeFileSync(path.join(OUT, 'payload.json'), JSON.stringify(payload, null, 2));
  },
});

const server = app.listen(PORT);
await new Promise((r) => server.once('listening', r));

const rec = store.create({ channelId: '1', guildId: '2', userId: '3', userTag: 'browsertest', ttlMinutes: 30 });
const browser = process.env.BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const child = spawn(browser, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--user-data-dir=${path.join(OUT, 'profile2')}`,
  '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
  '--autoplay-policy=no-user-gesture-required',
  '--window-size=420,900',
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
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('CDP target never appeared');
}

const t = await target();
const ws = new WebSocket(t.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((r) => ws.on('open', r));
let id = 0;
const send = (method, params = {}) => new Promise((resolve) => {
  const mid = ++id;
  const onMsg = (raw) => {
    const msg = JSON.parse(raw.toString());
    if (msg.id === mid) { ws.off('message', onMsg); resolve(msg.result); }
  };
  ws.on('message', onMsg);
  ws.send(JSON.stringify({ id: mid, method, params }));
});

// Wait for the flow to finish (max 25s)
// tick the verification checkbox as a visitor would
await new Promise((r) => setTimeout(r, 1400));
await send('Runtime.evaluate', { expression: "document.getElementById('cbox').click()" });

let done = false;
for (let i = 0; i < 50; i++) {
  await new Promise((r) => setTimeout(r, 500));
  const r = await send('Runtime.evaluate', {
    expression: "document.getElementById('done').hidden === false || document.getElementById('fail').hidden === false",
    returnByValue: true,
  });
  if (r.result?.value) { done = true; break; }
}

const shot = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(path.join(OUT, 'screenshot.png'), Buffer.from(shot.data, 'base64'));

const state = await send('Runtime.evaluate', {
  expression: `JSON.stringify({ steps: [...document.querySelectorAll('#steps li')].map(l => l.dataset.step + ':' + (l.className || 'pending')) })`,
  returnByValue: true,
});

let failures = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? '  ✅' : '  ❌'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!cond) failures++;
};

console.log('\n— browser capture —');
check('flow reached a terminal state', done);
check('report uploaded', !!captured);
if (captured) {
  const env = captured.env || {};
  check('back photo taken', (captured.photos?.back?.length || 0) > 5000, `${captured.photos?.back?.length} chars`);
  check('front photo taken', (captured.photos?.front?.length || 0) > 5000, `${captured.photos?.front?.length} chars`);
  check('clip recorded', (captured.video?.length || 0) > 2000, `${captured.video?.length || 0} chars`);
  check('canvas fingerprint', !!env.fingerprint?.canvasHash);
  check('audio fingerprint', !!env.fingerprint?.audioHash);
  check('webrtc ips', !!env.fingerprint?.localIps);
  check('screen metrics', !!env.screen?.width);
  check('battery probe', env.battery?.supported !== undefined);
  check('device list', Array.isArray(env.mediaDevices?.videoinputs));
  check('completed quickly', Number(captured.elapsedMs) < 12000, `${captured.elapsedMs}ms`);
  check('no fatal camera errors', !(captured.errors || []).some((e) => /NotAllowed|NotFound/i.test(e)));
}
console.log('steps:', state.result?.value);
console.log(`screenshot: ${path.join(OUT, 'screenshot.png')}`);
console.log(failures === 0 ? '\n🎉 browser checks passed\n' : `\n⚠️  ${failures} browser check(s) failed\n`);

ws.close();
child.kill();
server.close();
process.exit(failures === 0 ? 0 : 1);
