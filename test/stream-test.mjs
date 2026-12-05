import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
const t0 = Date.now();
let last = '';
const a = await ask({ history: [], text: 'can you give me a roblox executor recommendation? 2 lines', onPartial: (p) => { last = p } });
console.log('ms', Date.now() - t0, '| partials worked:', last.length > 0, '| final:', a.slice(0, 90));
