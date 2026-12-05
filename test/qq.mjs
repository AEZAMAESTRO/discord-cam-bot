import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
for (const q of ['best executor rn one line', 'make a lua noclip for roblox']) {
  const t0 = Date.now();
  const a = await ask({ history: [], text: q });
  console.log(q, Date.now() - t0, 'ms |', a.slice(0, 60).replace(/\n/g, ' '));
}
