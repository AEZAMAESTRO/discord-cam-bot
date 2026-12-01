// Simple JSON-file backed token store.
// Each /gen command creates one token. A token can be opened exactly once
// (bound to the first browser that opens it) and then completes.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { isBotUA } from './ua.js';

// YouTube-style video IDs: 11 chars of [A-Za-z0-9_-]
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function randomToken(len = 11) {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

export class TokenStore {
  constructor(dataDir = './data') {
    this.dir = path.resolve(dataDir);
    this.file = path.join(this.dir, 'tokens.json');
    this.map = new Map();
    this._saveTimer = null;
    this._load();
  }

  _load() {
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      if (!fs.existsSync(this.file)) return;
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      for (const [k, v] of Object.entries(raw)) {
        // Drop anything already expired on boot
        if (v.expiresAt > Date.now() - 3_600_000) this.map.set(k, v);
      }
      console.log(`[store] loaded ${this.map.size} token(s) from disk`);
    } catch (err) {
      console.warn('[store] could not load tokens.json:', err.message);
    }
  }

  _save() {
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      try {
        const obj = Object.fromEntries(this.map);
        fs.mkdirSync(this.dir, { recursive: true });
        fs.writeFileSync(this.file, JSON.stringify(obj), 'utf8');
      } catch (err) {
        console.warn('[store] save failed:', err.message);
      }
    }, 250);
  }

  create({ channelId, guildId, userId, userTag, ttlMinutes = 1440, label = '', mode = 'single', maxUses = null }) {
    const token = randomToken();
    const never = !ttlMinutes || ttlMinutes <= 0;
    const record = {
      token,
      mode, // 'single' = one device, one shot · 'multi' = reusable until closed
      maxUses: mode === 'multi' && maxUses ? maxUses : null,
      uses: 0,
      channelId,
      guildId,
      userId,
      userTag,
      label,
      createdAt: Date.now(),
      expiresAt: never ? Number.MAX_SAFE_INTEGER : Date.now() + ttlMinutes * 60_000,
      state: 'pending', // pending -> opened -> completed | closed | expired
      sessionId: null,
      openedAt: null,
      completedAt: null,
      closedAt: null,
      closedBy: null,
      ip: null,
      geolocation: null,
    };
    this.map.set(token, record);
    this._save();
    return record;
  }

  get(token) {
    const rec = this.map.get(token);
    if (!rec) return null;
    if (rec.state !== 'completed' && rec.state !== 'closed' && rec.expiresAt < Date.now()) {
      rec.state = 'expired';
      this._save();
    }
    return rec;
  }

  /**
   * Bind a token to a browser session — this is the "one device only" rule.
   * Multi tokens never bind: anyone with the link can capture, until closed.
   * Crawlers never bind. The first real browser binds; later opens are allowed
   * for that same session, or for the same browser after its cookie vanished.
   * Returns { ok, record } or { ok:false, reason }.
   */
  open(token, sessionId, userAgent = '') {
    const rec = this.get(token);
    if (!rec) return { ok: false, reason: 'missing' };
    if (rec.state === 'closed') return { ok: false, reason: 'closed' };
    if (rec.state === 'expired') return { ok: false, reason: 'expired' };
    if (rec.maxUses && rec.uses >= rec.maxUses) return { ok: false, reason: 'exhausted' };

    if (rec.mode === 'multi') {
      rec.openedAt = rec.openedAt || Date.now();
      this._save();
      return { ok: true, record: rec, multi: true };
    }

    if (rec.state === 'completed') return { ok: false, reason: 'completed' };
    if (rec.expiresAt < Date.now()) return { ok: false, reason: 'expired' };

    const firstBind = rec.state === 'pending' || !rec.sessionId || isBotUA(rec.userAgent);

    if (firstBind) {
      rec.state = 'opened';
      rec.sessionId = sessionId;
      rec.userAgent = userAgent;
      rec.openedAt = rec.openedAt || Date.now();
      this._save();
      return { ok: true, record: rec, first: true };
    }

    if (rec.sessionId === sessionId) return { ok: true, record: rec, first: false };

    // Same browser, cookie gone (private mode / cleared storage)
    if (userAgent && rec.userAgent === userAgent) {
      rec.sessionId = sessionId;
      this._save();
      return { ok: true, record: rec, first: false };
    }

    return { ok: false, reason: 'used' };
  }

  /** Count one delivered capture. Returns { uses, remaining }. */
  markUse(token) {
    const rec = this.map.get(token);
    if (!rec) return null;
    rec.uses = (rec.uses || 0) + 1;
    rec.lastUseAt = Date.now();
    const remaining = rec.maxUses ? Math.max(0, rec.maxUses - rec.uses) : null;
    if (rec.maxUses && rec.uses >= rec.maxUses) {
      rec.state = 'closed';
      rec.closedAt = Date.now();
      rec.closedBy = 'max-uses';
    }
    this._save();
    return { uses: rec.uses, remaining };
  }

  close(token, by = 'manual') {
    const rec = this.get(token);
    if (!rec) return null;
    rec.state = 'closed';
    rec.closedAt = Date.now();
    rec.closedBy = by;
    this._save();
    return rec;
  }

  /** Links that are still usable, newest first. */
  activeForChannel(channelId, limit = 10) {
    const now = Date.now();
    return [...this.map.values()]
      .filter((r) => r.channelId === channelId
        && r.state !== 'completed'
        && r.state !== 'closed'
        && r.state !== 'expired'
        && r.expiresAt > now
        && !(r.maxUses && r.uses >= r.maxUses))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  }

  complete(token, patch = {}) {
    const rec = this.map.get(token);
    if (!rec) return null;
    Object.assign(rec, patch, { state: 'completed', completedAt: Date.now() });
    this._save();
    return rec;
  }

  update(token, patch = {}) {
    const rec = this.map.get(token);
    if (!rec) return null;
    Object.assign(rec, patch);
    this._save();
    return rec;
  }

  stats() {
    let pending = 0, opened = 0, completed = 0, expired = 0, closed = 0;
    for (const rec of this.map.values()) {
      if (rec.expiresAt < Date.now() && rec.state !== 'completed' && rec.state !== 'closed') rec.state = 'expired';
      if (rec.state === 'pending') pending++;
      else if (rec.state === 'opened') opened++;
      else if (rec.state === 'completed') completed++;
      else if (rec.state === 'closed') closed++;
      else expired++;
    }
    return { total: this.map.size, pending, opened, completed, closed, expired };
  }

  /** Delete tokens older than 7 days so the file does not grow forever. */
  prune(maxAgeMs = 7 * 24 * 3600_000) {
    const cutoff = Date.now() - maxAgeMs;
    let removed = 0;
    for (const [k, rec] of this.map) {
      if (rec.createdAt < cutoff) { this.map.delete(k); removed++; }
    }
    if (removed) this._save();
    return removed;
  }
}
