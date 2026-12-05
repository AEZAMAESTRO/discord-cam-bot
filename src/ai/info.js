// The /sendinfo guide. Kept in its own module so the text is easy to edit.
// Written for users \u2014 no controller-side instructions.

import { EmbedBuilder } from 'discord.js';

const COLOR = 0x5865f2;

export function buildInfoEmbeds(cost = 25_000) {
  const costStr = cost.toLocaleString('en-US');

  const main = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('Aeza AI \u2014 Full Guide')
    .setDescription(
      '**Aeza AI** is a private AI assistant that lives in this server.\n' +
      'You open your own private channel and talk to it there \u2014 normal questions, screenshots,\n' +
      'code, anything you want.',
    )
    .addFields(
      {
        name: '\u2460 Opening your chat',
        value:
          'Type `/start` in this channel.\n' +
          'The bot creates a private channel named `ai-<yourname>` and greets you there.\n' +
          'Only **you** and the **bot** can see it. Everything you say stays in that channel.\n' +
          'Already have a chat? `/start` takes you back to it instead of making a new one.',
        inline: false,
      },
      {
        name: '\u2461 AezaTokens (the currency)',
        value:
          `\u2022 Every answer costs **${costStr} AezaTokens**\n` +
          '\u2022 Check your balance any time with `/atokens`\n' +
          `\u2022 Example: 1,000,000 tokens = **${Math.floor(1_000_000 / cost)} answers**\n` +
          '\u2022 At 0 the bot stops answering and tells you to open a ticket to buy more\n' +
          '\u2022 A failed answer is never charged\n' +
          '\u2022 Tokens do not expire on their own \u2014 they are saved permanently, updates never wipe them\n' +
          '\u2022 You can send tokens to another user with `/gift`\n' +
          '\u2022 Admins refill you with `/addt`',
        inline: false,
      },
      {
        name: 'Your commands',
        value:
          '`/start` \u2014 open your private chat (or jump back to it)\n' +
          '`/atokens` \u2014 show your balance and how many answers are left\n' +
          '`/gift @user amount` \u2014 send some of your AezaTokens to someone else\n' +
          '`/reset` \u2014 forget the conversation in your chat (start clean)\n' +
          '`/endchat` \u2014 delete your chat channel immediately',
        inline: false,
      },
    )
    .setFooter({ text: 'Part 1 of 2 \u2014 details below' });

  const details = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('Aeza AI \u2014 Details & Rules')
    .addFields(
      {
        name: 'What it can do',
        value:
          '\u2022 Answer anything \u2014 general knowledge, opinions, advice, maths, translation, debating\n' +
          '\u2022 Read images: send a screenshot or photo with your question and it answers about it\n' +
          '\u2022 Write code in any language\n' +
          '\u2022 **English is the main language, but it replies in whatever language you write in** \u2014\n' +
          '  Arabic, English, or anything else\n' +
          '\u2022 Remember the last turns of your conversation so follow-ups like "how do I install it" make sense',
        inline: false,
      },
      {
        name: 'Code is delivered as files',
        value:
          'When an answer contains code, the bot sends it as a real file instead of a wall of text:\n' +
          '`snippet-1.py`, `snippet-1.lua`, `snippet-1.cpp`, `snippet-1.js` \u2026 the extension matches the\n' +
          'language (40+ supported). Long answers are split into several messages automatically.',
        inline: false,
      },
      {
        name: 'Limits and housekeeping',
        value:
          '\u2022 One answer per message \u2014 messages in the same chat are queued, never dropped\n' +
          '\u2022 Chats delete themselves after **24 hours of silence** (you get a warning ~1h before)\n' +
          '\u2022 `/endchat` deletes immediately\n' +
          '\u2022 Open **one** chat per person; `/start` returns you to the existing one\n' +
          '\u2022 Bot restarts clear conversation memory, but **tokens stay**',
        inline: false,
      },
      {
        name: 'Buying more tokens',
        value:
          'When you run out, the bot tells you to open a ticket.\n' +
          'Open a ticket, say how many AezaTokens you want, and you get topped up.\n' +
          'You keep your existing chat \u2014 no need to start over.',
        inline: false,
      },
      {
        name: 'Privacy',
        value:
          'Your chat channel is hidden from `@everyone` \u2014 it is your private space with the bot.\n' +
          'The bot stores the last few messages of your conversation in memory to keep context \u2014 `/reset`\n' +
          'wipes it instantly.',
        inline: false,
      },
      {
        name: 'Troubleshooting',
        value:
          '\u2022 "You need permission" \u2192 ask the server owner for access\n' +
          '\u2022 "Out of AezaTokens" \u2192 open a ticket to refill\n' +
          '\u2022 Bot slow to answer \u2192 it is thinking; long answers take longer\n' +
          '\u2022 No reply at all \u2192 send it again; if the model hiccups nothing is charged\n' +
          '\u2022 Greetings like "hi" get a short greeting, they do not use the last topic',
        inline: false,
      },
    )
    .setFooter({ text: 'Part 2 of 2 \u2014 Aeza AI' });

  return [main, details];
}
