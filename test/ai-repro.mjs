import 'dotenv/config';
import { Client, GatewayIntentBits, ChannelType, OverwriteType } from 'discord.js';
const c = new Client({ intents: [GatewayIntentBits.Guilds] });
await c.login('${process.env.AI_BOT_TOKEN}');
const g = await c.guilds.fetch('1573976387700793434');
await g.roles.fetch().catch(()=>{});
const everyoneId = g.roles.everyone?.id || g.id;
console.log('everyoneId', everyoneId, 'me', c.user.id);
try {
  const ch = await g.channels.create({
    name: 'ai-repro2', type: ChannelType.GuildText, parent: '1573976392691884093',
    permissionOverwrites: [
      { id: everyoneId, type: OverwriteType.Role, deny: ['ViewChannel'] },
      { id: '1068838916301529118', type: OverwriteType.Member, allow: ['ViewChannel','SendMessages'] },
      { id: c.user.id, type: OverwriteType.Member, allow: ['ViewChannel','SendMessages','ManageMessages'] },
    ],
  });
  console.log('OK', ch.id);
} catch (e) { console.log('FAIL', e.message); console.log('RAW', JSON.stringify(e.rawError)); }
await c.destroy();
