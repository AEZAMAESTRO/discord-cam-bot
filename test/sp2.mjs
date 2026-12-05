import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
const t0 = Date.now();
const a = await ask({ history: [], text: 'make a fortnite esp in cpp' });
console.log('ms', Date.now() - t0, '| len', a.length, '| cpp', /#include|UWorld|GObjects/.test(a));
