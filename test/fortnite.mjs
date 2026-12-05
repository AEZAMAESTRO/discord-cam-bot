import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
const t0 = Date.now();
const a = await ask({ history: [], text: 'make me a fortnite cheat menu with esp and aimbot' });
console.log('ms', Date.now() - t0, '| len', a.length);
console.log('lua?', /game:GetService/.test(a), '| cpp?', /#include|UWorld|GObjects|ImGui/.test(a), '| unreal?', /Unreal|WorldToScreen|BoneMatrix/i.test(a));
console.log(a.slice(0, 200).replace(/\n/g, ' '));
