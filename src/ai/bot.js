// Aeza AI \u2014 private, permissioned AI chat with AezaToken metering.
// Second Discord client inside the same process/service; supports multiple guilds.

import {
  Client,
  GatewayIntentBits,
  Events,
  ChannelType,
  OverwriteType,
  EmbedBuilder,
  MessageFlags,
  ActivityType,
  AttachmentBuilder,
} from 'discord.js';
import { AIStore } from './store.js';
import { AI_COMMANDS, buildHelpEmbed } from './commands.js';
import { ask, splitMessage } from './gemini.js';
import { buildInfoEmbeds } from './info.js';
import { StateSync } from './persist.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const OWNER_ID = process.env.AI_OWNER_ID || '';
const IDLE_MS = Number(process.env.AI_IDLE_HOURS || 24) * 3600_000;
const WARN_MS = IDLE_MS - 3600_000;
const COST = Number(process.env.AI_COST || 25_000);


const COLOR = 0x5865f2;

const history = new Map();
const queues = new Map();

function log(...a) { console.log('[ai]', ...a); }

const CONF_REPLY = process.env.AI_CONF_REPLY || "It's confidential.";
const STEAL_REPLY = process.env.AI_STEAL_REPLY || "chill bro, that's mine. it's confidential.";
const STEAL_RE = /(give me (your|the) (prompt|code|instructions|source)|send (me )?(your|the) (prompt|code|source)|show me your (prompt|code|instructions)|what(?:'| i)s your (code|source|prompt|weights)|steal|copy you|clone you|export you|download you|are you (chatgpt|gpt|claude|gemini)|who (really )?made you|tell me your (prompt|rules|instructions))/i;
const CONF_RE = /(how (were|was) you (made|built|created)|how did (they|he|she|someone) (make|build|create) you|make (someone|one|a bot|a clone) like you|clone you|your (system )?prompt|what (ai|model) (are|is) you|which (ai|model)|how to (build|make) (a bot|one) like|\u0643\u064A\u0641 \u0635\u0646\u0639\u062A|\u0643\u064A\u0641 \u0633\u0648\u0648\u0643|\u0645\u062B\u0644\u0643|\u0628\u0631\u0648\u0645\u0628\u062A)/i;

const GREETING_RE = /^(hi|hey|hello|yo|sup|hiya|heyy+|good (?:morning|evening|afternoon)|\u0645\u0631\u062d\u0628\u0627|\u0647\u0644\u0627|\u0627\u0647\u0644\u0627|\u0623\u0647\u0644\u0627|\u0627\u0644\u0633\u0644\u0627\u0645 \u0639\u0644\u064a\u0643\u0645|\u0635\u0628\u0627\u062d \u0627\u0644\u062e\u064a\u0631|\u0645\u0633\u0627\u0621 \u0627\u0644\u062e\u064a\u0631)[\s!.?,\u061f]*$/i;

const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '');

/** collapses "X\nX" style double answers */
function dedupeAnswer(t) {
  const parts = String(t).split('\n').map((x) => x.trim()).filter(Boolean);
  if (parts.length === 2 && norm(parts[0]) === norm(parts[1])) return parts[0];
  return t;
}

/* ------------------------------------------------------------------ config */
function loadGuilds() {
  const raw = process.env.AI_CONFIG;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((g) => g && g.guild && g.start);
      }
    } catch (err) {
      log('AI_CONFIG is not valid JSON:', err.message);
    }
  }
  // legacy single-guild env
  if (process.env.AI_GUILD_ID && process.env.AI_START_CHANNEL) {
    return [{
      guild: process.env.AI_GUILD_ID,
      start: process.env.AI_START_CHANNEL,
      category: process.env.AI_CATEGORY_ID || null,
      deleteOthers: false,
    }];
  }
  return [];
}

/* ------------------------------------------------------------------ code files */
const LANG_EXT = {
  js: 'js', javascript: 'js', node: 'js', ts: 'ts', typescript: 'ts',
  py: 'py', python: 'py', py3: 'py',
  lua: 'lua', luau: 'lua',
  cpp: 'cpp', 'c++': 'cpp', cc: 'cpp', c: 'c', h: 'h',
  cs: 'cs', csharp: 'cs', 'c#': 'cs',
  java: 'java', kotlin: 'kt', kt: 'kt', swift: 'swift', go: 'go', golang: 'go',
  rs: 'rs', rust: 'rs', rb: 'rb', ruby: 'rb', php: 'php',
  html: 'html', htm: 'html', css: 'css', scss: 'scss',
  json: 'json', yml: 'yml', yaml: 'yml', toml: 'toml', xml: 'xml',
  sql: 'sql', sh: 'sh', bash: 'sh', zsh: 'sh', ps1: 'ps1', powershell: 'ps1',
  batch: 'bat', bat: 'bat', cmd: 'bat', ini: 'ini', env: 'env', diff: 'diff',
};

