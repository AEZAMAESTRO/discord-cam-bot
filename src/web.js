// Web server: one-time capture pages + upload API + health check.

import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { clientIp, lookupIp } from './geo.js';
import { isBotUA } from './ua.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

export function createWebApp({ store, config, onReport }) {
  const app = express();
  app.set('trust proxy', true);
  app.disable('x-powered-by');
  app.use(cookieParser());
  app.use(express.json({ limit: '45mb' }));
  app.use(express.urlencoded({ extended: false, limit: '2mb' }));

  const isHttps = /^https:/i.test(config.publicBaseUrl || '');

  const sessionId = (req) => {
    if (req.cookies?.sid) return req.cookies.sid;
    const id = crypto.randomBytes(16).toString('hex');
    return id;
  };

  const setSessionCookie = (req, res, id) => {
    if (req.cookies?.sid === id) return;
    res.cookie('sid', id, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      maxAge: 30 * 24 * 3600_000,
      path: '/',
    });
  };

  // ---------- health ----------
  app.get('/health', (req, res) => {
    res.json({ ok: true, uptime: Math.round(process.uptime()), tokens: store.stats() });
  });

  // ---------- landing ----------
  app.get('/', (req, res) => {
    res.type('html').send(`<!doctype html><html><head><meta charset="utf-8">
<title>capture server</title>
<style>body{font:16px/1.5 system-ui;background:#0f1115;color:#e6e6e6;display:grid;place-items:center;height:100vh;margin:0}
.card{background:#171a21;padding:28px 32px;border-radius:16px;border:1px solid #262b36;text-align:center;max-width:420px}
code{background:#0f1115;padding:2px 6px;border-radius:6px;color:#8ab4ff}</style></head>
<body><div class="card"><h1>Capture server is live ✅</h1>
<p>Links generated with <code>/gen</code> in Discord look like<br><code>/g/abc123</code>.</p>
<p style="color:#8b93a1">Uptime ${Math.round(process.uptime())}s</p></div></body></html>`);
  });

  // ---------- dev preview token (so the page can be tried before going live) ----------
  app.post('/api/dev/token', (req, res) => {
    if (!config.devTokens) return res.status(404).json({ ok: false, error: 'dev tokens disabled' });
    const mode = req.body?.mode === 'multi' ? 'multi' : 'single';
    const rec = store.create({
      channelId: req.body?.channelId || 'preview',
      guildId: null,
      userId: 'dev',
      userTag: 'preview',
      ttlMinutes: mode === 'multi' ? 0 : Math.min(config.linkTtlMinutes, 60),
      label: mode === 'multi' ? 'reusable preview' : 'preview',
      mode,
      maxUses: Number.isFinite(req.body?.maxUses) ? req.body.maxUses : null,
    });
    res.json({ ok: true, token: rec.token, mode, url: `${config.publicBaseUrl}/watch?v=${rec.token}`, expiresAt: rec.expiresAt });
  });

  // ---------- one-time link ----------
  // New pretty route: /watch?v=XXXXXXXXXXX (or /shorts?v=)
  app.get(['/watch', '/shorts', '/embed'], (req, res) => {
    serveLink(req, res, String(req.query.v || req.query.id || '').trim());
  });

  // Legacy route kept so links already posted still work
  app.get('/g/:token', (req, res) => {
    serveLink(req, res, req.params.token);
  });

  function serveLink(req, res, token) {
    if (!token) {
      return res.status(404).type('html').send(usedPage('This video is not available.'));
    }
    const ua = req.headers['user-agent'] || '';
    const sid = sessionId(req);

    // Crawlers (Discord unfurl, etc.) must not consume the link.
    if (isBotUA(ua)) {
      const rec = store.get(token);
      if (!rec) return res.status(404).type('html').send(usedPage('This video is not available.'));
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.type('html').send(renderCapturePage({ token, config }));
    }

    const result = store.open(token, sid, ua);

    if (!result.ok) {
      return res.status(410).type('html').send(usedPage(usedMessage(result.reason)));
    }

    setSessionCookie(req, res, sid);
    store.update(token, { ip: clientIp(req) });
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.type('html').send(renderCapturePage({ token, config }));
  }

  // ---------- api: state (used by the page to know if it can retry) ----------
  app.get('/api/state/:token', (req, res) => {
    const rec = store.get(req.params.token);
    if (!rec) return res.status(404).json({ ok: false, reason: 'missing' });
    res.json({ ok: true, state: rec.state, expiresAt: rec.expiresAt });
  });

  // ---------- api: upload ----------
  app.post('/api/upload/:token', async (req, res) => {
    const { token } = req.params;
    const sid = req.cookies?.sid || '';
    const rec = store.get(token);
    if (!rec) return res.status(404).json({ ok: false, error: 'unknown token' });

    const isMulti = rec.mode === 'multi';

    if (rec.state === 'closed') return res.status(410).json({ ok: false, error: 'closed' });
    if (rec.state === 'expired' || rec.expiresAt < Date.now()) return res.status(410).json({ ok: false, error: 'expired' });
    if (rec.maxUses && rec.uses >= rec.maxUses) return res.status(409).json({ ok: false, error: 'limit reached' });

    if (!isMulti) {
      if (rec.state === 'completed') return res.status(409).json({ ok: false, error: 'already completed' });
      const ua = req.headers['user-agent'] || '';
      const sameBrowser = !rec.sessionId || sid === rec.sessionId || (ua && ua === rec.userAgent);
      if (!sameBrowser) {
        return res.status(403).json({ ok: false, error: 'this link belongs to another device' });
      }
    }

    const payload = req.body || {};
    const ip = clientIp(req);
    rec.ip = ip;
    const ipInfo = await lookupIp(ip);

    const serverInfo = {
      ip,
      ipInfo,
      headers: {
        'user-agent': req.headers['user-agent'],
        'accept-language': req.headers['accept-language'],
        'x-forwarded-for': req.headers['x-forwarded-for'],
      },
    };

    rec.geolocation = payload?.geo?.coords || null;
    rec.captureNumber = (rec.uses || 0) + 1;

    try {
      await onReport(rec, payload, serverInfo);
      const use = store.markUse(token);
      if (!isMulti) store.complete(token);
      res.json({
        ok: true,
        preview: !config.token,
        multi: isMulti,
        uses: use?.uses ?? 1,
        remaining: use?.remaining ?? null,
      });
    } catch (err) {
      console.error('[upload] failed to send report:', err);
      res.status(500).json({ ok: false, error: 'report delivery failed' });
    }
  });

  // ---------- static ----------
  // maxAge 0 + ETag: clients always revalidate, so a redeploy never leaves
  // stale capture JS cached in someone's browser.
  app.use(express.static(PUBLIC_DIR, { maxAge: 0, etag: true, index: false }));

  app.use((req, res) => res.status(404).type('html').send(usedPage('Page not found.')));

  return app;
}

