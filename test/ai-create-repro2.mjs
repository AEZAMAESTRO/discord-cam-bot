import 'dotenv/config';
import { Client, GatewayIntentBits, ChannelType, OverwriteType } from 'discord.js';
const c = new Client({ intents: [GatewayIntentBits.Guilds] });
await c.login(`${process.env.AI_BOT_TOKEN}`);
const g = await c.guilds.fetch('1573976387700793434');
await g.roles.fetch(); await g.channels.fetch();
const ev = g.roles.everyone.id;
const base = ['ViewChannel','SendMessages','ReadMessageHistory','AttachFiles','EmbedLinks'];
const other = '1573984413534912593';
const cases = {
  self_mm: [{ id: ev, type: 0, deny: ['ViewChannel'] }, { id: c.user.id, type: 1, allow: [...base, 'ManageMessages'] }],
  self_ar: [{ id: ev, type: 0, deny: ['ViewChannel'] }, { id: c.user.id, type: 1, allow: [...base, 'AddReactions'] }],
  other_mm: [{ id: ev, type: 0, deny: ['ViewChannel'] }, { id: other, type: 1, allow: [...base, 'ManageMessages'] }],
  other_ar: [{ id: ev, type: 0, deny: ['ViewChannel'] }, { id: other, type: 1, allow: [...base, 'AddReactions'] }],
};
for (const [k, ov] of Object.entries(cases)) {
  try { const ch = await g.channels.create({ name: 'ai-c-' + k.replace('_','-'), type: ChannelType.GuildText, parent: '1573976392691884093', permissionOverwrites: ov }); console.log(k, 'OK'); await ch.delete().catch(()=>{}); }
  catch (e) { console.log(k, 'FAIL', JSON.stringify(e.rawError)); }
}
await c.destroy();
