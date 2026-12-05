import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
const q = 'Make me a lua script for Roblox, a frame menu with noclip, esp and aimbot';
const t0 = Date.now();
const a = await ask({ history: [], text: q });
console.log('ms', Date.now() - t0, '| len', a.length, '| fenced', /```/.test(a));
console.log('features: noclip', /CanCollide/i.test(a), '| esp', /Highlight|BillboardGui|Drawing/.test(a), '| aimbot', /MouseButton2|lookAt/i.test(a), '| ui', /Frame|ScreenGui/.test(a));
console.log(a.slice(0, 220).replace(/\n/g, ' '));