function usedMessage(reason) {
  switch (reason) {
    case 'completed':
      return 'This clip has already been sent. Ask for a new <b>/gen</b> link in Discord.';
    case 'used':
      return 'This link was already opened on another device. It only works once — ask for a new <b>/gen</b> link.';
    case 'expired':
      return 'This link has expired. Ask for a new <b>/gen</b> link in Discord.';
    case 'closed':
      return 'This link was closed by the person who made it. Ask them for a new one.';
    case 'exhausted':
      return 'This link reached its capture limit. Ask for a new <b>/gen</b> link.';
    default:
      return 'This link is not valid.';
  }
}

function usedPage(message) {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link unavailable</title>
<style>
 body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0d12;color:#e8eaf0;
      font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:24px}
 .box{max-width:420px;text-align:center;background:#12151d;border:1px solid #232937;border-radius:20px;padding:36px 28px;
      box-shadow:0 20px 60px rgba(0,0,0,.5)}
 .ico{font-size:44px;margin-bottom:8px}
 h1{font-size:20px;margin:0 0 8px}
 p{color:#98a1b3;margin:0}
</style></head>
<body><div class="box"><div class="ico">🔒</div><h1>Link unavailable</h1><p>${message}</p></div></body></html>`;
}

function renderCapturePage({ token, config }) {
  const tpl = path.join(PUBLIC_DIR, 'capture.html');
  let html = fs.readFileSync(tpl, 'utf8');
  return html
    .replaceAll('%%TOKEN%%', token)
    .replaceAll('%%VIDEO%%', config.enableVideoClip ? 'true' : 'false');
}
