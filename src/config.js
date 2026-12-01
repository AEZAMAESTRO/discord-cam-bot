// Config loading with sane defaults.

import 'dotenv/config';

function int(name, fallback) {
  const v = parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(v) ? v : fallback;
}
function bool(name, fallback) {
  const v = (process.env[name] ?? '').toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(v)) return true;
  if (['0', 'false', 'no', 'off'].includes(v)) return false;
  return fallback;
}

export function loadConfig() {
  const port = int('PORT', 8080);
  // On Render/Fly the public URL is provided by the platform, so links are
  // always correct even after a redeploy changes the hostname.
  const publicBaseUrl = (
    process.env.PUBLIC_BASE_URL
    || process.env.RENDER_EXTERNAL_URL
    || process.env.FLY_APP_NAME && `https://${process.env.FLY_APP_NAME}.fly.dev`
    || `http://localhost:${port}`
  ).replace(/\/+$/, '');

  return {
    token: process.env.DISCORD_TOKEN || '',
    guildId: (process.env.DISCORD_GUILD_ID || '').trim() || null,
    publicBaseUrl,
    port,
    linkTtlMinutes: Math.max(1, int('LINK_TTL_MINUTES', 1440)),
    genCooldownSeconds: Math.max(0, int('GEN_COOLDOWN_SECONDS', 10)),
    enableVideoClip: bool('ENABLE_VIDEO_CLIP', true),
    devTokens: bool('ENABLE_DEV_TOKENS', true),
    dataDir: process.env.DATA_DIR || './data',
    embedColor: process.env.EMBED_COLOR || '#5865F2',
  };
}
