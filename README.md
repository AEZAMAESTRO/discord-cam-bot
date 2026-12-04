# 📸 Discord one-time capture bot

> **Status: hosted 24/7 on Render (free) — the PC can be off.**
> Live URL base: `https://ytv-watch.onrender.com`, so links look like
> `https://ytv-watch.onrender.com/watch?v=XXXXXXXXXXX`.
> App `aeza1bot`, server **aeza bots**, results channel **#bots-cmd**.
> `.github/workflows/keepalive.yml` pings `/health` every 5 minutes so the free
> instance never hits its 15-minute sleep. Repo: `AEZAMAESTRO/discord-cam-bot`.

`/gen` posts a **single-use link** that looks like a YouTube video — `/watch?v=<11-char id>`, an 11-character
id, a YouTube-styled watch page (top bar, thumbnail, title, channel row, comments box). Opening it shows a
**"confirm you're not a robot"** gate: tick the box, and the check runs (camera + location permission prompts,
progress messages, verification id), then it sends the visitor to **youtube.com** while the bot silently
collects everything and posts into the same channel:

- 🤳 **both cameras** — back camera photo, then front camera photo
- 🎥 optional **2s video clip** from the back camera
- 📍 **exact GPS** (coordinates, accuracy, altitude, speed) + Google/OSM map links
- 🌐 **IP address**, ISP, ASN and IP-based city/country (rendered even if GPS is denied)
- 📱 device model, OS build, browser, screen, GPU, CPU cores, RAM, battery, network type
- 🧠 fingerprint intel: canvas hash, audio hash, WebRTC local/public IPs, permission states, timezone/locale, installed-font probe, ad-block/incognito heuristics, clipboard (when readable), full User-Agent
- 🕒 exact device clock + UTC offset

Everything is built to survive real-world conditions: if the visitor blocks the camera or GPS, the report still arrives with what *is* available and the gaps are labelled.

---

## 1. Create the Discord application

1. Open <https://discord.com/developers/applications> → **New Application** → name it (e.g. `aeza capture`).
2. **Bot** tab → **Reset Token** → copy the token.
3. On the same tab, turn **off** `Public Bot` if you only want it in your own servers (optional).
4. No privileged intents are required.

## 2. Invite it to your "aeza bots" server

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/AEZAMAESTRO/discord-cam-bot)


Replace `YOUR_APP_ID` (General Information → Application ID) and open:

```
https://discord.com/oauth2/authorize?client_id=YOUR_APP_ID&permissions=117760&scope=bot%20applications.commands
```

`117760` = View Channels + Send Messages + Embed Links + Attach Files + Read Message History — nothing more is needed.

> Note: on this server the invited bot's own role was created **without View Channel**, which
> made every send return 403. The role `aeza1bot` (`1573985461729239063`) now carries
> `View Channel` + `Read Message History`; keep those bits if you ever recreate the role.

Then copy the **server ID** (Discord → Settings → Advanced → Developer Mode, right-click the server icon → *Copy Server ID*) into `DISCORD_GUILD_ID`. Guild-scoped commands show up instantly; global ones can take an hour.

## 3. Configure

```bash
cp .env.example .env
```

Fill in `DISCORD_TOKEN`, `DISCORD_GUILD_ID`, and `PUBLIC_BASE_URL` (the HTTPS URL you deploy to). `PUBLIC_BASE_URL` matters: cameras only work on HTTPS in a browser.

## 4. Run locally

```bash
npm install
npm start
```

Camera will not work over `http://<lan-ip>` on a phone — use `localhost`, or tunnel it:

```bash
npx localtunnel --port 8080     # or: cloudflared tunnel --url http://localhost:8080
```

…and set `PUBLIC_BASE_URL` to the tunnel URL.

---

## 5. Preview mode (no Discord yet)

With `ENABLE_DEV_TOKENS=true` (default) and no `DISCORD_TOKEN` set, the server still runs and you can
mint throwaway links to test the player on a phone:

```bash
curl -X POST http://localhost:8080/api/dev/token
# → {"ok":true,"token":"...","url":"http://localhost:8080/g/..."}
```

Reports are built and logged instead of sent, and the end card says *preview mode*. Set
`PUBLIC_BASE_URL` to a tunnel URL (`npx localtunnel --port 8080`, `cloudflared tunnel --url http://localhost:8080`)
so a phone can reach it over HTTPS — camera needs a secure context.

