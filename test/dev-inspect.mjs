// Dev tool: opens the capture page in headless Chromium with fake media and
// prints console output, JS exceptions, and the final DOM state.
// Run: node test/dev-inspect.mjs

import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import WebSocket from 'ws';
import { TokenStore } from '../src/store.js';
import { createWebApp } from '../src/web.js';

const PORT = 8096;
const CDP_PORT = 9333;
const OUT = path.resolve('test/out');
fs.mkdirSync(OUT, { recursive: true });

const store = new TokenStore('test/.tmpdata-browser');
let captured = null;
const app = createWebApp({
  store,
  config: { publicBaseUrl: `http://localhost:${PORT}`, enableVideoClip: true },
  onReport: async (record, payload) => {
    captured = payload;
    fs.writeFileSync(path.join(OUT, 'payload.json'), JSON.stringify(payload, null, 2));
  },
});
const server = app.listen(PORT);
await new Promise((r) => server.once('listening', r));

const rec = store.create({ channelId: '1', guildId: '2', userId: '3', userTag: 'inspect', ttlMinutes: 30 });

const browser = process.env.BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const child = spawn(browser, [
  '--headless=new',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  `--user-data-dir=${path.join(OUT, 'profile')}`,
  '--use-fake-ui-for-media-stream',
  '--use-fake-device-for-media-stream',
  '--autoplay-policy=no-user-gesture-required',
  '--window-size=420,900',
  `--remote-debugging-port=${CDP_PORT}`,
  `http://localhost:${PORT}/g/${rec.token}`,
], { stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', () => {});

async function getTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://localhost:${CDP_PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.url.includes('/g/'));
      if (page) return page;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('no CDP target');
}

const target = await getTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false });
let id = 0;
const pending = new Map();
const logs = [];
const exceptions = [];

ws.on('message', (raw) => {
  const msg = JSON.parse(raw.toString());
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg.result);
    pending.delete(msg.id);
    return;
  }
  if (msg.method === 'Runtime.consoleAPICalled') {
    logs.push(`[${msg.params.type}] ` + msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text) + ` @${d.url || ''}:${d.lineNumber}`);
  }
  if (msg.method === 'Log.entryAdded') {
    logs.push(`[log:${msg.params.entry.level}] ${msg.params.entry.text}`);
  }
});

const send = (method, params = {}) => new Promise((resolve) => {
  const mid = ++id;
  pending.set(mid, resolve);
  ws.send(JSON.stringify({ id: mid, method, params }));
});

await new Promise((r) => ws.on('open', r));
await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');

await new Promise((r) => setTimeout(r, Number(process.env.WAIT_MS || 26000)));

const evalId = (expr) => send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: false });

const state = await evalId(`JSON.stringify({
  url: location.href,
  token: window.__TOKEN__,
  videoFlag: window.__VIDEO__,
  secure: window.isSecureContext,
  steps: [...document.querySelectorAll('#steps li')].map(li => li.dataset.step + ':' + (li.className || 'pending')),
  badge: document.getElementById('badge')?.textContent,
  hint: document.getElementById('hint')?.textContent,
  stageHidden: document.getElementById('stage').hidden,
  doneHidden: document.getElementById('done').hidden,
  failHidden: document.getElementById('fail').hidden,
  failMsg: document.getElementById('failMsg')?.textContent,
  previewW: document.getElementById('preview')?.videoWidth,
})`);

console.log('STATE:', JSON.stringify(JSON.parse(state.result.value), null, 2));
console.log('\nCONSOLE:');
for (const l of logs) console.log('  ' + l);
console.log('\nEXCEPTIONS:');
for (const e of exceptions) console.log('  ' + e);
console.log('\nUPLOAD RECEIVED:', captured ? 'yes' : 'no');

ws.close();
child.kill();
server.close();
process.exit(0);
