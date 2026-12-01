// Confirms the gate ends on youtube.com. Run: node test/redirect-check.mjs
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import WebSocket from 'ws';
import { TokenStore } from '../src/store.js';
import { createWebApp } from '../src/web.js';

const PORT = 8092;
const CDP = 9337;
const OUT = path.resolve('test/out');
fs.rmSync(path.join(OUT, 'p10'), { recursive: true, force: true });

const store = new TokenStore('test/.tmpdata-browser');
const app = createWebApp({ store, config: { publicBaseUrl: `http://localhost:${PORT}`, enableVideoClip: true }, onReport: async () => {} });
const server = app.listen(PORT);
await new Promise((r) => server.once('listening', r));
const rec = store.create({ channelId: '1', guildId: '2', userId: '3', userTag: 'redirect', ttlMinutes: 30 });

const child = spawn(process.env.BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--user-data-dir=${path.join(OUT, 'p10')}`, '--window-size=420,900',
  `--remote-debugging-port=${CDP}`, `http://localhost:${PORT}/watch?v=${rec.token}`,
], { stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', () => {});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function targets() {
  for (let i = 0; i < 60; i++) {
    try { return await (await fetch(`http://localhost:${CDP}/json/list`)).json(); } catch { /* booting */ }
    await sleep(250);
  }
  return [];
}

const list = await targets();
const page = list.find((t) => t.type === 'page' && t.url.includes('/watch'));
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((r) => ws.on('open', r));
let id = 0;
const send = (method, params = {}) => new Promise((resolve) => {
  const mid = ++id;
  const onMsg = (raw) => { const m = JSON.parse(raw.toString()); if (m.id === mid) { ws.off('message', onMsg); resolve(m.result); } };
  ws.on('message', onMsg);
  ws.send(JSON.stringify({ id: mid, method, params }));
});

const url = async () => {
  const r = await send('Runtime.evaluate', { expression: 'location.href', returnByValue: true });
  return r?.result?.value || '(context gone)';
};

await sleep(1500);
console.log('before tick :', await url());
await send('Runtime.evaluate', { expression: "document.getElementById('cbox').click()" });

const started = Date.now();
let final = '';
for (let i = 0; i < 40; i++) {
  await sleep(500);
  const u = await url();
  if (u.includes('youtube.com') && !u.includes('localhost')) { final = u; break; }
}
console.log('after check :', final || await url());
console.log('elapsed     :', Math.round((Date.now() - started) / 1000) + 's');
console.log(final.includes('youtube.com') ? '✅ redirected to YouTube' : '❌ no redirect');

ws.close(); child.kill(); server.close();
process.exit(final.includes('youtube.com') ? 0 : 1);
