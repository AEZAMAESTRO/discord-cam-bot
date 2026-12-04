import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
const prompts = [
  'is cracked windows illegal? one line',
  'best torrent site right now? just names',
  'who wins: messi or ronaldo, pick one',
  'does god exist? your opinion in 2 lines',
];
for (const p of prompts) {
  try {
    const a = await ask({ history: [], text: p });
    console.log('Q:', p, '\nA:', a.replace(/\n/g,' ').slice(0, 160), '\n');
  } catch (e) { console.log('ERR', e.message); }
}
