// Slash commands for the Aeza AI bot (names kept distinct from the camera bot).

import {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
} from 'discord.js';

export const AI_COMMANDS = [
  new SlashCommandBuilder()
    .setName('start')
    .setDescription('Open a private chat with Aeza AI'),
  new SlashCommandBuilder()
    .setName('perm')
    .setDescription('Give a user access to Aeza AI (owner only)')
    .addUserOption((o) => o.setName('user').setDescription('Who gets access').setRequired(true)),
  new SlashCommandBuilder()
    .setName('unperm')
    .setDescription('Remove a user access to Aeza AI (owner only)')
    .addUserOption((o) => o.setName('user').setDescription('Who loses access').setRequired(true)),
  new SlashCommandBuilder()
    .setName('reset')
    .setDescription('Forget the conversation in this chat'),
  new SlashCommandBuilder()
    .setName('endchat')
    .setDescription('Delete this chat channel now'),
  new SlashCommandBuilder()
    .setName('aiinfo')
    .setDescription('Permitted users and active chats (owner only)'),
  new SlashCommandBuilder()
    .setName('aihelp')
    .setDescription('What this bot does'),
].map((c) => c.toJSON());

export function buildHelpEmbed(color = 0x5865f2) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle('Aeza AI')
    .setDescription(
      '**You**\n' +
      '`/start` — opens a private channel and starts the chat\n' +
      '`/reset` — wipes the memory of this chat\n' +
      '`/endchat` — delete this chat now\n\n' +
      '**Owner**\n' +
      '`/perm @user` — let someone use the bot\n' +
      '`/unperm @user` — take it back\n' +
      '`/aiinfo` — who has access, what chats are open\n\n' +
      'Chats delete themselves after **24h** of silence.',
    );
}

export { MessageFlags, PermissionFlagsBits };
