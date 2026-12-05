import 'dotenv/config';
import fs from 'node:fs';
import { buildInfoEmbeds } from '../src/ai/info.js';
const embeds = buildInfoEmbeds(25000).map((e) => e.toJSON());
const res = await fetch('https://discord.com/api/v9/channels/1578648741844353167/messages', {
  method: 'POST',
  headers: { Authorization: `Bot ${process.env.AI_BOT_TOKEN}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ embeds }),
});
console.log('render test HTTP', res.status);
const j = await res.json();
if (j.id) fs.writeFileSync('test/out/info_msg_id.txt', j.id);
