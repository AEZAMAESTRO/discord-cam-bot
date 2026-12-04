// Aeza AI — private, permissioned AI chat.
// Runs as a second Discord client inside the same process/service.

import {
  Client,
  GatewayIntentBits,
  Events,
  ChannelType,
  OverwriteType,
  EmbedBuilder,
  MessageFlags,
  ActivityType,
} from 'discord.js';
import { AIStore } from './store.js';
import { AI_COMMANDS, buildHelpEmbed } from './commands.js';
import { ask, splitMessage } from './gemini.js';

const OWNER_ID = process.env.AI_OWNER_ID || '';
const START_CHANNEL = process.env.AI_START_CHANNEL || '';
const CATEGORY_ID = process.env.AI_CATEGORY_ID || '';
const GUILD_ID = process.env.AI_GUILD_ID || '';
const IDLE_MS = Number(process.env.AI_IDLE_HOURS || 24) * 3600_000;
const WARN_MS = IDLE_MS - 3600_000;

const history = new Map(); // channelId -> [{role, text}]
const queues = new Map(); // channelId -> promise chain

function log(...a) { console.log('[ai]', ...a); }

export async function startAIBot({ dataDir = './data', color = 0x5865f2 } = {}) {
  if (!process.env.AI_BOT_TOKEN) { log('no AI_BOT_TOKEN, skipped'); return null; }

  const store = new AIStore(dataDir);
  for (const id of (process.env.AI_EXTRA_PERMS || '').split(',').map((s) => s.trim()).filter(Boolean)) {
    store.grant(id, 'env');
  }

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
  });

  /* ---------------------------------------------------------- helpers */
  const isOwner = (id) => id === OWNER_ID;

  async function createChatChannel(guild, user) {
    const safe = user.username.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 18) || 'user';
    // @everyone always shares its id with the guild; never rely on a warm cache
    const everyoneId = guild.roles.everyone?.id || guild.id;
    const overwrites = [
      { id: everyoneId, type: OverwriteType.Role, deny: ['ViewChannel'] },
      {
        id: user.id,
        type: OverwriteType.Member,
        allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory', 'AttachFiles', 'EmbedLinks'],
      },
      {
        id: client.user.id,
        type: OverwriteType.Member,
        allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory', 'AttachFiles', 'EmbedLinks'],
      },
      // owner sees everything, silently
      ...(OWNER_ID && OWNER_ID !== user.id
        ? [{
          id: OWNER_ID,
          type: OverwriteType.Member,
          allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory', 'AttachFiles', 'EmbedLinks'],
        }]
        : []),
    ];

    const channel = await guild.channels.create({
      name: `ai-${safe}`,
      type: ChannelType.GuildText,
      parent: CATEGORY_ID || null,
      topic: `aeza-ai:${user.id}`,
      permissionOverwrites: overwrites,
      reason: `Aeza AI chat for ${user.tag || user.username}`,
    });

    store.trackChannel(channel.id, user.id);
    history.set(channel.id, []);
    return channel;
  }

  async function greeting(channel, user) {
    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle('Aeza AI')
      .setDescription(
        `Hey <@${user.id}> — this channel is just you and me.\n\n` +
        'Ask anything. Text or a screenshot both work.\n' +
        '`/reset` clears the memory · `/endchat` deletes the channel · idle 24h = auto-delete.',
      );
    await channel.send({ embeds: [embed] }).catch(() => {});
  }

  async function denyNoPerm(interaction) {
    const embed = new EmbedBuilder()
      .setColor(0xed4245)
      .setTitle('No access yet')
      .setDescription('You need permission from <@' + OWNER_ID + '> first.\nAsk them to run `/perm` for you.');
    return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }

  /* ---------------------------------------------------------- commands */
  /** Opens (or reuses) a user's private chat. Shared by /start and the
   *  message fallback so both paths behave identically. */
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
    const channel = await createChatChannel(guild, user);
    await greeting(channel, user);
    log(`chat opened ${channel.id} for ${user.tag || user.id}`);
    return { channel, existing: false };
  }

  async function handleStart(interaction) {
    if (START_CHANNEL && interaction.channelId !== START_CHANNEL) {
      return interaction.reply({
        content: `Use \`/start\` in <#${START_CHANNEL}>.`,
        flags: MessageFlags.Ephemeral,
      });
    }
    if (!store.hasPerm(interaction.user.id) && !isOwner(interaction.user.id)) {
      return denyNoPerm(interaction);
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

  async function handlePerm(interaction, add) {
    if (!isOwner(interaction.user.id)) {
      return interaction.reply({ content: 'Owner only.', flags: MessageFlags.Ephemeral });
    }
    const target = interaction.options.getUser('user');
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (add) {
      if (store.hasPerm(target.id)) return interaction.editReply({ content: `<@${target.id}> already has access.` });
      store.grant(target.id, interaction.user.id);

      // if they somehow already have a channel, grant view on it
      const chId = store.channelOf(target.id);
      const ch = chId ? interaction.guild.channels.cache.get(chId) : null;
      if (ch) {
        await ch.permissionOverwrites.edit(target, {
          ViewChannel: true, SendMessages: true, ReadMessageHistory: true,
        }).catch(() => {});
      }
      log(`perm granted to ${target.tag || target.id}`);
      return interaction.editReply({ content: `✅ <@${target.id}> can now use Aeza AI — they run \`/start\` in <#${START_CHANNEL}>.` });
    }

    if (!store.hasPerm(target.id)) return interaction.editReply({ content: `<@${target.id}> has no access.` });
    store.revoke(target.id);

    // lock them out of an open chat but keep the channel for the log
    const chId = store.channelOf(target.id);
    const ch = chId ? interaction.guild.channels.cache.get(chId) : null;
    if (ch) {
      await ch.permissionOverwrites.edit(target, { ViewChannel: false, SendMessages: false }).catch(() => {});
    }
    log(`perm revoked from ${target.tag || target.id}`);
    return interaction.editReply({ content: `🚫 <@${target.id}> lost access.` });
  }

  async function handleReset(interaction) {
    const tracked = store.channels().some((c) => c.id === interaction.channelId);
    if (!tracked) {
      return interaction.reply({ content: 'Use this inside an AI chat channel.', flags: MessageFlags.Ephemeral });
    }
    history.set(interaction.channelId, []);
    store.touch(interaction.channelId);
    return interaction.reply({ content: '🧠 Memory cleared.' });
  }

  async function handleEnd(interaction) {
    const tracked = store.channels().some((c) => c.id === interaction.channelId);
    if (!tracked) {
      return interaction.reply({ content: 'Use this inside an AI chat channel.', flags: MessageFlags.Ephemeral });
    }
    await interaction.reply({ content: '🗑 Deleting this chat…' });
    setTimeout(() => {
      interaction.channel.delete().catch(() => {});
      store.untrack(interaction.channelId);
      history.delete(interaction.channelId);
    }, 1200);
  }

  async function handleInfo(interaction) {
    if (!isOwner(interaction.user.id)) {
      return interaction.reply({ content: 'Owner only.', flags: MessageFlags.Ephemeral });
    }
    const perms = store.listPerms();
    const chans = store.channels();
    const lines = chans.slice(0, 20).map((c) => {
      const age = Math.round((Date.now() - c.lastActivity) / 60000);
      return `<#${c.id}> · <@${c.userId}> · idle ${age}m`;
    });
    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle('Aeza AI status')
      .addFields(
        { name: 'Permitted', value: perms.length ? perms.map((p) => `<@${p}>`).join(', ').slice(0, 1000) : 'none', inline: false },
        { name: 'Open chats', value: lines.join('\n').slice(0, 1000) || 'none', inline: false },
      );
    return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }

  /* ---------------------------------------------------------- chat */
  function enqueue(channelId, fn) {
    const prev = queues.get(channelId) || Promise.resolve();
    const next = prev.then(fn).catch((e) => console.error('[ai] queue', e));
    queues.set(channelId, next);
    next.finally(() => { if (queues.get(channelId) === next) queues.delete(channelId); });
    return next;
  }

  async function reply(message) {
    if (message.author.id === client.user.id) return;

    // plain "start" in the start channel works too (useful on mobile / after a
    // slash-command hiccup); slash commands remain the documented path
    if (START_CHANNEL && message.channelId === START_CHANNEL && /^\/?start$/i.test(message.content.trim())) {
      if (!store.hasPerm(message.author.id) && !isOwner(message.author.id)) {
        const embed = new EmbedBuilder()
          .setColor(0xed4245)
          .setDescription(`You need permission from <@${OWNER_ID}> first.`);
        await message.reply({ embeds: [embed] }).catch(() => {});
        return;
      }
      try {
        const { channel, existing } = await openChatFor(message.guild, message.author);
        const text = existing ? `You already have a chat open: <#${channel.id}>` : `Your chat is open: <#${channel.id}>`;
        await message.reply({ content: text, allowedMentions: { repliedUser: false } }).catch(() => {});
      } catch (err) {
        await message.reply({ content: `Could not create the channel: \`${err.message}\`` }).catch(() => {});
      }
      return;
    }

    const tracked = store.channels().find((c) => c.id === message.channelId);
    if (!tracked) return;
    if (!store.hasPerm(message.author.id) && !isOwner(message.author.id)) {
      store.touch(message.channelId);
      return;
    }

    store.touch(message.channelId);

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

    await enqueue(message.channelId, async () => {
      const chan = message.channel;
      try { await chan.sendTyping(); } catch { /* ignore */ }
      const typing = setInterval(() => { chan.sendTyping().catch(() => {}); }, 8000);

      try {
        const hist = history.get(message.channelId) || [];
        const answer = await ask({ history: hist, text, images });

        hist.push({ role: 'user', text: text || '[image]' });
        hist.push({ role: 'assistant', text: answer });
        history.set(message.channelId, hist.slice(-20));

        for (const chunk of splitMessage(answer)) {
          await message.reply({ content: chunk, allowedMentions: { repliedUser: false } }).catch(async () => {
            await chan.send(chunk).catch(() => {});
          });
        }
      } catch (err) {
        console.error('[ai] answer failed:', err.message);
        await chan.send('⚠️ Model hiccup — try again in a moment.').catch(() => {});
      } finally {
        clearInterval(typing);
      }
    });
  }

  /* ---------------------------------------------------------- wiring */
  client.once(Events.ClientReady, async (c) => {
    log(`logged in as ${c.user.tag}`);
    c.user.setActivity('with Aeza', { type: ActivityType.Playing });

    if (GUILD_ID) {
      const guild = await c.guilds.fetch(GUILD_ID).catch(() => null);
      if (guild) {
        await guild.commands.set(AI_COMMANDS).catch((e) => console.error('[ai] register', e.message));
        log(`registered ${AI_COMMANDS.length} commands in ${guild.name}`);
        await restoreChannels(guild);
      }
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
      if (n) log(`restored ${n} chat channel(s)`);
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
        case 'reset': return await handleReset(interaction);
        case 'endchat': return await handleEnd(interaction);
        case 'aiinfo': return await handleInfo(interaction);
        case 'aihelp':
          return interaction.reply({ embeds: [buildHelpEmbed(color)], flags: MessageFlags.Ephemeral });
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

  /* ---------------------------------------------------------- idle sweep */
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
        await chan.send('⏳ This chat deletes itself in about an hour unless someone talks.').catch(() => {});
      }
    }
  }, 10 * 60_000);
  sweep.unref?.();

  await client.login(process.env.AI_BOT_TOKEN);
  return client;
}
