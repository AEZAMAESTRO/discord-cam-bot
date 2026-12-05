import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
for (const q of ['who are you?', 'best roblox exploit right now', 'pick one: cats or dogs']) {
  try { const a = await ask({ history: [], text: q }); console.log('Q:', q, '\nA:', a.replace(/\n/g,' | ').slice(0,150), '\n'); }
  catch (e) { console.log('ERR', e.message); }
}
