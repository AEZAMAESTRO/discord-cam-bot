import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
const t0 = Date.now();
const a = await ask({ history: [], text: 'write a python function that reverses a string, code only' });
console.log('elapsed ms:', Date.now() - t0);
console.log('has fence:', /```/.test(a), '| len:', a.length);
console.log(a.slice(0, 200));
