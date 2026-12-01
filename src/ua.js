// User-agent sniffing for link-preview crawlers.
// Discord (and every other unfurler) fetches a posted URL immediately; those
// fetches must not consume the one-time link.

const BOT_RE = new RegExp([
  'discordbot', 'twitterbot', 'facebookexternalhit', 'telegrambot', 'whatsapp',
  'slackbot', 'slack-imgproxy', 'skypeuripreview', 'embedly', 'iframely',
  'googlebot', 'bingbot', 'applebot', 'linkedinbot', 'pinterest', 'redditbot',
  'mastodon', 'vkshare', 'outbrain', 'quora link preview', 'w3c_validator',
  'headlesschrome', 'phantomjs', 'curl/', 'wget/', 'python-requests',
  'playwright', 'puppeteer',
].join('|'), 'i');

export function isBotUA(ua) {
  if (!ua) return false;
  return BOT_RE.test(ua);
}
