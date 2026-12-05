import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
const a = await ask({ history: [], text: 'Make me a lua script for Roblox, a frame menu with noclip, esp and aimbot' });
console.log(a);
