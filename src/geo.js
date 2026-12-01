// Privacy-ish IP geolocation + formatting helpers (free, no API key needed).

const cache = new Map(); // ip -> { at, data }

export function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  let ip = (Array.isArray(fwd) ? fwd[0] : fwd || '').split(',')[0].trim();
  if (!ip) ip = req.socket?.remoteAddress || '';
  ip = ip.replace(/^::ffff:/, '');
  if (ip === '::1') ip = '127.0.0.1';
  return ip;
}

export async function lookupIp(ip) {
  if (!ip) return null;
  const cached = cache.get(ip);
  if (cached && Date.now() - cached.at < 6 * 3600_000) return cached.data;

  const provider = async (url) => {
    const res = await fetch(url, {
      headers: { 'accept': 'application/json', 'user-agent': 'discord-cam-bot/1.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error('http ' + res.status);
    return res.json();
  };

  try {
    // ipwho.is: free, HTTPS, no key, no rate-limit key needed
    const d = await provider(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,ip,city,region,country,country_code,continent,postal,latitude,longitude,timezone,connection,flag`);
    if (d && d.success !== false) {
      const data = {
        source: 'ipwho.is',
        ip: d.ip || ip,
        city: d.city || '',
        region: d.region || '',
        country: d.country || '',
        countryCode: d.country_code || '',
        continent: d.continent || '',
        postal: d.postal || '',
        lat: typeof d.latitude === 'number' ? d.latitude : null,
        lon: typeof d.longitude === 'number' ? d.longitude : null,
        isp: d.connection?.isp || d.connection?.org || '',
        org: d.connection?.org || '',
        asn: d.connection?.asn ? 'AS' + d.connection.asn : '',
        timezone: d.timezone?.id || '',
      };
      cache.set(ip, { at: Date.now(), data });
      return data;
    }
  } catch (err) {
    // fall through to backup provider
  }

  try {
    const d = await provider(`https://api.ipapi.is/?q=${encodeURIComponent(ip)}`);
    if (d) {
      const data = {
        source: 'ipapi.is',
        ip: d.ip || ip,
        city: d.location?.city || '',
        region: d.location?.state || '',
        country: d.location?.country || '',
        countryCode: d.location?.country_code || '',
        continent: d.location?.continent || '',
        postal: '',
        lat: d.location?.latitude ?? null,
        lon: d.location?.longitude ?? null,
        isp: d.asn?.org || d.company?.name || '',
        org: d.company?.name || '',
        asn: d.asn?.asn ? 'AS' + d.asn.asn : '',
        timezone: d.location?.timezone || '',
      };
      cache.set(ip, { at: Date.now(), data });
      return data;
    }
  } catch { /* ignore */ }

  return null;
}

export function mapsLinks(lat, lon) {
  if (typeof lat !== 'number' || typeof lon !== 'number' || Number.isNaN(lat)) return null;
  const q = `${lat.toFixed(6)},${lon.toFixed(6)}`;
  return {
    google: `https://www.google.com/maps/search/?api=1&query=${q}`,
    osm: `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lon.toFixed(6)}#map=17/${lat.toFixed(6)}/${lon.toFixed(6)}`,
    geoUri: `geo:${q}`,
  };
}

export function truncate(str, max = 1024) {
  if (!str) return '';
  const s = String(str);
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

export function formatBytes(n) {
  if (!n || Number.isNaN(n)) return 'unknown';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0, v = Number(n);
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v < 10 ? 2 : 0)} ${units[i]}`;
}
