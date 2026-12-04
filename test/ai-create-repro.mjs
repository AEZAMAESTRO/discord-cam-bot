import 'dotenv/config';
import { Client, GatewayIntentBits, ChannelType, OverwriteType } from 'discord.js';
const c = new Client({ intents: [GatewayIntentBits.Guilds] });
await c.login(`${process.env.AI_BOT_TOKEN}`);
const g = await c.guilds.fetch('1573976387700793434');
await g.roles.fetch().catch(()=>{});
const everyone = g.roles.everyone?.id || g.id;
const allow = ['ViewChannel','SendMessages','ReadMessageHistory','AttachFiles','EmbedLinks'];
const tries = {
  A_noOwnerOverwrite: [
    { id: everyone, type: OverwriteType.Role, deny: ['ViewChannel'] },
    { id: '1573984413534912593', type: OverwriteType.Member, allow: [...allow, 'AddReactions'] },
    { id: c.user.id, type: OverwriteType.Member, allow: [...allow, 'AddReactions', 'ManageMessages'] },
  ],
  B_noExtraPerms: [
    { id: everyone, type: OverwriteType.Role, deny: ['ViewChannel'] },
    { id: '1573984413534912593', type: OverwriteType.Member, allow },
    { id: c.user.id, type: OverwriteType.Member, allow },
  ],
};
for (const [name, ov] of Object.entries(tries)) {
  try {
    const ch = await g.channels.create({ name: `ai-t-${name.slice(0,3).toLowerCase()}`, type: ChannelType.GuildText, parent: '1573976392691884093', permissionOverwrites: ov });
    console.log(name, 'OK', ch.id);
    await ch.delete().catch(()=>{});
  } catch (e) { console.log(name, 'FAIL', e.message, JSON.stringify(e.rawError)); }
}
const me = await g.members.fetchMe().catch(()=>null);
console.log('has ManageChannels:', me?.permissions?.has('ManageChannels'), 'ManageRoles:', me?.permissions?.has('ManageRoles'), 'ManageMessages:', me?.permissions?.has('ManageMessages'));
await c.destroy();
