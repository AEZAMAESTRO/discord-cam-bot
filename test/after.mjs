import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
const t0 = Date.now();
const a = await ask({ history: [], text: 'make a fast inverse square root in cpp, explain briefly' });
console.log('ms', Date.now() - t0, '| len', a.length);
console.log(a.slice(0, 120).replace(/\n/g, ' '));
