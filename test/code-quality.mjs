import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
const q = 'Make me a lua script for Roblox, a frame menu with noclip, esp and aimbot';
const t0 = Date.now();
const a = await ask({ history: [], text: q });
console.log('ms', Date.now() - t0, '| len', a.length);
console.log('checks:',
  'noclip', /noclip/i.test(a),
  '| esp', /esp/i.test(a),
  '| aimbot', /aimbot/i.test(a),
  '| renderstepped', /RenderStepped|Heartbeat/i.test(a),
  '| frame', /Frame/.test(a),
  '| pcall', /pcall/i.test(a));
console.log(a.slice(0, 300));
