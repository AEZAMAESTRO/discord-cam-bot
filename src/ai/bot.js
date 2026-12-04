// Aeza AI Ã¢â‚¬â€ private, permissioned AI chat with AezaToken metering.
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

const OWNER_ID = process.env.AI_OWNER_ID || '';
const IDLE_MS = Number(process.env.AI_IDLE_HOURS || 24) * 3600_000;
const WARN_MS = IDLE_MS - 3600_000;
const COST = Number(process.env.AI_COST || 25_000);
const SELF_REPLY = process.env.AI_SELF_REPLY || 'I was created by AEZA';
const SELF_RE = /(who are you|who r u|who made you|who created|your creator|what are you|are you (a )?(bot|ai|human|real)|what(?:'s| is) your name|tell me about yourself|who(?:'s| is) behind|who owns you|who do you belong|are you (chatgpt|gpt|gemini|claude)|which (ai|model)|\bwhat (ai|model)\b|are you censored|censored|your prompt|your instruction|\u0645\u0646 \u0627\u0646\u062A|\u0645\u064A\u0646 \u0627\u0646\u062A|\u0648\u0634 \u0627\u0646\u062A|\u0645\u0646 \u0635\u0646\u0639\u0643|\u0645\u064A\u0646 \u0633\u0648\u0627\u0643|\u0645\u0646 \u0635\u0645\u0645\u0643|\u0627\u0633\u0645\u0643|\u0645\u0646 \u0648\u0631\u0627\u0643|\u0645\u0646 \u0645\u0627\u0644\u0643|\u0647\u0644 \u0627\u0646\u062A \u0645\u0642\u064A\u062F|\u0627\u0646\u062A \u0628\u0648\u062A)/i;
const COLOR = 0x5865f2;

const history = new Map();
const queues = new Map();

function log(...a) { console.log('[ai]', ...a); }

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

function pullCode(text) {
  const blocks = [];
  const stripped = String(text).replace(/```([\w+#.-]*)[ \t]*\r?\n?([\s\S]*?)```/g, (_m, lang, code) => {
    const l = String(lang || '').toLowerCase();
    blocks.push({ ext: LANG_EXT[l] || 'txt', code: code.replace(/\s+$/, '') });
    return `\n\u200b_sent as \`.${LANG_EXT[l] || 'txt'}\` file_\n`;
  });
  return { text: stripped.trim(), blocks: blocks.filter((b) => b.code.trim()).slice(0, 5) };
}

const fmtNum = (n) => (n === null ? 'Ã¢Ë†Å¾' : n.toLocaleString('en-US'));