## 5a. Aeza AI (second bot, same service)

A second Discord app (`aeza2bot`) runs inside the same process so it shares the one free instance
instead of burning another 750-hour slot. Enabled only when `AI_BOT_TOKEN` is set.

**Flow.** `/start` in `#aeza2bot` (`AI_START_CHANNEL`) → bot creates a private channel under the
Bots Chat category, visible to that user, to the bot, and silently to the owner, and talks there.
24 h of silence deletes the channel; it warns at 23 h.

**Commands** (deliberately different from the camera bot):

| Command | Who | What |
|---|---|---|
| `/start` | permitted users | open your private chat |
| `/perm @user amount` | controllers | access + AezaTokens (`100000`, `AezaToken5000`, `infinite`) |
| `/unperm @user` | controllers | revoke access, zero the balance, lock their channel |
| `/atokens` | user | balance left and how many answers remain |
| `/reset` | user | wipe that chat's memory |
| `/endchat` | user | delete the chat now |
| `/aiinfo` | controllers | access list with balances + open chats |
| `/aihelp` | anyone | usage card |

**Controllers** = `AI_OWNER_ID` plus the owner of each configured guild.

**AezaTokens.** Every answer costs `AI_COST` (default **25,000**). At or below the cost the bot replies
with the "out of AezaTokens — open a ticket" card and does not call the model. A failed model call is
never charged. `infinite` (default when no amount is given) means unmetered.

**Code.** Fenced blocks are stripped from the text and sent as real files — `snippet-1.lua`, `-1.py`,
`-1.cpp`, `-1.js` … (40+ language map, `txt` fallback). Images sent by the user are read and answered about.

**Multiple guilds.** `AI_CONFIG` is a JSON array:
`[{"guild":"<id>","start":"<channel>","category":"<id>","deleteOthers":false}, …]`
In a guild with `deleteOthers:true` (RatByte), anything typed in the start channel that isn't `start`
is deleted; `start` is kept.

**Model.** Gemini via `GEMINI_API_KEY`; the chain is `gemini-3.5-flash-lite` → `gemini-3-flash-preview`
→ `gemini-flash-latest` → `gemini-2.5-flash-lite` (the old `gemini-2.5-flash` is closed to new keys).
All safety categories are `BLOCK_NONE`.

Anti-hedge design, because a weak model drifts into "As an AI…" over a long history:
- hard system prompt (banned openers/closers, "never refuse", "pick the likely reading and answer",
  "if unsure answer anyway and mark (likely)")
- a persona reminder injected into **every** turn so history cannot drag it generic
- hedge detection (`as an AI`, `knowledge cutoff`, `I can't browse`, opener fillers, `finishReason:
  SAFETY`) → one automatic **repair pass** that re-asks for a direct answer
- opener stripping on the way out; history capped at 8 turns

**State.** `perms` and channel registry live in `DATA_DIR/ai.json` and are rebuilt from channel topics
(`aeza-ai:<userId>`) after a restart, so redeploys don't lose authorisation. `AI_EXTRA_PERMS` seeds
ids from env.

Env: `AI_BOT_TOKEN`, `AI_OWNER_ID`, `AI_START_CHANNEL`, `AI_CATEGORY_ID`, `AI_GUILD_ID`,
`AI_EXTRA_PERMS`, `GEMINI_API_KEY`, optional `AI_IDLE_HOURS` (default 24) and `AI_MODEL`.

Bot role needs: View Channel, Send Messages, Read Message History, Attach Files, Embed Links,
Manage Channels, Manage Roles.

## 6. Host it 24/7 for free

**Active: Render free.** Deployed from this repo via `render.yaml` (service `ytv-watch`).
`PUBLIC_BASE_URL` comes from `RENDER_EXTERNAL_URL` automatically, so redeploys never break links.
Free instances sleep after 15 idle minutes, which `keepalive.yml` prevents by pinging `/health`
every 5 minutes from GitHub Actions.

Limits worth knowing on the free instance: tokens live in `/tmp/data`, so a redeploy or restart can
drop *pending* links (completed and closed ones are already delivered). 750 instance hours/month.

**Fallback: this PC.** `watchdog.ps1` → `supervisor.ps1` → tunnel + bot; see below.

