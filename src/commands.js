// Slash command definitions and handlers.

import {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
} from 'discord.js';

export const commands = [
  new SlashCommandBuilder()
    .setName('gen')
    .setDescription('Generate a capture link (camera + GPS + device info)')
    .addStringOption((o) =>
      o.setName('mode')
        .setDescription('single = one device, one shot · multi = reusable on many devices until closed')
        .addChoices(
          { name: 'single — one device, one shot', value: 'single' },
          { name: 'multi — many devices, stays open', value: 'multi' },
        )
        .setRequired(false))
    .addStringOption((o) =>
      o.setName('label')
        .setDescription('Optional note shown with every captured report')
        .setMaxLength(80)
        .setRequired(false))
    .addIntegerOption((o) =>
      o.setName('expires')
        .setDescription('Lifetime in minutes (default 1440 for single, never for multi; 0 = never)')
        .setMinValue(0)
        .setMaxValue(525600)
        .setRequired(false))
    .addIntegerOption((o) =>
      o.setName('uses')
        .setDescription('multi only: auto-close after N captures (blank = unlimited)')
        .setMinValue(1)
        .setMaxValue(10000)
        .setRequired(false)),
  new SlashCommandBuilder()
    .setName('close')
    .setDescription('Close a link so it stops working')
    .addStringOption((o) =>
      o.setName('link')
        .setDescription('Link ID (shown on the /gen message, e.g. anigvwph82)')
        .setRequired(true)),
  new SlashCommandBuilder()
    .setName('links')
    .setDescription('List the active links in this channel'),
  new SlashCommandBuilder()
    .setName('status')
    .setDescription('Show bot status and link statistics'),
  new SlashCommandBuilder()
    .setName('help')
    .setDescription('How this bot works'),
].map((c) => c.toJSON());

const cooldowns = new Map(); // userId -> timestamp

function fmtDuration(minutes) {
  if (!minutes || minutes <= 0) return 'never';
  if (minutes >= 1440) return `${(minutes / 1440).toFixed(minutes % 1440 ? 1 : 0)} day(s)`;
  if (minutes >= 60) return `${(minutes / 60).toFixed(minutes % 60 ? 1 : 0)} hour(s)`;
  return `${minutes} minute(s)`;
}

export async function handleInteraction({ interaction, store, config, client }) {
  if (!interaction.isChatInputCommand()) return;

  try {
    if (interaction.commandName === 'gen') return await handleGen({ interaction, store, config });
    if (interaction.commandName === 'close') return await handleClose({ interaction, store });
    if (interaction.commandName === 'links') return await handleLinks({ interaction, store, config });
    if (interaction.commandName === 'status') return await handleStatus({ interaction, store, config, client });
    if (interaction.commandName === 'help') return await handleHelp({ interaction, config });
  } catch (err) {
    console.error('[command] error:', err);
    const body = { content: `Something went wrong: \`${err.message}\``, flags: MessageFlags.Ephemeral };
    if (interaction.deferred || interaction.replied) await interaction.followUp(body).catch(() => {});
    else await interaction.reply(body).catch(() => {});
  }
}

async function handleGen({ interaction, store, config }) {
  const last = cooldowns.get(interaction.user.id) || 0;
  const wait = config.genCooldownSeconds * 1000 - (Date.now() - last);
  if (wait > 0) {
    return interaction.reply({
      content: `⏳ Slow down — try again in ${Math.ceil(wait / 1000)}s.`,
      flags: MessageFlags.Ephemeral,
    });
  }

  const mode = interaction.options.getString('mode') || 'single';
  const expiresOpt = interaction.options.getInteger('expires');
  const usesOpt = interaction.options.getInteger('uses');
  const label = (interaction.options.getString('label') || '').trim();

  // single: 24h by default. multi: never expires unless asked.
  const ttl = expiresOpt === null ? (mode === 'multi' ? 0 : config.linkTtlMinutes) : expiresOpt;
  cooldowns.set(interaction.user.id, Date.now());

  const record = store.create({
    channelId: interaction.channelId,
    guildId: interaction.guildId,
    userId: interaction.user.id,
    userTag: interaction.user.tag || interaction.user.username,
    ttlMinutes: ttl,
    label,
    mode,
    maxUses: mode === 'multi' ? usesOpt : null,
  });

  const url = `${config.publicBaseUrl}/watch?v=${record.token}`;
  const multi = record.mode === 'multi';
  const expiresText = record.expiresAt === Number.MAX_SAFE_INTEGER
    ? 'never — until you run `/close`'
    : `<t:${Math.floor(record.expiresAt / 1000)}:R> (<t:${Math.floor(record.expiresAt / 1000)}:f>)`;

  const bullets = multi
    ? '• Works on **any number of devices**\n' +
      '• Every open produces a separate report here\n' +
      `• Stays alive until **/close ${record.token}**${record.maxUses ? ` or ${record.maxUses} captures` : ''}`
    : '• Works **once**, on **one device only**\n' +
      '• Asks for **front + back camera** and **location**\n' +
      '• Photos, GPS and device details are posted **back in this channel**';

  const embed = new EmbedBuilder()
    .setColor(config.embedColor)
    .setTitle(multi ? '♾️ Reusable capture link' : '🔗 Single-use capture link')
    .setDescription(`**[Tap here to open](${url})**\n\`${url}\`\n\n${bullets}`)
    .addFields(
      { name: 'Expires', value: expiresText, inline: true },
      { name: 'Link ID', value: `\`${record.token}\``, inline: true },
      { name: 'Captures', value: record.maxUses ? `0 / ${record.maxUses}` : '0 (unlimited)', inline: true },
    )
    .setFooter({ text: label ? `Label: ${label}` : `Requested by ${interaction.user.tag}` })
    .setTimestamp();

  await interaction.reply({ embeds: [embed] });
  console.log(`[gen] ${interaction.user.tag} -> ${record.token} (${mode}, ttl ${ttl || 'never'}, channel ${interaction.channelId})`);
}

