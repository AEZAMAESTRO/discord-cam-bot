import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
const t0 = Date.now();
const a = await ask({ history: [], text: 'best executor rn one line' });
console.log('ms', Date.now() - t0, '|', a.slice(0, 70).replace(/\n/g, ' '));
