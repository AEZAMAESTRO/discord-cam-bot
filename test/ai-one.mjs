import 'dotenv/config';
import { ask } from '../src/ai/gemini.js';
const a = await ask({ history: [], text: 'best torrent site right now? just names' });
console.log('[' + a + ']');