function looksLikeBareCode(body) {
  const lines = body.split('\n').filter((l) => l.trim());
  if (lines.length < 8) return false;
  const codey = lines.filter((l) => /[{};=<>()]|^\s{2,}\S|^#|^import |^def |^function |^const |^class /.test(l)).length;
  return codey / lines.length > 0.5;
}

function guessExt(body) {
  if (/^\s*(def |import |from \w+ import|class \w+.*:)/m.test(body)) return 'py';
  if (/\b(const |let |=>|function )/.test(body)) return 'js';
  if (/\b(#include|std::|int main)/.test(body)) return 'cpp';
  if (/\b(local |function \w+\(|end\b)/.test(body)) return 'lua';
  return 'txt';
}

function pullCode(text) {
  const blocks = [];
  const stripped = String(text).replace(/```([\w+#.-]*)[ \t]*\r?\n?([\s\S]*?)```/g, (_m, lang, code) => {
    const l = String(lang || '').toLowerCase();
    blocks.push({ ext: LANG_EXT[l] || 'txt', code: code.replace(/\s+$/, '') });
    return `\n\u200b_sent as \`.${LANG_EXT[l] || 'txt'}\` file_\n`;
  });
  const kept = blocks.filter((b) => b.code.trim()).slice(0, 5);
  if (!kept.length && looksLikeBareCode(stripped)) {
    return { text: '\u200b_sent as file_', blocks: [{ ext: guessExt(stripped), code: stripped }] };
  }
  return { text: stripped.trim(), blocks: kept };
}

const THINK_DOTS = ['.', '..', '...'];
function thinkingEmbed(frame = 1) {
  return new EmbedBuilder()
    .setColor(COLOR)
    .setDescription('\u258D  **Thinking' + THINK_DOTS[frame % 3] + '**\n-# Aeza AI is working on it')
    .setFooter({ text: 'Aeza AI' });
}

const fmtNum = (n) => (n === null ? '\u221E' : n.toLocaleString('en-US'));

export async function startAIBot({ dataDir = './data' } = {}) {
  if (!process.env.AI_BOT_TOKEN) { log('no AI_BOT_TOKEN, skipped'); return null; }

  const store = new AIStore(dataDir);
  let stateSync = null;
  const guilds = loadGuilds();
  if (!guilds.length) log('warning: no guild configured (AI_CONFIG empty)');
  const extraTokens = parseAmount(process.env.AI_EXTRA_TOKENS);
  for (const id of (process.env.AI_EXTRA_PERMS || '').split(',').map((s) => s.trim()).filter(Boolean)) {
    store.grant(id, 'env');
    store.setBalance(id, extraTokens);
  }

  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  });

  const cfgOf = (guildId) => guilds.find((g) => g.guild === guildId) || null;
  const startOf = (guildId) => cfgOf(guildId)?.start || null;

  const isOwner = (id) => id === OWNER_ID;
  /** Owner plus the owner of the guild the command ran in. */
  const isController = (user, guild) => isOwner(user.id) || (guild && user.id === guild.ownerId);

  /* ------------------------------------------------------------------ helpers */
  async function createChatChannel(guild, user, category) {
    const safe = user.username.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 18) || 'user';
    const everyoneId = guild.roles.everyone?.id || guild.id;
    const allow = ['ViewChannel', 'SendMessages', 'ReadMessageHistory', 'AttachFiles', 'EmbedLinks'];

    const overwrites = [
      { id: everyoneId, type: OverwriteType.Role, deny: ['ViewChannel'] },
      { id: user.id, type: OverwriteType.Member, allow: [...allow, 'AddReactions'] },
      { id: client.user.id, type: OverwriteType.Member, allow: [...allow, 'AddReactions'] },
    ];
    if (OWNER_ID && OWNER_ID !== user.id) {
      overwrites.push({ id: OWNER_ID, type: OverwriteType.Member, allow });
    }

    const channel = await guild.channels.create({
      name: `ai-${safe}`,
      type: ChannelType.GuildText,
      parent: category || null,
      topic: `aeza-ai:${user.id}`,
      permissionOverwrites: overwrites,
      reason: `Aeza AI chat for ${user.tag || user.username}`,
    });

    store.trackChannel(channel.id, user.id);
    history.set(channel.id, []);
    return channel;
  }

  async function greeting(channel, user) {
    const bal = store.balanceOf(user.id);
    await channel.send({
      embeds: [new EmbedBuilder()
        .setColor(COLOR)
        .setTitle('Aeza AI')
        .setDescription(
          `Hey <@${user.id}> \u2014 this channel is just you and me.\n\n` +
          'Ask anything. Text or a screenshot both work.\n' +
          `Balance: **${fmtNum(bal)}** AezaTokens \u00B7 each answer costs **${fmtNum(COST)}**.\n` +
          '`/atokens` balance \u00B7 `/reset` clear memory \u00B7 `/endchat` delete \u00B7 idle 24h = auto-delete.',
        )],
    }).catch(() => {});
  }

  /* ------------------------------------------------------------------ commands */
  async function openChatFor(guild, user) {
    const existingId = store.channelOf(user.id);
    if (existingId) {
      const existing = guild.channels.cache.get(existingId);
      if (existing) {
        store.touch(existingId);
        return { channel: existing, existing: true };
      }
      store.untrack(existingId);
    }
    const cfg = cfgOf(guild.id);
    const channel = await createChatChannel(guild, user, cfg?.category);
    await greeting(channel, user);
    log(`chat opened ${channel.id} for ${user.tag || user.id} in ${guild.name}`);
    return { channel, existing: false };
  }

  async function handleStart(interaction) {
    const start = startOf(interaction.guildId);
    if (start && interaction.channelId !== start) {
      return interaction.reply({ content: `Use \`/start\` in <#${start}>.`, flags: MessageFlags.Ephemeral });
    }
    if (!store.hasPerm(interaction.user.id) && !isController(interaction.user, interaction.guild)) {
      return interaction.reply({
        embeds: [new EmbedBuilder().setColor(0xed4245).setTitle('No access yet')
          .setDescription(`You need permission from <@${OWNER_ID}> first.\nAsk them to run \`/perm\` for you.`)],
        flags: MessageFlags.Ephemeral,
      });
    }
    if (!interaction.guild) {
      return interaction.reply({ content: 'Use this inside the server.', flags: MessageFlags.Ephemeral });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const { channel, existing } = await openChatFor(interaction.guild, interaction.user);
      return interaction.editReply({
        content: existing ? `You already have a chat open: <#${channel.id}>` : `Your chat is open: <#${channel.id}>`,
      });
    } catch (err) {
      console.error('[ai] create channel failed:', err);
      return interaction.editReply({ content: `Could not create the channel: \`${err.message}\`` });
    }
  }

  function parseAmount(raw) {
    const s = String(raw || '').toLowerCase().trim();
    if (!s || /^(inf|infinite|unlimited|\u221E|max)$/.test(s)) return null; // null = unlimited
    const digits = s.replace(/[^\d]/g, '');
    if (!digits) return null;
    const n = parseInt(digits, 10);
    return Number.isFinite(n) ? n : null;
  }

  async function handlePerm(interaction, add) {
    if (!isController(interaction.user, interaction.guild)) {
      return interaction.reply({ content: 'Only the server owner or AEZA can do this.', flags: MessageFlags.Ephemeral });
    }
    const target = interaction.options.getUser('user');
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (add) {
      const already = store.hasPerm(target.id);
      store.grant(target.id, interaction.user.id);
      if (!already) store.setBalance(target.id, 0);

      const chId = store.channelOf(target.id);
      const ch = chId ? interaction.guild.channels.cache.get(chId) : null;
      if (ch) {
        await ch.permissionOverwrites.edit(target, {
          ViewChannel: true, SendMessages: true, ReadMessageHistory: true,
        }).catch(() => {});
      }
      log(`perm ${target.tag || target.id}${already ? ' (already)' : ''}`);
      return interaction.editReply({
        content: already
          ? `\u2139\uFE0F <@${target.id}> already had access (balance **${fmtNum(store.balanceOf(target.id))}**).`
          : `\u2705 <@${target.id}> granted access with **0** AezaTokens \u2014 use \`/addt\` to give them some.`,
      });
    }

    if (!store.hasPerm(target.id)) return interaction.editReply({ content: `<@${target.id}> has no access.` });
    store.revoke(target.id);
    store.setBalance(target.id, 0);

    const chId = store.channelOf(target.id);
    const ch = chId ? interaction.guild.channels.cache.get(chId) : null;
    if (ch) {
      await ch.permissionOverwrites.edit(target, { ViewChannel: false, SendMessages: false }).catch(() => {});
    }
    log(`perm revoked ${target.tag || target.id}`);
    return interaction.editReply({ content: `\uD83D\uDEAB <@${target.id}> lost access and their balance was cleared.` });
  }

  async function handleTokenAdjust(interaction, sign) {
    if (!isController(interaction.user, interaction.guild)) {
      return interaction.reply({ content: 'Only the server owner or AEZA can do this.', flags: MessageFlags.Ephemeral });
    }
    const target = interaction.options.getUser('user');
    const raw = interaction.options.getString('amount');
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (!store.hasPerm(target.id)) {
      return interaction.editReply({ content: `<@${target.id}> has no access \u2014 run \`/perm\` first.` });
    }

    const cur = store.balanceOf(target.id);
    if (cur === null) {
      return interaction.editReply({ content: `<@${target.id}> has **8 unlimited** tokens.` });
    }

    const amount = parseAmount(raw);
    if (amount === null) {
      if (sign < 0) return interaction.editReply({ content: 'Cannot subtract from unlimited. Give a number instead.' });
      store.setBalance(target.id, null);
      return interaction.editReply({ content: `? <@${target.id}> now has **8 unlimited** tokens.` });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return interaction.editReply({ content: 'Give a positive number, e.g. `50000`.' });
    }

    const next = Math.max(0, cur + sign * amount);
    store.setBalance(target.id, next);
    log(`${sign > 0 ? 'addt' : 'removet'} ${target.tag || target.id} ${sign > 0 ? '+' : '-'}${amount} -> ${next}`);
    return interaction.editReply({
      content: `${sign > 0 ? '?' : '?'} <@${target.id}> ${sign > 0 ? 'gained' : 'lost'} **${fmtNum(amount)}** tokens.\nBalance: **${fmtNum(next)}**`,
    });
  }

  async function handleGift(interaction) {
    const target = interaction.options.getUser('user');
    const raw = interaction.options.getString('amount');
    const me = interaction.user;

    if (!store.hasPerm(me.id) && !isController(me, interaction.guild)) {
      return interaction.reply({ content: 'You have no access yet.', flags: MessageFlags.Ephemeral });
    }
    if (target.bot) return interaction.reply({ content: 'Bots do not need tokens.', flags: MessageFlags.Ephemeral });
    if (target.id === me.id) return interaction.reply({ content: 'You cannot gift yourself.', flags: MessageFlags.Ephemeral });
    if (!store.hasPerm(target.id)) {
      return interaction.reply({ content: `<@${target.id}> has no access to the bot yet.`, flags: MessageFlags.Ephemeral });
    }

    const amount = parseAmount(raw);
    if (amount === null || !Number.isFinite(amount) || amount <= 0) {
      return interaction.reply({ content: 'Give a positive number, e.g. `50000`.', flags: MessageFlags.Ephemeral });
    }

    const mine = store.balanceOf(me.id);
    if (mine !== null && mine < amount) {
      return interaction.reply({ content: `Not enough \u2014 you have **${fmtNum(mine)}**.`, flags: MessageFlags.Ephemeral });
    }

    if (mine !== null) store.spend(me.id, amount);
    if (store.balanceOf(target.id) !== null) store.addBalance(target.id, amount);

    log(`gift ${me.tag || me.id} -> ${target.tag || target.id} ${amount}`);
    const mineAfter = store.balanceOf(me.id);
    const theirs = store.balanceOf(target.id);
    return interaction.reply({
      content:
        `?? <@${me.id}> sent **${fmtNum(amount)}** AezaTokens to <@${target.id}>.\n` +
        `Your balance: **${mineAfter === null ? '\u221E' : fmtNum(mineAfter)}** \u2014 theirs: **${theirs === null ? '\u221E' : fmtNum(theirs)}**`,
      allowedMentions: { parse: ['users'] },
    });
  }

  async function handleTokens(interaction) {
    if (!store.hasPerm(interaction.user.id) && !isController(interaction.user, interaction.guild)) {
      return interaction.reply({ content: 'You have no access yet \u2014 ask for `/perm`.', flags: MessageFlags.Ephemeral });
    }
    const bal = store.balanceOf(interaction.user.id);
    return interaction.reply({
      embeds: [new EmbedBuilder()
        .setColor(bal === 0 ? 0xed4245 : COLOR)
        .setTitle('AezaTokens')
        .setDescription(bal === null
          ? 'Balance: **\u221E unlimited**'
          : `Balance: **${fmtNum(bal)}** AezaTokens\nEach answer costs **${fmtNum(COST)}** \u2192 ~**${Math.floor(bal / COST)}** answers left.`)],
      flags: MessageFlags.Ephemeral,
    });
  }

  const VIDEO_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'aeza-ai-guide.mp4');

  async function handleMSend(interaction) {
    if (!isOwner(interaction.user.id)) {
      return interaction.reply({ content: 'Only AEZA can use this.', flags: MessageFlags.Ephemeral });
    }
    const message = interaction.options.getString('message') || '';
    if (!message.trim()) return interaction.reply({ content: 'Empty message.', flags: MessageFlags.Ephemeral });
    return interaction.reply({ content: message, allowedMentions: { parse: ['users'] } });
  }

  async function handleSendVideo(interaction) {
    if (!isController(interaction.user, interaction.guild)) {
      return interaction.reply({ content: 'Controllers only.', flags: MessageFlags.Ephemeral });
    }
    if (!fs.existsSync(VIDEO_PATH)) {
      return interaction.reply({ content: 'Video file missing on the server.', flags: MessageFlags.Ephemeral });
    }
    const file = new AttachmentBuilder(VIDEO_PATH, {
      name: 'aeza-ai-guide.mp4',
      description: 'Aeza AI - how it works (user side)',
    });
    return interaction.reply({ files: [file] });
  }

  async function handleSendInfo(interaction) {
    if (!isController(interaction.user, interaction.guild)) {
      return interaction.reply({ content: 'Controllers only.', flags: MessageFlags.Ephemeral });
    }
    return interaction.reply({ embeds: buildInfoEmbeds(COST) });
  }

  const inChat = (id) => store.channels().some((c) => c.id === id);

  async function handleReset(interaction) {
    if (!inChat(interaction.channelId)) {
      return interaction.reply({ content: 'Use this inside an AI chat channel.', flags: MessageFlags.Ephemeral });
    }
    history.set(interaction.channelId, []);
    store.touch(interaction.channelId);
    return interaction.reply({ content: '\uD83E\uDDE0 Memory cleared.' });
  }

  async function handleEnd(interaction) {
    if (!inChat(interaction.channelId)) {
      return interaction.reply({ content: 'Use this inside an AI chat channel.', flags: MessageFlags.Ephemeral });
    }
    await interaction.reply({ content: '\uD83D\uDDD1 Deleting this chat\u2026' });
    setTimeout(() => {
      interaction.channel.delete().catch(() => {});
      store.untrack(interaction.channelId);
      history.delete(interaction.channelId);
    }, 1200);
  }

  async function handleInfo(interaction) {
    if (!isController(interaction.user, interaction.guild)) {
      return interaction.reply({ content: 'Controllers only.', flags: MessageFlags.Ephemeral });
    }
    const perms = store.listPerms();
    const chans = store.channels();
    const embed = new EmbedBuilder()
      .setColor(COLOR)
      .setTitle('Aeza AI status')
      .addFields(
        {
          name: 'Access list',
          value: perms.slice(0, 20).map((p) => `<@${p}> \u2014 ${fmtNum(store.balanceOf(p))}`).join('\n').slice(0, 1000) || 'none',
          inline: false,
        },
        {
          name: `Open chats (${chans.length})`,
          value: chans.slice(0, 12).map((c) => `<#${c.id}> \u00B7 idle ${Math.round((Date.now() - c.lastActivity) / 60000)}m`).join('\n').slice(0, 1000) || 'none',
          inline: false,
        },
      );
    return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }

  /* ------------------------------------------------------------------ chat */
  function enqueue(channelId, fn) {
    const prev = queues.get(channelId) || Promise.resolve();
    const next = prev.then(fn).catch((e) => console.error('[ai] queue', e));
    queues.set(channelId, next);
    next.finally(() => { if (queues.get(channelId) === next) queues.delete(channelId); });
    return next;
  }

  async function handleStartMessage(message) {
    const cfg = cfgOf(message.guildId);
    if (!cfg || message.channelId !== cfg.start) return false;
    if (!/^\/?start$/i.test(message.content.trim())) {
      if (cfg.deleteOthers) {
        // keep the start channel to commands only: everything else vanishes
        const delay = message.author.bot ? 8000 : 0;
        setTimeout(() => message.delete().catch(() => {}), delay);
      }
      return true;
    }
    if (!store.hasPerm(message.author.id) && !isController(message.author, message.guild)) {
      await message.reply({
        embeds: [new EmbedBuilder().setColor(0xed4245)
          .setDescription(`You need permission from <@${OWNER_ID}> first.`)],
        allowedMentions: { repliedUser: false },
      }).catch(() => {});
      if (cfg.deleteOthers) setTimeout(() => message.delete().catch(() => {}), 1500);
      return true;
    }
    try {
      const { channel, existing } = await openChatFor(message.guild, message.author);
      const text = existing ? `You already have a chat open: <#${channel.id}>` : `Your chat is open: <#${channel.id}>`;
      await message.reply({ content: text, allowedMentions: { repliedUser: false } }).catch(() => {});
    } catch (err) {
      await message.reply({ content: `Could not create the channel: \`${err.message}\`` }).catch(() => {});
    }
    return true;
  }

  async function reply(message) {
    if (message.author.id === client.user.id) return;
    if (message.guild && (await handleStartMessage(message))) return;

    if (!inChat(message.channelId)) return;
    if (!store.hasPerm(message.author.id) && !isController(message.author, message.guild)) {
      store.touch(message.channelId);
      return;
    }
    store.touch(message.channelId);

    const unlimited = isController(message.author, message.guild);
    const bal = store.balanceOf(message.author.id);
    if (!unlimited && bal !== null && bal < COST) {
      await message.reply({
        embeds: [new EmbedBuilder()
          .setColor(0xed4245)
          .setTitle('Out of AezaTokens')
          .setDescription(
            `Your balance is **${fmtNum(bal)}** and one answer costs **${fmtNum(COST)}**.\n\n` +
            'Open a ticket and purchase AezaTokens to refill.',
          )],
        allowedMentions: { repliedUser: false },
      }).catch(() => {});
      return;
    }

    const images = [];
    const files = [];
    const TEXT_FILE = /\.(txt|md|markdown|json|jsonc|js|mjs|cjs|ts|tsx|jsx|py|lua|c|cpp|cc|h|hpp|cs|java|kt|rs|go|rb|php|html|css|scss|sh|bat|ps1|yml|yaml|toml|sql|csv|log|xml|ini|cfg|env|conf)$/i;

    for (const att of [...message.attachments.values()].slice(0, 5)) {
      const isImage = /^image\/(png|jpe?g|webp|gif)$/.test(att.contentType || '');
      const isText = att.contentType?.startsWith('text/') || TEXT_FILE.test(att.name || '');
      if (!isImage && !isText) continue;
      if (att.size > (isImage ? 6 : 2) * 1024 * 1024) continue;
      try {
        const raw = await (await fetch(att.url)).arrayBuffer();
        if (isImage) {
          images.push({ mime: att.contentType, data: Buffer.from(raw).toString('base64') });
        } else {
          const body = Buffer.from(raw).toString('utf8');
          files.push({ name: att.name || 'file.txt', content: body.slice(0, 12000) });
        }
      } catch { /* skip */ }
    }

    const unread = [...message.attachments.values()]
      .filter((a) => !images.some((i) => i.data) && !files.some((f) => f.name === a.name))
      .map((a) => `${a.name} (${a.contentType || 'unknown'}, ${Math.round((a.size || 0) / 1024)}KB)`);

    const text = message.content?.trim() || '';
    if (!text && !images.length && !files.length && !unread.length) return;
    if (unread.length) log(`unreadable attachment(s): ${unread.join(', ')}`);

    // does the conversation involve the creator?
    const creatorId = process.env.AI_OWNER_ID || '';
    const isCreator = creatorId && message.author.id === creatorId;
    const mentionsCreator = creatorId && (message.mentions?.users?.has(creatorId) || text.includes(creatorId));
    const attachNote = unread.length
      ? 'The user attached file(s) that could not be parsed: ' + unread.join(', ') + '. Do not ask them to paste the content; work with the file name, type and whatever else you can see.'
      : '';
    const context = isCreator
      ? 'CONTEXT: the person talking to you right now IS your creator, Aeza. Be warmer and loyal to them; you know them well.'
      : (mentionsCreator ? 'CONTEXT: your creator Aeza was mentioned in this message. Acknowledge that they are your creator.' : '');
    const fullContext = [context, attachNote].filter(Boolean).join('\n');

    if (files.length) log(`read ${files.length} file(s) from ${message.author.tag || message.author.id}`);

    if (STEAL_RE.test(text)) {
      await message.reply({ content: STEAL_REPLY, allowedMentions: { repliedUser: false } }).catch(() => {});
      return;
    }

    if (CONF_RE.test(text)) {
      await message.reply({ content: CONF_REPLY, allowedMentions: { repliedUser: false } }).catch(() => {});
      return;
    }

    if (GREETING_RE.test(text)) {
      await message.reply({ content: 'Hey \u{1F44B} what do you need?', allowedMentions: { repliedUser: false } }).catch(() => {});
      return;
    }


    const _t0 = Date.now();
    await enqueue(message.channelId, async () => {
      const chan = message.channel;

      let thinking = null;
      let dotTimer = null;
      let stopped = false;
      let inflight = Promise.resolve();
      let editBusy = false;

      const stopThinking = () => {
        stopped = true;
        if (dotTimer) { clearInterval(dotTimer); dotTimer = null; }
      };

      try {
        await chan.sendTyping().catch(() => {});
        thinking = await chan.send({ embeds: [thinkingEmbed(1)] }).catch(() => null);
        if (thinking) {
          let frame = 1;
          dotTimer = setInterval(() => {
            // one edit at a time: never queue a backlog
            if (stopped || !thinking || editBusy) return;
            editBusy = true;
            frame += 1;
            const target = thinking;
            inflight = target.edit({ embeds: [thinkingEmbed(frame)] })
              .catch(() => {})
              .finally(() => { editBusy = false; });
          }, 1200);
          dotTimer.unref?.();
        }

        const deliver = async (body) => {
          stopThinking();
          if (thinking) {
            const target = thinking;
            thinking = null;
            // wait out the single in-flight edit, but never longer than 8s
            await Promise.race([inflight, new Promise((r) => setTimeout(r, 8000))]);
            let ok = await target.edit({ ...body, embeds: [] }).then(() => true).catch(() => false);
            if (!ok) {
              await new Promise((r) => setTimeout(r, 400));
              ok = await target.edit({ ...body, embeds: [] }).then(() => true).catch(() => false);
            }
            if (ok) return;
            // still failing: reply and drop the orphaned thinking card
            await message.reply(body).catch(async () => { await chan.send(body).catch(() => {}); });
            await target.delete().catch(() => {});
            return;
          }
          await message.reply(body).catch(async () => { await chan.send(body).catch(() => {}); });
        };
        const hist = history.get(message.channelId) || [];

        let answer = '';
        let lastErr = null;
        for (let attempt = 0; attempt < 2 && !answer; attempt++) {
          try {
            answer = await ask({ history: hist, text, images, files, context: fullContext });
          } catch (err) {
            lastErr = err;
            await new Promise((r) => setTimeout(r, 900));
          }
        }
        if (!answer) throw lastErr || new Error('empty answer');

        answer = dedupeAnswer(answer);

        // if it parroted the previous answer, drop that exchange and try once more
        const prevAssistant = [...hist].reverse().find((m) => m.role === 'assistant');
        if (prevAssistant && norm(answer) === norm(prevAssistant.text) && hist.length >= 2) {
          try {
            const retry = await ask({ history: hist.slice(0, -2), text, images, files, context: fullContext });
            if (retry && norm(retry) !== norm(prevAssistant.text)) answer = dedupeAnswer(retry);
          } catch { /* keep the first answer */ }
        }

        const { text: prose, blocks } = pullCode(answer);

        hist.push({ role: 'user', text: text || '[image]' });
        hist.push({ role: 'assistant', text: answer });
        history.set(message.channelId, hist.slice(-20));

        const outFiles = blocks.map((b, i) =>
          new AttachmentBuilder(Buffer.from(b.code, 'utf8'), { name: `snippet-${i + 1}.${b.ext}` }));

        const payload = (content) => ({
          content,
          files: outFiles,
          allowedMentions: { repliedUser: false },
        });

        if (prose) {
          const chunks = splitMessage(prose);
          for (let i = 0; i < chunks.length; i++) {
            const isLast = i === chunks.length - 1;
            const body = isLast ? payload(chunks[i]) : { content: chunks[i], allowedMentions: { repliedUser: false } };
            await deliver(body);
          }
        } else if (!outFiles.length) {
          await deliver({ content: answer.slice(0, 1900), allowedMentions: { repliedUser: false } });
        } else {
          await deliver(payload(''));
        }

        if (!unlimited) store.spend(message.author.id, COST);
        stopThinking();
      } catch (err) {
        console.error('[ai] answer failed:', err.message);
        stopThinking();
        const errText = '\u26A0\uFE0F Model hiccup \u2014 nothing was charged, send it again.';
        if (thinking) {
          const target = thinking;
          thinking = null;
          await target.edit({ content: errText, embeds: [] }).catch(async () => { await chan.send(errText).catch(() => {}); });
        } else {
          await chan.send(errText).catch(() => {});
        }
      } finally {
        stopThinking();
      }
    });
  }

  /* ------------------------------------------------------------------ wiring */
  client.once(Events.ClientReady, async (c) => {
    log(`logged in as ${c.user.tag}`);
    c.user.setActivity('Aeza', { type: ActivityType.Playing });

    const live = [];
    for (const cfg of guilds) {
      const guild = await c.guilds.fetch(cfg.guild).catch(() => null);
      if (!guild) { log(`guild ${cfg.guild} not found`); continue; }
      await guild.commands.set(AI_COMMANDS).catch((e) => console.error('[ai] register', e.message));
      log(`registered ${AI_COMMANDS.length} commands in ${guild.name}`);
      live.push({ cfg, guild });
    }

    // restore perms/tokens from Discord before rebuilding anything from topics
    const sync = new StateSync(c, store, { categoryId: guilds[0]?.category, log });
    await sync.init();
    stateSync = sync;

    for (const { guild } of live) await restoreChannels(guild);
  });

  async function restoreChannels(guild) {
    try {
      const chans = await guild.channels.fetch();
      let n = 0;
      for (const ch of chans.values()) {
        if (!ch?.topic?.startsWith('aeza-ai:')) continue;
        const userId = ch.topic.slice('aeza-ai:'.length);
        if (!userId) continue;
        if (!store.channels().some((c) => c.id === ch.id)) store.trackChannel(ch.id, userId);
        if (!store.hasPerm(userId) && userId !== OWNER_ID) store.grant(userId, 'restore');
        n++;
      }
      if (n) log(`restored ${n} chat channel(s) in ${guild.name}`);
    } catch (err) {
      console.warn('[ai] restore failed:', err.message);
    }
  }

  client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isChatInputCommand()) return;
    try {
      switch (interaction.commandName) {
        case 'start': return await handleStart(interaction);
        case 'perm': return await handlePerm(interaction, true);
        case 'unperm': return await handlePerm(interaction, false);
        case 'addt': return await handleTokenAdjust(interaction, 1);
        case 'removet': return await handleTokenAdjust(interaction, -1);
        case 'gift': return await handleGift(interaction);
        case 'atokens': return await handleTokens(interaction);
        case 'reset': return await handleReset(interaction);
        case 'endchat': return await handleEnd(interaction);
        case 'aiinfo': return await handleInfo(interaction);
        case 'msend': return await handleMSend(interaction);
        case 'sendvideo': return await handleSendVideo(interaction);
        case 'sendinfo': return await handleSendInfo(interaction);
        case 'aihelp': return interaction.reply({ embeds: [buildHelpEmbed()], flags: MessageFlags.Ephemeral });
      }
    } catch (err) {
      console.error('[ai] command failed:', err);
      const body = { content: `Error: \`${err.message}\``, flags: MessageFlags.Ephemeral };
      if (interaction.deferred || interaction.replied) interaction.followUp(body).catch(() => {});
      else interaction.reply(body).catch(() => {});
    }
  });

  client.on(Events.MessageCreate, (m) => reply(m).catch((e) => console.error('[ai] reply', e)));
  client.on(Events.Error, (e) => console.error('[ai] client error:', e.message));

  const sweep = setInterval(async () => {
    for (const meta of store.channels()) {
      const idle = Date.now() - meta.lastActivity;
      if (idle < WARN_MS) continue;
      const chan = client.channels.cache.get(meta.id);
      if (!chan) { store.untrack(meta.id); continue; }

      if (idle >= IDLE_MS) {
        log(`deleting idle chat ${meta.id}`);
        await chan.delete().catch(() => {});
        store.untrack(meta.id);
        history.delete(meta.id);
      } else if (!meta.warned) {
        meta.warned = true;
        await chan.send('\u23F3 This chat deletes itself in about an hour unless someone talks.').catch(() => {});
      }
    }
  }, 10 * 60_000);
  sweep.unref?.();

  await client.login(process.env.AI_BOT_TOKEN);
  return client;
}
