// Persistent state for the AI bot: who is allowed, which chats exist.
// Saved to disk and rebuilt from channel topics after a restart.

import fs from 'node:fs';
import path from 'node:path';

export class AIStore {
  constructor(dataDir = './data') {
    this.dir = path.resolve(dataDir);
    this.file = path.join(this.dir, 'ai.json');
    this.data = { perms: {}, channels: {}, balance: {} };
    this._timer = null;
    this._load();
  }

  _load() {
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      if (fs.existsSync(this.file)) {
        const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        this.data.perms = raw.perms || {};
        this.data.channels = raw.channels || {};
        this.data.balance = raw.balance || {};
      }
    } catch (err) {
      console.warn('[ai store] load failed:', err.message);
    }
  }

  onChange(cb) { this._cb = cb; }

  serialize() {
    return {
      perms: this.data.perms,
      balance: this.data.balance,
      channels: this.data.channels,
      savedAt: new Date().toISOString(),
    };
  }

  loadFrom(data) {
    if (!data || typeof data !== 'object') return false;
    this.data.perms = data.perms || {};
    this.data.balance = data.balance || {};
    this.data.channels = data.channels || {};
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.data), 'utf8');
    } catch { /* ignore */ }
    return true;
  }

  _save() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      try {
        fs.mkdirSync(this.dir, { recursive: true });
        fs.writeFileSync(this.file, JSON.stringify(this.data), 'utf8');
      } catch (err) {
        console.warn('[ai store] save failed:', err.message);
      }
      try { this._cb?.(); } catch { /* ignore */ }
    }, 200);
  }

  hasPerm(userId) {
    return !!this.data.perms[userId];
  }

  grant(userId, by = 'owner') {
    this.data.perms[userId] = { at: Date.now(), by };
    this._save();
  }

  revoke(userId) {
    delete this.data.perms[userId];
    this._save();
  }


  /* ---- AezaTokens (null = unlimited) ---- */
  balanceOf(userId) {
    const v = this.data.balance[userId];
    if (v === null) return null;
    return typeof v === 'number' ? v : 0;
  }

  setBalance(userId, amount) {
    this.data.balance[userId] = amount;
    this._save();
  }

  addBalance(userId, amount) {
    const cur = this.balanceOf(userId);
    if (cur === null) return null;
    const next = cur + amount;
    this.data.balance[userId] = next;
    this._save();
    return next;
  }

  spend(userId, amount) {
    const cur = this.balanceOf(userId);
    if (cur === null) return null; // unlimited
    const next = Math.max(0, cur - amount);
    this.data.balance[userId] = next;
    this._save();
    return next;
  }
  listPerms() {
    return Object.keys(this.data.perms);
  }

  channelOf(userId) {
    for (const [channelId, meta] of Object.entries(this.data.channels)) {
      if (meta.userId === userId) return channelId;
    }
    return null;
  }

  trackChannel(channelId, userId) {
    this.data.channels[channelId] = { userId, lastActivity: Date.now(), warned: false };
    this._save();
  }

  touch(channelId) {
    const meta = this.data.channels[channelId];
    if (!meta) return;
    meta.lastActivity = Date.now();
    meta.warned = false;
    this._save();
  }

  untrack(channelId) {
    delete this.data.channels[channelId];
    this._save();
  }

  channels() {
    return Object.entries(this.data.channels).map(([id, meta]) => ({ id, ...meta }));
  }
}
