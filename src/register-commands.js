// Standalone command registration:  npm run register
// Useful when you only want to (re)register slash commands.

import { Client, GatewayIntentBits, Events } from 'discord.js';
import { loadConfig } from './config.js';
import { commands } from './commands.js';

const config = loadConfig();
if (!config.token) {
  console.error('DISCORD_TOKEN missing in .env');
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, async (c) => {
  try {
    if (config.guildId) {
      const guild = await c.guilds.fetch(config.guildId);
      await guild.commands.set(commands);
      console.log(`✅ Registered ${commands.length} commands in guild "${guild.name}"`);
    } else {
      await c.application.commands.set(commands);
      console.log(`✅ Registered ${commands.length} global commands (may take up to 1 hour)`);
    }
  } catch (err) {
    console.error('❌ Registration failed:', err);
    process.exitCode = 1;
  } finally {
    await client.destroy();
  }
});

client.login(config.token);