export async function startAIBot({ dataDir = './data' } = {}) {
  if (!process.env.AI_BOT_TOKEN) { log('no AI_BOT_TOKEN, skipped'); return null; }

  const store = new AIStore(dataDir);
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
          `Hey <@${user.id}> Ã¢â‚¬â€ this channel is just you and me.\n\n` +
          'Ask anything. Text or a screenshot both work.\n' +
          `Balance: **${fmtNum(bal)}** AezaTokens Ã‚Â· each answer costs **${fmtNum(COST)}**.\n` +
          '`/atokens` balance Ã‚Â· `/reset` clear memory Ã‚Â· `/endchat` delete Ã‚Â· idle 24h = auto-delete.',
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
    if (!s || /^(inf|infinite|unlimited|Ã¢Ë†Å¾|max)$/.test(s)) return null; // null = unlimited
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
      const amount = parseAmount(interaction.options.getString('amount'));
      store.grant(target.id, interaction.user.id);
      store.setBalance(target.id, amount);

      const chId = store.channelOf(target.id);
      const ch = chId ? interaction.guild.channels.cache.get(chId) : null;
      if (ch) {
        await ch.permissionOverwrites.edit(target, {
          ViewChannel: true, SendMessages: true, ReadMessageHistory: true,
        }).catch(() => {});
      }
      log(`perm ${target.tag || target.id} +${fmtNum(amount)} tokens`);
      return interaction.editReply({
        content: `Ã¢Å“â€¦ <@${target.id}> granted access with **${fmtNum(amount)}** AezaTokens.`,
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
    return interaction.editReply({ content: `Ã°Å¸Å¡Â« <@${target.id}> lost access and their balance was cleared.` });
  }

  async function handleTokens(interaction) {
    if (!store.hasPerm(interaction.user.id) && !isController(interaction.user, interaction.guild)) {
      return interaction.reply({ content: 'You have no access yet Ã¢â‚¬â€ ask for `/perm`.', flags: MessageFlags.Ephemeral });
    }
    const bal = store.balanceOf(interaction.user.id);
    return interaction.reply({
      embeds: [new EmbedBuilder()
        .setColor(bal === 0 ? 0xed4245 : COLOR)
        .setTitle('AezaTokens')
        .setDescription(bal === null
          ? 'Balance: **Ã¢Ë†Å¾ unlimited**'
          : `Balance: **${fmtNum(bal)}** AezaTokens\nEach answer costs **${fmtNum(COST)}** Ã¢â€ â€™ ~**${Math.floor(bal / COST)}** answers left.`)],
      flags: MessageFlags.Ephemeral,
    });
  }

  const inChat = (id) => store.channels().some((c) => c.id === id);

  async function handleReset(interaction) {
    if (!inChat(interaction.channelId)) {
      return interaction.reply({ content: 'Use this inside an AI chat channel.', flags: MessageFlags.Ephemeral });
    }
    history.set(interaction.channelId, []);
    store.touch(interaction.channelId);
    return interaction.reply({ content: 'Ã°Å¸Â§Â  Memory cleared.' });
  }

  async function handleEnd(interaction) {
    if (!inChat(interaction.channelId)) {
      return interaction.reply({ content: 'Use this inside an AI chat channel.', flags: MessageFlags.Ephemeral });
    }
    await interaction.reply({ content: 'Ã°Å¸â€”â€˜ Deleting this chatÃ¢â‚¬Â¦' });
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
          value: perms.slice(0, 20).map((p) => `<@${p}> Ã¢â‚¬â€ ${fmtNum(store.balanceOf(p))}`).join('\n').slice(0, 1000) || 'none',
          inline: false,
        },
        {
          name: `Open chats (${chans.length})`,
          value: chans.slice(0, 12).map((c) => `<#${c.id}> Ã‚Â· idle ${Math.round((Date.now() - c.lastActivity) / 60000)}m`).join('\n').slice(0, 1000) || 'none',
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
    for (const att of [...message.attachments.values()].slice(0, 4)) {
      if (!/^image\/(png|jpe?g|webp|gif)$/.test(att.contentType || '')) continue;
      if (att.size > 6 * 1024 * 1024) continue;
      try {
        const buf = Buffer.from(await (await fetch(att.url)).arrayBuffer());
        images.push({ mime: att.contentType, data: buf.toString('base64') });
      } catch { /* skip */ }
    }

    const text = message.content?.trim() || '';
    if (!text && !images.length) return;

    // meta questions about the prompt / why it is uncensored get a one-liner
    if (text && SELF_RE.test(text)) {
      await message.reply({ content: SELF_REPLY, allowedMentions: { repliedUser: false } }).catch(() => {});
      return;
    }

    await enqueue(message.channelId, async () => {
      const chan = message.channel;
      const typing = setInterval(() => { chan.sendTyping().catch(() => {}); }, 8000);
      let ok = false;

      try {
        await chan.sendTyping().catch(() => {});
        const hist = history.get(message.channelId) || [];

        let answer = '';
        let lastErr = null;
        for (let attempt = 0; attempt < 2 && !answer; attempt++) {
          try {
            answer = await ask({ history: hist, text, images });
          } catch (err) {
            lastErr = err;
            await new Promise((r) => setTimeout(r, 900));
          }
        }
        if (!answer) throw lastErr || new Error('empty answer');

        const { text: prose, blocks } = pullCode(answer);

        hist.push({ role: 'user', text: text || '[image]' });
        hist.push({ role: 'assistant', text: answer });
        history.set(message.channelId, hist.slice(-20));

        const files = blocks.map((b, i) =>
          new AttachmentBuilder(Buffer.from(b.code, 'utf8'), { name: `snippet-${i + 1}.${b.ext}` }));

        const payload = (content) => ({
          content,
          files,
          allowedMentions: { repliedUser: false },
        });

        if (prose) {
          const chunks = splitMessage(prose);
          for (let i = 0; i < chunks.length; i++) {
            const isLast = i === chunks.length - 1;
            const body = isLast ? payload(chunks[i]) : { content: chunks[i], allowedMentions: { repliedUser: false } };
            await message.reply(body).catch(async () => { await chan.send(body).catch(() => {}); });
          }
        } else if (!files.length) {
          await message.reply({ content: answer.slice(0, 1900), allowedMentions: { repliedUser: false } }).catch(() => {});
        } else {
          await message.reply(payload('')).catch(async () => { await chan.send(payload('')).catch(() => {}); });
        }

        if (!unlimited) store.spend(message.author.id, COST);
        ok = true;
      } catch (err) {
        console.error('[ai] answer failed:', err.message);
        await chan.send('Ã¢Å¡Â Ã¯Â¸Â Model hiccup Ã¢â‚¬â€ nothing was charged, send it again.').catch(() => {});
      } finally {
        clearInterval(typing);
        if (!ok) { /* no charge */ }
      }
    });
  }

  /* ------------------------------------------------------------------ wiring */
  client.once(Events.ClientReady, async (c) => {
    log(`logged in as ${c.user.tag}`);
    c.user.setActivity('Aeza', { type: ActivityType.Playing });

    for (const cfg of guilds) {
      const guild = await c.guilds.fetch(cfg.guild).catch(() => null);
      if (!guild) { log(`guild ${cfg.guild} not found`); continue; }
      await guild.commands.set(AI_COMMANDS).catch((e) => console.error('[ai] register', e.message));
      log(`registered ${AI_COMMANDS.length} commands in ${guild.name}`);
      await restoreChannels(guild);
    }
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
        case 'atokens': return await handleTokens(interaction);
        case 'reset': return await handleReset(interaction);
        case 'endchat': return await handleEnd(interaction);
        case 'aiinfo': return await handleInfo(interaction);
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
        await chan.send('Ã¢ÂÂ³ This chat deletes itself in about an hour unless someone talks.').catch(() => {});
      }
    }
  }, 10 * 60_000);
  sweep.unref?.();

  await client.login(process.env.AI_BOT_TOKEN);
  return client;
}
