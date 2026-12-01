// Live end-to-end check against the public tunnel + real Discord channel.
// Mint token -> headless browser with fake camera -> verify the message landed.
// Run: node test/live-check.mjs

import { spawn } from 'node:child_process';
import 'dotenv/config';

const BASE = process.env.PUBLIC_BASE_URL;
const TOKEN = process.env.DISCORD_TOKEN;
const CHANNEL = process.env.LIVE_TEST_CHANNEL || '1573976392691884095';
const API = 'https://discord.com/api/v9';
const H = { Authorization: `Bot ${TOKEN}`, 'content-type': 'application/json' };

if (!BASE || !TOKEN) {
  console.error('PUBLIC_BASE_URL / DISCORD_TOKEN missing');
  process.exit(1);
}

const before = await (await fetch(`${API}/channels/${CHANNEL}/messages?limit=10`, { headers: H })).json();
const beforeIds = new Set(before.map((m) => m.id));
console.log(`channel has ${before.length} recent messages, baseline captured`);

const minted = await (await fetch(`${BASE}/api/dev/token`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ channelId: CHANNEL }),
})).json();
if (!minted.ok) {
  console.error('mint failed', minted);
  process.exit(1);
}
console.log('link:', minted.url);

const child = spawn(process.env.BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  `--user-data-dir=${process.env.TEMP}\\cam-live-${Date.now()}`,
  '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
  '--autoplay-policy=no-user-gesture-required', '--window-size=420,900',
  minted.url,
], { stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', () => {});

console.log('browser opened, waiting 22s for capture + delivery…');
await new Promise((r) => setTimeout(r, 22000));
child.kill();

let found = null;
for (let i = 0; i < 10; i++) {
  const msgs = await (await fetch(`${API}/channels/${CHANNEL}/messages?limit=10`, { headers: H })).json();
  found = msgs.find((m) => !beforeIds.has(m.id) && m.author?.id === '1573984413534912593');
  if (found) break;
  await new Promise((r) => setTimeout(r, 1500));
}

if (!found) {
  console.log('❌ no message delivered');
  process.exit(1);
}

const embedText = JSON.stringify(found.embeds);
console.log('✅ message delivered id=' + found.id);
console.log('   attachments:', found.attachments.map((a) => `${a.filename} (${a.size}b)`).join(', ') || 'none');
console.log('   embeds:', found.embeds.length);
console.log('   has gps:', /Latitude|maps|GPS/i.test(embedText));
console.log('   has ip block:', /IP-based|"IP"/.test(embedText));
console.log('   embed titles:', found.embeds.map((e) => e.title).join(' | '));
