import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
for (const q of ['pick one: cats or dogs','make a roblox esp in lua']) {
  const t0 = Date.now();
  const a = await ask({ history: [], text: q });
  console.log(Date.now() - t0, 'ms |', a.slice(0, 60).replace(/\n/g, ' '));
}