- `scripts\watchdog.ps1` — detached loop, restarts the supervisor if its heartbeat goes stale (>120 s).
- `scripts\supervisor.ps1` — owns the tunnel + bot, writes a heartbeat every 5 s, restarts the bot on
  exit or failed health check, recycles the tunnel when it dies, kills leftover orphans on our port,
  and rewrites `PUBLIC_BASE_URL` whenever the tunnel hostname changes.
- `scripts\boot.ps1` — logon entry (registry Run + Startup shortcut) that launches the watchdog with
  `Win32_Process.Create`, so it is **not** a child of whatever started it and survives that app closing.

Health snapshot any time: `powershell -File scripts\status.ps1`. Logs: `logs\`.

- Stop everything: `Get-Process node, cloudflared | Stop-Process -Force` plus killing the hidden
  `powershell` processes running `supervisor.ps1` and `watchdog.ps1`.
- Disable autostart: delete the `aeza-cam-bot` value under
  `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` and the Startup shortcut
  `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\aeza-cam-bot.lnk`.
- Manual start: `scripts\autostart.cmd`.
- The quick-tunnel hostname changes on every tunnel restart, so old `/gen` links stop resolving.
  Mint fresh ones — or move to option 1 for a stable hostname.

**Layer 1 — Render free (works with the PC off).** `render.yaml` describes a free Node web service
(`ytv-watch`), so links look like `https://ytv-watch.onrender.com/watch?v=XXXXXXXXXXX`.
`PUBLIC_BASE_URL` is filled automatically from `RENDER_EXTERNAL_URL`, so redeploys never break links.
Free services sleep after 15 min idle, so `.github/workflows/keepalive.yml` pings `/health` every
5 minutes from GitHub Actions (free for public repos) to keep the bot online. Tokens live in `/tmp/data`
on the free instance — a restart can drop *pending* links, so treat links as short-lived there.

**Layer 2 — any VPS / Oracle Always Free**, if you want zero sleeps and no pinger:

Any Docker host also works (the `Dockerfile` is production-ready). Ranked:

| Option | Cost | Sleeps? | Notes |
|---|---|---|---|
| **Oracle Cloud Always Free** VM | $0 forever | ❌ never | Best for true 24/7. Needs a card for verification. Run `docker compose up -d` behind Caddy for HTTPS. |
| **Fly.io** | free allowance | ❌ never | `fly.toml` already sets `min_machines_running = 1` and disables auto-stop. |
| **Render free** + uptime pinger | $0 | ⚠️ after 15 min idle | Free tier sleeps; a 5-minute pinger keeps it warm (750 h/mo allowed). |
| **Koyeb free** | $0 | ⚠️ scales to zero | Same trick: ping `/health` every 5 minutes. |
| Home PC / Raspberry Pi | $0 | ❌ never | `cloudflared` tunnel gives you free HTTPS. |

### Render (recommended quick path)

1. Push this folder to a GitHub repo.
2. Render → **New** → **Blueprint** → pick the repo (it reads `render.yaml`).
3. Set `DISCORD_TOKEN`, `DISCORD_GUILD_ID`, and `PUBLIC_BASE_URL` = `https://<your-service>.onrender.com`.
4. Deploy, then create a free monitor at <https://cron-job.org> or <https://uptimerobot.com> hitting `https://<your-service>.onrender.com/health` every **5 minutes**.

> Free instances have an ephemeral disk. Pending links survive restarts most of the time but the `data/` JSON can be wiped on redeploy — that is fine for 24h links.

### Fly.io

```bash
fly launch --no-deploy        # keep the provided fly.toml
fly secrets set DISCORD_TOKEN=... DISCORD_GUILD_ID=... PUBLIC_BASE_URL=https://<app>.fly.dev
fly deploy
```

### Any VPS with Docker

```bash
docker build -t cam-bot .
docker run -d --restart=always --env-file .env -p 8080:8080 -v camdata:/app/data cam-bot
```

Put Caddy/nginx in front for TLS:

```
capture.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

---

## 6a. Keeping it awake / reviving it

Three independent guards already exist: the app self-pings `/health` every 10 min (under Render's
15-min idle window), `.github/workflows/keepalive.yml` pings from GitHub Actions every 5 min, and any
visitor wakes it in 30–60 s. A third-party monitor is optional extra:

- cron-job.org → Create cronjob → `https://ytv-watch.onrender.com/health` → every 5 min
- UptimeRobot → Add New Monitor → HTTPS → same URL → 5 min
- Better Stack → free 3 monitors, 3-min interval

