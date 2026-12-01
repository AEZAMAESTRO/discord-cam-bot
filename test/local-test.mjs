// Local smoke test: exercises the one-time link flow + report builder
// without needing a Discord token.  Run: node test/local-test.mjs

import { TokenStore } from '../src/store.js';
import { createWebApp } from '../src/web.js';
import { buildReport } from '../src/report.js';

const store = new TokenStore('./test/.tmpdata');

const sent = [];
const config = {
  publicBaseUrl: 'http://localhost:8099',
  enableVideoClip: true,
};

const app = createWebApp({
  store,
  config,
  onReport: async (record, payload, serverInfo) => {
    const report = buildReport(record, payload, serverInfo);
    sent.push({ record, payload, report });
  },
});

const server = app.listen(8099);
await new Promise((r) => server.once('listening', r));

const base = 'http://localhost:8099';
let failures = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? '  ✅' : '  ❌'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!cond) failures++;
};

// fake a tiny jpeg
const tinyJpeg = 'data:image/jpeg;base64,' + Buffer.from(
  'ffd8ffe000104a46494600010100000100010000ffdb004300' + '00'.repeat(20) + 'ffd9', 'hex'
).toString('base64');

console.log('\n— token store —');
const rec = store.create({
  channelId: '123', guildId: '456', userId: '789', userTag: 'tester#0001',
  ttlMinutes: 60, label: 'smoke test',
});
check('token created', !!rec.token && rec.state === 'pending', rec.token);

const HUMAN_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';
const DISCORD_UA = 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)';

console.log('\n— crawler prefetch must not consume the link —');
let res = await fetch(`${base}/watch?v=${rec.token}`, { headers: { 'user-agent': DISCORD_UA } });
check('crawler gets the page', res.status === 200, `status ${res.status}`);
check('state still pending after crawler', store.get(rec.token).state === 'pending');
res = await fetch(`${base}/watch?v=${rec.token}`, { headers: { 'user-agent': 'Twitterbot/1.0' } });
check('second crawler still allowed', res.status === 200);
check('state still pending', store.get(rec.token).state === 'pending');

console.log('\n— first human open (device A) —');
res = await fetch(`${base}/watch?v=${rec.token}`, { redirect: 'manual', headers: { 'user-agent': HUMAN_UA } });
const html = await res.text();
const cookieA = (res.headers.getSetCookie?.() || [])[0]?.split(';')[0] || '';
check('GET page 200', res.status === 200, `status ${res.status}`);
check('page contains token', html.includes(rec.token));
check('page has video flag', /window\.__VIDEO__ = true/.test(html));
check('session cookie set', cookieA.startsWith('sid='), cookieA.slice(0, 12) + '…');
check('state -> opened', store.get(rec.token).state === 'opened');

console.log('\n— crawler after a human opened —');
res = await fetch(`${base}/watch?v=${rec.token}`, { headers: { 'user-agent': DISCORD_UA } });
check('crawler still allowed', res.status === 200);
check('binding unchanged', store.get(rec.token).sessionId !== '' && store.get(rec.token).state === 'opened');

console.log('\n— second human, different device —');
res = await fetch(`${base}/watch?v=${rec.token}`, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0' } });
check('blocked with 410', res.status === 410, `status ${res.status}`);

console.log('\n— re-open, same device —');
res = await fetch(`${base}/watch?v=${rec.token}`, { headers: { cookie: cookieA, 'user-agent': HUMAN_UA } });
check('allowed with same cookie', res.status === 200, `status ${res.status}`);

console.log('\n— re-open, same device, cookie lost —');
res = await fetch(`${base}/watch?v=${rec.token}`, { headers: { 'user-agent': HUMAN_UA } });
const cookieB = (res.headers.getSetCookie?.() || [])[0]?.split(';')[0] || '';
check('allowed on UA match', res.status === 200, `status ${res.status}`);
check('session rebound', cookieB.length > 6 && store.get(rec.token).sessionId === cookieB.slice(4));

console.log('\n— upload —');
const payload = {
  photos: { back: tinyJpeg, front: tinyJpeg },
  geo: { coords: { latitude: 24.7136, longitude: 46.6753, accuracy: 12, altitude: null, heading: null, speed: 0 }, timestamp: Date.now() },
  env: {
    userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36',
    platform: 'Linux armv8l',
    locale: 'en-US, ar-SA',
    hardware: { cores: 8, memoryGB: 8, maxTouchPoints: 5, pointer: 'coarse (touch)' },
    screen: { width: 412, height: 915, dpr: 2.625, colorDepth: 24, innerWidth: 412, innerHeight: 850, orientation: 'portrait-primary' },
    time: { local: '2026-11-30 22:30:00', tz: 'Asia/Riyadh', intl: 'en-US', offsetLabel: '+03:00' },
    network: { effectiveType: '4g', downlink: 4.5 },
    battery: { supported: true, level: '72%', charging: false },
    gpu: { renderer: 'Mali-G78', vendor: 'ARM' },
    mediaDevices: {
      videoinputs: [{ label: 'camera2 1, facing back' }, { label: 'camera2 0, facing front' }],
      audioinputs: [{ label: 'mic' }],
      allLabels: ['videoinput: camera2 1', 'videoinput: camera2 0', 'audioinput: mic'],
    },
    permissions: { geolocation: 'granted', camera: 'granted', microphone: 'denied' },
    fingerprint: { canvasHash: 'abc123def456', audioHash: 'f00d', localIps: '192.168.1.44' },
    incognitoGuess: false,
    misc: { adblock: false, doNotTrack: null, cookieEnabled: true, fontsDetected: 'Arial, Roboto' },
    storage: { quota: '3 GB' },
  },
  video: null,
  videoMime: null,
  errors: [],
};

res = await fetch(`${base}/api/upload/${rec.token}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', cookie: cookieB, 'user-agent': HUMAN_UA, 'x-forwarded-for': '8.8.8.8' },
  body: JSON.stringify(payload),
});
const uploadBody = await res.json();
check('upload 200', res.status === 200, JSON.stringify(uploadBody));
check('report delivered once', sent.length === 1);
check('token completed', store.get(rec.token).state === 'completed');

const r = sent[0]?.report;
check('embeds built', r?.embeds?.length >= 3, `${r?.embeds?.length} embeds`);
check('attachments built', r?.files?.length === 2, `${r?.files?.length} files`);
const allText = JSON.stringify(r?.embeds?.map((e) => e.toJSON()));
check('gps in report', allText.includes('24.713600'));
check('maps link present', allText.includes('google.com/maps'));
check('device model parsed', allText.includes('SM-G991B'));
check('canvas hash present', allText.includes('abc123def456'));
check('local ip present', allText.includes('192.168.1.44'));

console.log('\n— after completion —');
res = await fetch(`${base}/watch?v=${rec.token}`, { headers: { cookie: cookieA } });
check('link closed', res.status === 410, `status ${res.status}`);
res = await fetch(`${base}/api/upload/${rec.token}`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
});
check('double upload rejected', res.status === 409, `status ${res.status}`);

console.log('\n— health —');
res = await fetch(`${base}/health`);
const health = await res.json();
check('health ok', health.ok === true, JSON.stringify(health.tokens));

console.log('\n— static assets —');
for (const f of ['/capture.css', '/capture.js']) {
  const rr = await fetch(base + f);
  check(`${f} served`, rr.status === 200, `status ${rr.status}`);
}

server.close();
console.log(`\n${failures === 0 ? '🎉 all checks passed' : `⚠️  ${failures} check(s) failed`}\n`);
process.exit(failures === 0 ? 0 : 1);
