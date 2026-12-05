import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
for (let i = 0; i < 2; i++) {
  const t0 = Date.now();
  const a = await ask({ history: [], text: 'make a fortnite esp in cpp' });
  console.log('run', i, Date.now() - t0, 'ms len', a.length);
}