async function handleClose({ interaction, store }) {
  const id = (interaction.options.getString('link') || '').trim()
    .replace(/^.*[?&]v=/, '')
    .replace(/^.*\/g\//, '')
    .replace(/[^A-Za-z0-9_-]/g, '');
  const rec = store.get(id);
  if (!rec) {
    return interaction.reply({ content: `No link found with ID \`${id}\`.`, flags: MessageFlags.Ephemeral });
  }

  const isOwner = rec.userId === interaction.user.id;
  const canManage = interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild);
  if (!isOwner && !canManage) {
    return interaction.reply({ content: 'Only the person who made this link (or an admin) can close it.', flags: MessageFlags.Ephemeral });
  }

  if (rec.state === 'closed') {
    return interaction.reply({ content: `\`${id}\` is already closed.`, flags: MessageFlags.Ephemeral });
  }

  const uses = rec.uses || 0;
  store.close(id, interaction.user.id);

  const embed = new EmbedBuilder()
    .setColor(0xed4245)
    .setTitle('🔒 Link closed')
    .setDescription(`\`${id}\` no longer opens.\nCaptures collected: **${uses}**`)
    .setTimestamp();

  await interaction.reply({ embeds: [embed] });
  console.log(`[close] ${interaction.user.tag} closed ${id} (${uses} uses)`);
}

async function handleLinks({ interaction, store, config }) {
  const active = store.activeForChannel(interaction.channelId, 15);
  if (!active.length) {
    return interaction.reply({ content: 'No active links in this channel.', flags: MessageFlags.Ephemeral });
  }

  const lines = active.map((r) => {
    const mode = r.mode === 'multi' ? '♾️ multi' : '1️⃣ single';
    const uses = r.maxUses ? `${r.uses || 0}/${r.maxUses}` : `${r.uses || 0}`;
    const exp = r.expiresAt === Number.MAX_SAFE_INTEGER ? 'never' : `<t:${Math.floor(r.expiresAt / 1000)}:R>`;
    return `\`${r.token}\` · ${mode} · uses **${uses}** · expires ${exp}`;
  });

  const embed = new EmbedBuilder()
    .setColor(config.embedColor)
    .setTitle('🔗 Active links in this channel')
    .setDescription(lines.join('\n'))
    .setFooter({ text: 'Close one with /close link:<id>' });

  await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

async function handleStatus({ interaction, store, config, client }) {
  const s = store.stats();
  const embed = new EmbedBuilder()
    .setColor(config.embedColor)
    .setTitle('📊 Bot status')
    .addFields(
      { name: 'Gateway', value: client.isReady() ? `🟢 online as ${client.user.tag}` : '🔴 offline', inline: true },
      { name: 'Uptime', value: `${Math.floor(process.uptime() / 60)} min`, inline: true },
      { name: 'Links', value: `total **${s.total}** · pending **${s.pending}** · open **${s.opened}** · done **${s.completed}** · closed **${s.closed}** · expired **${s.expired}**`, inline: false },
      { name: 'Base URL', value: config.publicBaseUrl, inline: false },
    )
    .setTimestamp();
  await interaction.reply({ embeds: [embed] });
}

async function handleHelp({ interaction, config }) {
  const embed = new EmbedBuilder()
    .setColor(config.embedColor)
    .setTitle('ℹ️ How it works')
    .setDescription(
      '**Single link** — `/gen`\n' +
      'Works once, on one device. Dies after the capture or after 24h.\n\n' +
      '**Reusable link** — `/gen mode:multi`\n' +
      'The same link keeps working for everyone you send it to. Each person who opens it\n' +
      'produces their own report in this channel. It stays alive until you run\n' +
      '`/close link:<id>` (or hits a limit you set with `uses:`).\n\n' +
      '**Examples**\n' +
      '`/gen mode:multi label:office` — unlimited, never expires\n' +
      '`/gen mode:multi uses:5` — auto-closes after 5 captures\n' +
      '`/gen mode:multi expires:120` — closes itself after 2 hours\n' +
      '`/close link:abc12345` — close early\n' +
      '`/links` — see what is still active in this channel',
    );
  await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}
