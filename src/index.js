// Entry point: Discord client + web server + report delivery.

import { Client, GatewayIntentBits, Events, ActivityType, MessageFlags } from 'discord.js';
import { loadConfig } from './config.js';
import { TokenStore } from './store.js';
import { createWebApp } from './web.js';
import { buildReport } from './report.js';
import { commands, handleInteraction } from './commands.js';

const config = loadConfig();
const store = new TokenStore(config.dataDir);

if (!config.token) {
  console.warn('\n⚠️  DISCORD_TOKEN is empty — the web server will run, but the bot will not connect.');
  console.warn('   Copy .env.example → .env and paste your bot token.\n');
}

// ---------------------------------------------------------------- discord
const client = new Client({
  intents: [GatewayIntentBits.Guilds],
});

let readyResolve;
const readyPromise = new Promise((r) => (readyResolve = r));

client.once(Events.ClientReady, async (c) => {
  console.log(`[discord] logged in as ${c.user.tag} (${c.user.id})`);
  c.user.setActivity('for /gen links', { type: ActivityType.Watching });
  readyResolve();
  await registerCommands(c).catch((err) => console.error('[discord] command registration failed:', err));
});

client.on(Events.InteractionCreate, (interaction) => handleInteraction({ interaction, store, config, client }));

client.on(Events.Error, (err) => console.error('[discord] client error:', err));
client.on(Events.Warn, (msg) => console.warn('[discord] warning:', msg));

async function registerCommands(c) {
  const body = commands;
  if (config.guildId) {
    const guild = await c.guilds.fetch(config.guildId).catch(() => null);
    if (!guild) {
      console.warn(`[discord] guild ${config.guildId} not found — is the bot invited? Falling back to global commands.`);
    } else {
      await guild.commands.set(body);
      console.log(`[discord] registered ${body.length} commands in guild "${guild.name}"`);
      return;
    }
  }
  await c.application.commands.set(body);
  console.log(`[discord] registered ${body.length} GLOBAL commands (can take up to 1h to appear)`);
}

// ---------------------------------------------------------------- report delivery
async function deliverReport(record, payload, serverInfo) {
  if (!config.token) {
    // Preview mode: no gateway, just log so the page can finish normally.
    const { embeds, files } = buildReport(record, payload, serverInfo);
    console.log(`[report] preview only (no DISCORD_TOKEN): ${embeds.length} embeds, ${files.length} files, ` +
      `photos back=${!!payload?.photos?.back} front=${!!payload?.photos?.front}`);
    return;
  }

  const ready = await Promise.race([
    readyPromise.then(() => true),
    new Promise((r) => setTimeout(() => r(false), 10_000)),
  ]);
  if (!ready) throw new Error('discord gateway not ready');

  const { embeds, files } = buildReport(record, payload, serverInfo);

  const requester = /^\d{17,20}$/.test(String(record.userId || ''))
    ? `<@${record.userId}>`
    : (record.userTag || 'someone');
  const captureTag = record.mode === 'multi' ? ` · capture #${record.captureNumber || 1}` : '';
  const header = record.label
    ? `📥 **Capture received** · \`${record.label}\`${captureTag} · requested by ${requester}`
    : `📥 **Capture received**${captureTag} · requested by ${requester}`;

  const message = { content: header, embeds, files };

  let channel = null;
  try {
    channel = await client.channels.fetch(record.channelId);
  } catch (err) {
    console.warn(`[report] channel ${record.channelId} unavailable:`, err.message);
  }

  if (channel?.isTextBased?.()) {
    try {
      await channel.send(message);
      console.log(`[report] sent capture ${record.token} to #${channel.name || channel.id}`);
      return;
    } catch (err) {
      console.error('[report] channel send failed:', err.message);
    }
  }

  // Fallback: DM the requester
  try {
    const user = await client.users.fetch(record.userId);
    await user.send({ content: '⚠️ Could not post in the original channel, DMing instead.\n' + header, embeds, files });
    console.log(`[report] sent capture ${record.token} via DM`);
    return;
  } catch (err) {
    throw new Error(`could not deliver report: ${err.message}`);
  }
}

// ---------------------------------------------------------------- web
const app = createWebApp({ store, config, onReport: deliverReport });

const server = app.listen(config.port, () => {
  console.log(`[web] listening on :${config.port}`);
  console.log(`[web] public base URL: ${config.publicBaseUrl}`);
  console.log(`[web] link format:      ${config.publicBaseUrl}/g/<token>`);
});

server.on('error', (err) => {
  console.error('[web] server error:', err.message);
  if (err.code === 'EADDRINUSE') process.exit(1);
});

// ---------------------------------------------------------------- housekeeping
const pruneTimer = setInterval(() => {
  const removed = store.prune();
  if (removed) console.log(`[store] pruned ${removed} old token(s)`);
}, 6 * 3600_000);
pruneTimer.unref?.();

// On Render a free instance sleeps after 15 idle minutes. The GitHub Actions
// cron wakes it, and this loop keeps it awake while it is running.
if (process.env.RENDER_EXTERNAL_URL && config.publicBaseUrl.startsWith('https://')) {
  const pingMs = 10 * 60_000;
  const selfPing = setInterval(() => {
    fetch(`${config.publicBaseUrl}/health`).catch(() => {});
  }, pingMs);
  selfPing.unref?.();
}

// Global crash guards so the bot never dies silently
process.on('unhandledRejection', (reason) => console.error('[process] unhandled rejection:', reason));
process.on('uncaughtException', (err) => console.error('[process] uncaught exception:', err));

async function shutdown(signal) {
  console.log(`\n[process] ${signal} received, shutting down…`);
  clearInterval(pruneTimer);
  server.close(() => console.log('[web] closed'));
  try { await client.destroy(); } catch { /* ignore */ }
  setTimeout(() => process.exit(0), 500).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// ---------------------------------------------------------------- login
if (config.token) {
  const connect = async () => {
    try {
      await client.login(config.token);
    } catch (err) {
      console.error('[discord] login failed:', err.message);
      console.log('[discord] retrying in 15s…');
      setTimeout(connect, 15_000);
    }
  };
  connect();

  client.on(Events.ShardDisconnect, () => console.warn('[discord] shard disconnected, will reconnect…'));
  client.on(Events.ShardReconnecting, () => console.log('[discord] shard reconnecting…'));
  client.on(Events.ShardResume, (id, replayed) => console.log(`[discord] shard ${id} resumed (${replayed} events replayed)`));
}

// ---------------------------------------------------------------- second bot
// Aeza AI runs as a second client in the same process, so it shares the one
// free Render instance instead of consuming another 750-hour slot.
if (process.env.AI_BOT_TOKEN) {
  const { startAIBot } = await import('./ai/bot.js');
  startAIBot({ dataDir: config.dataDir })
    .catch((err) => console.error('[ai] failed to start:', err.message));
} else {
  console.log('[ai] AI_BOT_TOKEN not set, second bot disabled');
}
