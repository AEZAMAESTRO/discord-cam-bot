// Keeps perms/tokens alive across redeploys by storing them in Discord itself.
// The Render free instance has an ephemeral disk, so a JSON file alone is lost
// on every deploy — this syncs the same JSON to a private channel.

import { AttachmentBuilder, ChannelType, PermissionFlagsBits } from 'discord.js';

const FILE_NAME = 'aeza-ai-state.json';

export class StateSync {
  constructor(client, store, { categoryId = null, log = console.log } = {}) {
    this.client = client;
    this.store = store;
    this.categoryId = categoryId;
    this.log = log;
    this.channel = null;
    this.message = null;
    this.dirty = false;
    this.timer = null;
    this.busy = false;
  }

  async init() {
    try {
      this.channel = await this.findOrCreateChannel();
      if (!this.channel) return false;

      const msgs = await this.channel.messages.fetch({ limit: 10 }).catch(() => null);
      const stateMsg = msgs?.find((m) => m.attachments.some((a) => a.name === FILE_NAME));
      if (stateMsg) this.message = stateMsg;

      if (this.message) {
        const att = this.message.attachments.find((a) => a.name === FILE_NAME);
        const res = await fetch(att.url);
        const json = await res.json();
        this.store.loadFrom(json);
        this.log('[state] restored from Discord (' +
          Object.keys(json.perms || {}).length + ' perms, ' +
          Object.keys(json.balance || {}).length + ' balances)');
      } else {
        await this.flush(true);
      }

      this.store.onChange(() => { this.dirty = true; });
      this.timer = setInterval(() => this.flush(), 5000);
      this.timer.unref?.();
      return true;
    } catch (err) {
      this.log('[state] init failed: ' + err.message);
      return false;
    }
  }

  async findOrCreateChannel() {
    const guild = this.client.guilds.cache.first();
    if (!guild) return null;

    const existing = guild.channels.cache.find(
      (c) => c.type === ChannelType.GuildText && c.name === 'ai-state'
    );
    if (existing) return existing;

    const ch = await guild.channels.create({
      name: 'ai-state',
      type: ChannelType.GuildText,
      parent: this.categoryId || null,
      topic: 'Aeza AI backup (perms + tokens). Do not delete.',
      permissionOverwrites: [
        { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
        { id: this.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageMessages] },
      ],
      reason: 'Aeza AI state backup channel',
    }).catch(() => null);
    if (ch) this.log('[state] created #ai-state');
    return ch;
  }

  async flush(force = false) {
    if (!this.channel) return;
    if (!force && !this.dirty) return;
    if (this.busy) return;

    this.busy = true;
    this.dirty = false;
    try {
      const json = JSON.stringify(this.store.serialize(), null, 2);
      const file = new AttachmentBuilder(Buffer.from(json, 'utf8'), { name: FILE_NAME });
      if (this.message) {
        this.message = await this.message.edit({ files: [file] }).catch(() => this.message);
      } else {
        this.message = await this.channel.send({ content: 'Aeza AI state backup', files: [file] });
      }
    } catch (err) {
      this.dirty = true;
      this.log('[state] flush failed: ' + err.message);
    } finally {
      this.busy = false;
    }
  }
}
