// Slash commands for the Aeza AI bot (names kept distinct from the camera bot).

import {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags,
} from 'discord.js';

export const AI_COMMANDS = [
  new SlashCommandBuilder()
    .setName('start')
    .setDescription('Open a private chat with Aeza AI'),
  new SlashCommandBuilder()
    .setName('perm')
    .setDescription('Give a user access (controllers only)')
    .addUserOption((o) => o.setName('user').setDescription('Who gets access').setRequired(true)),
  
  new SlashCommandBuilder()
    .setName('unperm')
    .setDescription('Remove access and remaining tokens (controllers only)')
    .addUserOption((o) => o.setName('user').setDescription('Who loses access').setRequired(true)),
  new SlashCommandBuilder()
    .setName('addt')
    .setDescription('Add AezaTokens to a user (controllers only)')
    .addUserOption((o) => o.setName('user').setDescription('Who gets tokens').setRequired(true))
    .addStringOption((o) => o.setName('amount').setDescription('Amount, e.g. 100000 or AezaToken5000').setRequired(true)),
  new SlashCommandBuilder()
    .setName('removet')
    .setDescription('Remove AezaTokens from a user (controllers only)')
    .addUserOption((o) => o.setName('user').setDescription('Who loses tokens').setRequired(true))
    .addStringOption((o) => o.setName('amount').setDescription('Amount to remove').setRequired(true)),
  new SlashCommandBuilder()
    .setName('gift')
    .setDescription('Send some of your AezaTokens to another user')
    .addUserOption((o) => o.setName('user').setDescription('Who receives them').setRequired(true))
    .addStringOption((o) => o.setName('amount').setDescription('How many to send').setRequired(true)),
  new SlashCommandBuilder()
    .setName('atokens')
    .setDescription('Show your AezaToken balance'),
  new SlashCommandBuilder()
    .setName('reset')
    .setDescription('Forget the conversation in this chat'),
  new SlashCommandBuilder()
    .setName('endchat')
    .setDescription('Delete this chat channel now'),
  new SlashCommandBuilder()
    .setName('aiinfo')
    .setDescription('Who has access, balances and open chats (controllers only)'),
  new SlashCommandBuilder()
    .setName('msend')
    .setDescription('Make the bot say exactly what you type (AEZA only)')
    .addStringOption((o) => o.setName('message').setDescription('Text the bot should send').setMaxLength(2000).setRequired(true)),
  new SlashCommandBuilder()
    .setName('sendvideo')
    .setDescription('Post the 50s Aeza AI explainer video in this channel (controllers only)'),
  new SlashCommandBuilder()
    .setName('sendinfo')
    .setDescription('Post the full Aeza AI guide in this channel (controllers only)'),
  new SlashCommandBuilder()
    .setName('aihelp')
    .setDescription('What this bot does'),
].map((c) => c.toJSON());

export function buildHelpEmbed() {
  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('Aeza AI')
    .setDescription(
      '**You**\n' +
      '`/start` \u2014 opens a private channel and starts the chat\n' +
      '`/atokens` \u2014 how many AezaTokens you have left\n' +
      '`/reset` \u2014 wipes the memory of this chat\n' +
      '`/endchat` \u2014 delete this chat now\n\n' +
      '**Controllers**\n' +
      '`/perm @user amount` \u2014 access + tokens\n' +
      '`/unperm @user` \u2014 take it back\n' +
      '`/aiinfo` \u2014 access list and balances\n\n' +
      'Each answer costs **25,000 AezaTokens**. Code is delivered as a file.\n' +
      'Chats delete themselves after **24h** of silence.',
    );
}

export { MessageFlags };