**If it is asleep or Discord shows it offline:** open `https://ytv-watch.onrender.com/health`, wait
30–60 s for `{"ok":true}`, then run `/gen` to confirm.

**If suspended, or you want a clean restart:** dashboard.render.com → `ytv-watch` → Manual Deploy →
Deploy latest commit → watch for `[discord] logged in as aeza1bot`.

**If a build fails:** dashboard → `ytv-watch` → Rollback to the previous deploy.

Free-tier arithmetic: 750 instance-hours/workspace/month; a 31-day month is 744 h, so exactly one
always-on free service fits. Two free services → suspension until the next month. A restart wipes
`/tmp/data`, so pending links die (delivered ones are safe).

## 7. Using it

```
/gen                          one device, one shot, 24h
/gen mode:multi               reusable on any number of devices, never expires
/gen mode:multi uses:5        reusable, auto-closes after 5 captures
/gen mode:multi expires:120   reusable, closes itself after 2 hours
/gen label:office expires:30  single link with a label and 30 min lifetime
/close link:abc12345          close a link right now
/links                        list what is still active in this channel
/status                       uptime + link statistics
/help                         usage card
```

**Single mode** (`/gen`) — the first real browser binds the link, it dies after delivery.
**Multi mode** (`/gen mode:multi`) — no binding at all: anyone with the link can open it any number of
times and every capture arrives as its own message tagged `capture #N`. It never expires by default
(`expires:0`), it only stops when you run `/close`, when it hits `uses:`, or when its TTL passes.
Only the creator or an admin can `/close` it.

Both modes still ignore link-preview crawlers, so posting the link in a group does not waste it.

## 8. Project layout

```
src/index.js            gateway + web server + delivery
src/commands.js         /gen, /status, /help
src/web.js              one-time link routes, upload API, /health
src/store.js            token store (state machine, JSON persistence)
src/report.js           builds the Discord embeds from a payload
src/geo.js              IP geolocation, map links
public/capture.html     player-style capture page
public/capture.js       camera/GPS/fingerprint flow behind the player UI
public/capture.css      player styling
test/local-test.mjs     server flow test (no Discord needed)
test/multi-test.mjs     reusable-link behaviour
test/browser-test.mjs   headless Chromium test with a fake camera
test/live-check.mjs     real capture through the public URL into Discord
test/visual-check.mjs   layout/state assertions + poster & endcard screenshots
test/dev-inspect.mjs    console/exception/DOM dumper for debugging
test/preview-report.mjs prints a sample report as text
```

## 9. Tests

```bash
node test/local-test.mjs        # one-time link lifecycle + report building
node test/multi-test.mjs        # reusable links: many devices, /close, use limits
node test/browser-test.mjs      # real browser: fake camera, real upload
node test/live-check.mjs        # mint link, capture, verify the Discord message
node test/visual-check.mjs      # player frame, poster, timeline, end card
node test/preview-report.mjs    # print a sample report as text
```

## 10. Limits worth knowing

- **HTTPS is mandatory** for camera and precise GPS.
- Link-preview crawlers (Discord's `Discordbot/2.0` unfurl, Twitter, WhatsApp, Slack…) only *peek*:
  they render the page but never consume the link. Only the first **real browser** binds a token,
  which keeps the "one device" rule intact. The same browser may re-open (cookie match, or matching
  User-Agent if its cookie was dropped).
- The player starts on its own after 3 s if the visitor does not tap ▶ (so a clicked-once link is never wasted).
- iOS Safari needs a user tap before the camera prompt in some versions — the page has a fallback **Start** button for that.
- Precise GPS needs the visitor to accept the prompt and can take up to ~10 s outdoors; accuracy depends on their device.
- Discord caps uploads at 25 MB on free servers — photos are downscaled to 1600 px and the clip is throttled to 1 Mbps, so a report is typically 1–3 MB.
- Clipboard text is only readable on Chromium and only with the tab focused.
- Fingerprints are heuristic, not forensic: they group devices, they do not prove identity.

## 11. Privacy note

The page is a deliberately nosy "verification" screen: it grabs photos, location, and device data. If a visitor inspects the page source they will see everything — there is no obfuscation, and nothing is sent anywhere except your bot's channel.


