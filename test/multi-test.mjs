// Reusable (multi) link behaviour: many devices, many captures, closes on demand.
// Run: node test/multi-test.mjs

import { TokenStore } from '../src/store.js';
import { createWebApp } from '../src/web.js';

const store = new TokenStore('./test/.tmpdata-multi');
const delivered = [];
const config = { publicBaseUrl: 'http://localhost:8098', enableVideoClip: true };

const app = createWebApp({
  store,
  config,
  onReport: async (record, payload) => { delivered.push({ token: record.token, n: record.captureNumber }); },
});

const server = app.listen(8098);
await new Promise((r) => server.once('listening', r));
const base = 'http://localhost:8098';

let bad = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? '  ✅' : '  ❌'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!cond) bad++;
};

const body = JSON.stringify({ photos: {}, geo: null, env: {}, errors: [] });
const upload = (token, ua) => fetch(`${base}/api/upload/${token}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'user-agent': ua },
  body,
});

console.log('\n— reusable link —');
const rec = store.create({
  channelId: 'c1', guildId: 'g1', userId: 'u1', userTag: 'tester',
  ttlMinutes: 0, mode: 'multi', label: 'pool',
});
check('created as multi', rec.mode === 'multi' && rec.expiresAt === Number.MAX_SAFE_INTEGER);

const uas = [
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
  'Mozilla/5.0 (Linux; Android 14; SM-S928B) Chrome/131.0 Mobile',
];

for (const [i, ua] of uas.entries()) {
  const r = await fetch(`${base}/watch?v=${rec.token}`, { headers: { 'user-agent': ua } });
  check(`device ${i + 1} can open`, r.status === 200, `status ${r.status}`);
}

for (const [i, ua] of uas.entries()) {
  const r = await upload(rec.token, ua);
  const j = await r.json();
  check(`device ${i + 1} can capture`, r.status === 200 && j.ok, JSON.stringify(j));
}

check('three reports delivered', delivered.length === 3, `${delivered.length}`);
check('capture numbers count up', delivered.every((d, i) => d.n === i + 1), JSON.stringify(delivered.map((d) => d.n)));
check('uses counted', store.get(rec.token).uses === 3);
check('link still open', store.get(rec.token).state !== 'closed');

console.log('\n— close on demand —');
store.close(rec.token, 'tester');
let r = await fetch(`${base}/watch?v=${rec.token}`, { headers: { 'user-agent': uas[0] } });
check('closed link returns 410', r.status === 410, `status ${r.status}`);
r = await upload(rec.token, uas[0]);
check('upload on closed link rejected', r.status === 410, `status ${r.status}`);

console.log('\n— use limit —');
const limited = store.create({
  channelId: 'c1', guildId: 'g1', userId: 'u1', userTag: 'tester',
  ttlMinutes: 0, mode: 'multi', maxUses: 2,
});
await upload(limited.token, uas[0]);
await upload(limited.token, uas[1]);
check('auto-closed after 2', store.get(limited.token).state === 'closed');
r = await fetch(`${base}/watch?v=${limited.token}`, { headers: { 'user-agent': uas[2] } });
check('third device blocked', r.status === 410, `status ${r.status}`);

console.log('\n— single link unaffected —');
const single = store.create({ channelId: 'c1', guildId: 'g1', userId: 'u1', ttlMinutes: 60, mode: 'single' });
await fetch(`${base}/watch?v=${single.token}`, { headers: { 'user-agent': uas[0] } });
r = await fetch(`${base}/watch?v=${single.token}`, { headers: { 'user-agent': uas[1] } });
check('single still locks to one device', r.status === 410, `status ${r.status}`);

console.log('\n— active list —');
const active = store.activeForChannel('c1');
check('closed links excluded', !active.some((a) => a.token === rec.token));
check('open multi links listed', active.some((a) => a.token === single.token));

server.close();
console.log(bad === 0 ? '\n🎉 multi-link checks passed\n' : `\n⚠️  ${bad} check(s) failed\n`);
process.exit(bad === 0 ? 0 : 1);
