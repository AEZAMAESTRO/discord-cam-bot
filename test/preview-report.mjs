// Prints the report exactly as it will look in Discord (text only).
import { buildReport } from '../src/report.js';

const rec = {
  token: 'demo123456', userTag: 'aeza#0001', userId: '1234567890', channelId: '1',
  ip: '176.119.14.22', label: 'test link',
};

const tiny = 'data:image/jpeg;base64,' + Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex').toString('base64');

const payload = {
  photos: { back: tiny, front: tiny },
  geo: { coords: { latitude: 24.713552, longitude: 46.675297, accuracy: 8, altitude: 612.4, heading: null, speed: 0 }, timestamp: Date.now() },
  video: null,
  env: {
    userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    userAgentData: { model: 'SM-S928B', platform: 'Android 14.0.0', browserName: 'Google Chrome', browserVersion: '131.0.6778.135' },
    platform: 'Linux armv8l', locale: 'en-US, en, ar',
    hardware: { cores: 8, memoryGB: 8, maxTouchPoints: 5, pointer: 'coarse (touch)', hover: false },
    screen: { width: 360, height: 780, dpr: 3, colorDepth: 24, innerWidth: 360, innerHeight: 780, orientation: 'portrait-primary' },
    time: { local: '2026-11-30 22:31:04', tz: 'Asia/Riyadh', intl: 'en-US', offsetLabel: '+03:00' },
    network: { effectiveType: '4g', downlink: 12.5, rtt: 50 },
    battery: { supported: true, level: '84%', charging: true },
    gpu: { renderer: 'Mali-G715-Immortalis MC11' },
    mediaDevices: {
      videoinputs: [{ label: 'camera2 1, facing back' }, { label: 'camera2 0, facing front' }],
      audioinputs: [{ label: 'Built-in mic' }],
      allLabels: ['videoinput: camera2 1, facing back', 'videoinput: camera2 0, facing front', 'audioinput: Built-in mic'],
    },
    permissions: { geolocation: 'granted', camera: 'granted', microphone: 'prompt', notifications: 'denied' },
    fingerprint: { canvasHash: '9f2c48ae11b7f0c3d5e8a', audioHash: '4c1f0be27a', localIps: '192.168.1.44, 2a00:1:2::3' },
    incognitoGuess: false,
    storage: { quota: '2.9 GB', usage: '12 MB' },
    misc: { adblock: false, doNotTrack: null, cookieEnabled: true, fontsDetected: 'Arial, Roboto, Segoe UI', referrer: '' },
  },
  errors: [],
};

const serverInfo = {
  ip: '176.119.14.22',
  ipInfo: {
    city: 'Riyadh', region: 'Riyadh', country: 'Saudi Arabia', countryCode: 'SA',
    postal: '12271', lat: 24.7743, lon: 46.7386, isp: 'STC MBB', org: 'Saudi Telecom Company', asn: 'AS25019', timezone: 'Asia/Riyadh',
  },
};

const { embeds, files } = buildReport(rec, payload, serverInfo);
console.log(`attachments: ${files.map((f) => f.name).join(', ')}\n`);
for (const e of embeds) {
  const j = e.toJSON();
  console.log('='.repeat(70));
  console.log(`TITLE: ${j.title || ''}${j.author ? '   (author: ' + j.author.name + ')' : ''}`);
  if (j.description) console.log(j.description);
  for (const f of j.fields || []) console.log(`  ▸ ${f.name}: ${f.value}`);
  if (j.image) console.log(`  [image: ${j.image.url}]`);
  if (j.footer) console.log(`  footer: ${j.footer.text}`);
}
