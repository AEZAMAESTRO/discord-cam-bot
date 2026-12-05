import 'dotenv/config';
import { buildInfoEmbeds } from '../src/ai/info.js';
const embeds = buildInfoEmbeds(25000);
let total = 0;
for (const [i, e] of embeds.entries()) {
  const j = e.toJSON();
  const len = (j.description || '').length + (j.title || '').length + (j.footer?.text || '').length
    + (j.fields || []).reduce((a, f) => a + f.name.length + f.value.length, 0);
  total += len;
  console.log(`embed ${i + 1}: ${len} chars, fields=${(j.fields || []).length}`);
  for (const f of j.fields || []) {
    if (f.value.length > 1024) console.log('  !! field too long:', f.name, f.value.length);
    if (f.name.length > 256) console.log('  !! name too long:', f.name);
  }
  if ((j.description || '').length > 4096) console.log('  !! description too long');
}
console.log('TOTAL:', total, total <= 6000 ? 'OK' : 'TOO LONG');
