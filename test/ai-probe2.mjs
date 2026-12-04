import 'dotenv/config';
import { Client, GatewayIntentBits } from 'discord.js';
const c = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] });
c.on('raw', (p) => { if (p.t === 'MESSAGE_CREATE') console.log('RAW', p.d.channel_id, JSON.stringify(p.d.content)); });
c.on('messageCreate', (m) => console.log('EVT', m.channelId, JSON.stringify(m.content)));
c.once('ready', async () => {
  console.log('ready');
  const r = await fetch('https://discord.com/api/v9/channels/1578401242139459655/messages', {
    method: 'POST',
    headers: { Authorization: `Bot ${process.env.AI_CAMERA_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: 'start' }),
  });
  console.log('posted', r.status);
});
await c.login(process.env.AI_BOT_TOKEN);
await new Promise(r => setTimeout(r, 14000));
await c.destroy();
