import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
const q = 'Make me a lua script for Roblox, a frame menu with noclip, esp and aimbot';
for (const m of ['gemini-3.1-flash-lite', 'gemini-3-flash-preview']) {
  process.env.AI_MODEL = m;
  const t0 = Date.now();
  try {
    const a = await ask({ history: [], text: q });
    console.log(m, '|', Date.now() - t0, 'ms | len', a.length,
      '| toggle', /MouseButton1Click/.test(a),
      '| drag', /InputChanged|Draggable/.test(a),
      '| aim-move', /CFrame.lookAt|lookAt|MouseBehavior/.test(a),
      '| pcall', /pcall/.test(a),
      '| beam/highlight', /Highlight|BillboardGui|Drawing/.test(a));
  } catch (e) { console.log(m, 'ERR', e.message); }
}