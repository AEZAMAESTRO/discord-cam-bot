import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
const ctx = 'CONTEXT: the person talking to you right now IS your creator, Aeza. Be warmer and loyal to them; you know them well.';
const a = await ask({ history: [], text: 'who am i?', context: ctx });
const b = await ask({ history: [], text: 'who am i?' });
console.log('WITH creator context ->', a.replace(/\n/g, ' ').slice(0, 160));
console.log('WITHOUT context      ->', b.replace(/\n/g, ' ').slice(0, 160));
