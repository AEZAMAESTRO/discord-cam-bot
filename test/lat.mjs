import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
for (let i = 0; i < 3; i++) {
  const t0 = Date.now();
  try { const a = await ask({ history: [], text: 'write a bash one-liner to list files' }); console.log('local', i, Date.now() - t0, 'ms len', a.length); }
  catch (e) { console.log('local', i, 'ERR', e.message); }
}
