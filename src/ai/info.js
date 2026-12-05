// The /sendinfo guide. Kept in its own module so the text is easy to edit.

import { EmbedBuilder } from 'discord.js';

const COLOR = 0x5865f2;

export function buildInfoEmbeds(cost = 25_000) {
  const costStr = cost.toLocaleString('en-US');

  const main = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('Aeza AI — Full Guide')
    .setDescription(
      '**Aeza AI** is a private AI assistant that lives in this server.\n' +
      'A controller gives you access plus **AezaTokens**, you open your own private channel, and you talk\n' +
      'to it there — normal questions, screenshots, code, languages, anything you want.',
    )
    .addFields(
      {
        name: '① Getting access',
        value:
          'A controller runs `/perm @you <amount>` and your balance is set at that moment.\n' +
          'No permission yet? `/start` replies privately telling you to ask a controller.\n' +
          'Access is per-person — it is not a server-wide role.',
        inline: false,
      },
      {
        name: '② Opening your chat',
        value:
          'Type `/start` in this channel.\n' +
          'The bot creates a private channel named `ai-<yourname>` and greets you there.\n' +
          'Only **you**, the **bot**, and the **server owner** can see it. Everything you say stays in that channel.',
        inline: false,
      },
      {
        name: '③ AezaTokens (the currency)',
        value:
          `• Every answer costs **${costStr} AezaTokens**\n` +
          '• Check your balance any time with `/atokens`\n' +
          `• Example: 1,000,000 tokens = **${Math.floor(1_000_000 / cost)} answers**\n` +
          '• At 0 the bot stops answering and tells you to open a ticket to buy more\n' +
          '• A failed answer is never charged\n' +
          '• Tokens do not expire on their own — only `/unperm` clears them',
        inline: false,
      },
      {
        name: 'Your commands',
        value:
          '`/start` — open your private chat (or jump back to it)\n' +
          '`/atokens` — show your balance and how many answers are left\n' +
          '`/reset` — forget the conversation in your chat (start clean)\n' +
          '`/endchat` — delete your chat channel immediately',
        inline: false,
      },
      {
        name: 'Controller commands',
        value:
          '`/perm @user <amount>` — give access + tokens (`100000`, `AezaToken5000`, or `infinite`)\n' +
          '`/unperm @user` — remove access, clear balance, lock the channel\n' +
          '`/aiinfo` — list everyone with access, their balances, and open chats\n' +
          '`/sendinfo` — post this guide',
        inline: false,
      },
    )
    .setFooter({ text: 'Part 1 of 2 — how it works, details below' });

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
          '• Speak Arabic and English (it mirrors whatever language you use)\n' +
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
          `• One answer per message — messages in the same chat are queued, never dropped\n` +
          '• Chats delete themselves after **24 hours of silence** (you get a warning ~1h before)\n' +
          '• `/endchat` deletes immediately\n' +
          '• Open **one** chat per person; `/start` returns you to the existing one\n' +
          '• Bot restarts clear conversation memory, but **tokens and permissions survive**',
        inline: false,
      },
      {
        name: 'Buying more tokens',
        value:
          'When you run out, the bot tells you to open a ticket.\n' +
          'Open a ticket, say how many AezaTokens you want, and a controller will top you up with\n' +
          '`/perm @you <amount>`. You keep your existing chat — no need to start over.',
        inline: false,
      },
      {
        name: 'Privacy',
        value:
          'Your chat channel is hidden from `@everyone`; only you, the bot and the server owner can read it.\n' +
          'The bot stores the last few messages of your conversation in memory to keep context — `/reset`\n' +
          'wipes it instantly.',
        inline: false,
      },
      {
        name: 'Troubleshooting',
        value:
          '• "You need permission" → ask a controller to `/perm` you\n' +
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
