import 'dotenv/config';
import { Client, GatewayIntentBits } from 'discord.js';
const c = new Client({ intents: [GatewayIntentBits.Guilds] });
await c.login(`${process.env.AI_BOT_TOKEN}`);
const ch = await c.channels.fetch('1578408688891330715');
const user = await c.users.fetch('1068838916301529118');
try {
  await ch.permissionOverwrites.edit(user, { ViewChannel: false, SendMessages: false });
  console.log('lock OK');
  await ch.permissionOverwrites.edit(user, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
  console.log('unlock OK');
} catch (e) { console.log('FAIL', e.message, JSON.stringify(e.rawError)); }
await c.destroy();
