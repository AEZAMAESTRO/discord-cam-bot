// The /sendinfo guide. Kept in its own module so the text is easy to edit.
// Written for users — no controller-side instructions.

import { EmbedBuilder } from 'discord.js';

const COLOR = 0x5865f2;

export function buildInfoEmbeds(cost = 25_000) {
  const costStr = cost.toLocaleString('en-US');

  const main = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('Aeza AI — Full Guide')
    .setDescription(
      '**Aeza AI** is a private AI assistant that lives in this server.\n' +
      'You open your own private channel and talk to it there — normal questions, screenshots,\n' +
      'code, anything you want.',
    )
    .addFields(
      {
        name: '① Opening your chat',
        value:
          'Type `/start` in this channel.\n' +
          'The bot creates a private channel named `ai-<yourname>` and greets you there.\n' +
          'Only **you** and the **bot** can see it. Everything you say stays in that channel.\n' +
          'Already have a chat? `/start` takes you back to it instead of making a new one.',
        inline: false,
      },
      {
        name: '② AezaTokens (the currency)',
        value:
          `• Every answer costs **${costStr} AezaTokens**\n` +
          '• Check your balance any time with `/atokens`\n' +
          `• Example: 1,000,000 tokens = **${Math.floor(1_000_000 / cost)} answers**\n` +
          '• At 0 the bot stops answering and tells you to open a ticket to buy more\n' +
          '• A failed answer is never charged\n' +
          '• Tokens do not expire on their own — they are saved permanently, updates never wipe them\n' +
          '• You can send tokens to another user with `/gift`\n' +
          '• Admins refill you with `/addt`',
        inline: false,
      },
      {
        name: 'Your commands',
        value:
          '`/start` — open your private chat (or jump back to it)\n' +
          '`/atokens` — show your balance and how many answers are left\n' +
          '`/gift @user amount` — send some of your AezaTokens to someone else\n' +
          '`/reset` — forget the conversation in your chat (start clean)\n' +
          '`/endchat` — delete your chat channel immediately',
        inline: false,
      },
    )
    .setFooter({ text: 'Part 1 of 2 — details below' });

  const details = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('Aeza AI — Details & Rules')
    .addFields(
      {
        name: 'What it can do',
        value:
          '• Answer anything — general knowledge, opinions, advice, maths, translation, debating\n' +
          '• Read images: send a screenshot or photo with your question and it answers about it\n' +
          '• Write code in any language\n' +
          '• **English is the main language, but it replies in whatever language you write in** —\n' +
          '  Arabic, English, or anything else\n' +
          '• Remember the last turns of your conversation so follow-ups like "how do I install it" make sense',
        inline: false,
      },
      {
        name: 'Code is delivered as files',
        value:
          'When an answer contains code, the bot sends it as a real file instead of a wall of text:\n' +
          '`snippet-1.py`, `snippet-1.lua`, `snippet-1.cpp`, `snippet-1.js` … the extension matches the\n' +
          'language (40+ supported). Long answers are split into several messages automatically.',
        inline: false,
      },
      {
        name: 'Limits and housekeeping',
        value:
          '• One answer per message — messages in the same chat are queued, never dropped\n' +
          '• Chats delete themselves after **24 hours of silence** (you get a warning ~1h before)\n' +
          '• `/endchat` deletes immediately\n' +
          '• Open **one** chat per person; `/start` returns you to the existing one\n' +
          '• Bot restarts clear conversation memory, but **tokens stay**',
        inline: false,
      },
      {
        name: 'Buying more tokens',
        value:
          'When you run out, the bot tells you to open a ticket.\n' +
          'Open a ticket, say how many AezaTokens you want, and you get topped up.\n' +
          'You keep your existing chat — no need to start over.',
        inline: false,
      },
      {
        name: 'Privacy',
        value:
          'Your chat channel is hidden from `@everyone` — it is your private space with the bot.\n' +
          'The bot stores the last few messages of your conversation in memory to keep context — `/reset`\n' +
          'wipes it instantly.',
        inline: false,
      },
      {
        name: 'Troubleshooting',
        value:
          '• "You need permission" → ask the server owner for access\n' +
          '• "Out of AezaTokens" → open a ticket to refill\n' +
          '• Bot slow to answer → it is thinking; long answers take longer\n' +
          '• No reply at all → send it again; if the model hiccups nothing is charged\n' +
          '• Greetings like "hi" get a short greeting, they do not use the last topic',
        inline: false,
      },
    )
    .setFooter({ text: 'Part 2 of 2 — Aeza AI' });

  return [main, details];
}
