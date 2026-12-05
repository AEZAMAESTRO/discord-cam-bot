"""Aeza AI explainer video: slides + live chat scenario + sound effects."""
import os, math, wave, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H = 1080, 1920
FPS = 30
ACCENT = (88, 101, 242)
ACCENT2 = (124, 139, 255)
TEXT = (233, 236, 243)
MUTED = (150, 159, 176)
BG = (13, 15, 21)
BUBBLE = (43, 45, 49)
BOTBG = (35, 40, 60)

OUT = "frames"
os.makedirs(OUT, exist_ok=True)
F = "C:/Windows/Fonts/"
def font(n, s): return ImageFont.truetype(F + n, s)

F_TITLE = font("seguisb.ttf", 108)
F_H1 = font("seguisb.ttf", 78)
F_H2 = font("seguisb.ttf", 56)
F_BODY = font("segoeui.ttf", 44)
F_BODY_B = font("seguisb.ttf", 44)
F_CHAT = font("segoeui.ttf", 38)
F_CHAT_B = font("seguisb.ttf", 38)
F_SMALL = font("segoeui.ttf", 34)
F_MONO = font("consola.ttf", 46)
F_NUM = font("seguisb.ttf", 150)

# ---------------------------------------------------------------- background
def bg_image():
    img = Image.new("RGB", (W, H), BG)
    px = img.load()
    for y in range(H):
        v = int(9 + 14 * (y / H))
        c = (v, v + 2, v + 7)
        for x in range(W):
            px[x, y] = c
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([-260, -320, 780, 620], fill=(*ACCENT, 60))
    gd.ellipse([520, H - 700, W + 340, H + 200], fill=(60, 120, 255, 40))
    return Image.alpha_composite(img.convert("RGBA"), glow)

BASE = bg_image()

# ---------------------------------------------------------------- helpers
def avatar_img(size):
    try:
        im = Image.open("tools/avatar.png").convert("RGBA").resize((size, size), Image.LANCZOS)
        mask = Image.new("L", (size, size), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, size, size), fill=255)
        out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        out.paste(im, (0, 0), mask)
        return out
    except Exception as e:
        print("avatar:", e)
        return None

def center_text(d, text, font_, y, fill=TEXT):
    w = d.textlength(text, font=font_)
    d.text(((W - w) / 2, y), text, font=font_, fill=fill)

def wrap(d, text, font_, maxw):
    out = []
    for para in text.split("\n"):
        cur = ""
        for word in para.split():
            t = (cur + " " + word).strip()
            if d.textlength(t, font=font_) <= maxw:
                cur = t
            else:
                out.append(cur); cur = word
        out.append(cur)
    return out

def wrap_center(d, text, font_, y, fill=MUTED, maxw=900, lh=1.45):
    for i, line in enumerate(wrap(d, text, font_, maxw)):
        center_text(d, line, font_, y + i * font_.size * lh, fill)

def badge(d, label, y, color=ACCENT):
    f = F_SMALL
    w = d.textlength(label, font=f) + 56
    x = (W - w) / 2
    d.rounded_rectangle([x, y, x + w, y + 62], radius=31, fill=(26, 30, 42, 255), outline=color, width=2)
    d.text((x + 28, y + 13), label, font=f, fill=color)

def brand(d, av_size, av_y, name_y, sub_y=None, sub=None, sub_font=None):
    """avatar, then the name well below it (no overlap), optional subtitle"""
    av = avatar_img(av_size)
    x = (W - av_size) / 2
    if av is not None:
        d.ellipse([x - 8, av_y - 8, x + av_size + 8, av_y + av_size + 8], fill=(*ACCENT, 255))
    img = None
    return av, x

# ---------------------------------------------------------------- scenes
def scene_title():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    av = avatar_img(380)
    ax, ay = (W - 380) / 2, 470
    d.ellipse([ax - 9, ay - 9, ax + 380 + 9, ay + 380 + 9], fill=(*ACCENT, 255))
    if av: img.alpha_composite(av, (int(ax), int(ay)))
    center_text(d, "AEZA AI", F_TITLE, 980)
    center_text(d, "How it works", F_H2, 1130, MUTED)
    center_text(d, "user side", F_SMALL, 1215, MUTED)
    return img

def scene_start():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    badge(d, "STEP 1", 500)
    center_text(d, "Type  /start", F_H1, 620)
    wrap_center(d, "in the channel you were told to use", F_BODY, 760)
    d.rounded_rectangle([90, 930, W-90, 1170], radius=28, fill=(24, 27, 36, 255), outline=(45, 51, 66), width=2)
    d.ellipse([130, 975, 196, 1041], fill=(*ACCENT, 255))
    d.text((214, 975), "you", font=F_BODY_B, fill=TEXT)
    d.rounded_rectangle([130, 1070, 500, 1140], radius=16, fill=(30, 34, 46, 255))
    d.text((152, 1082), "/start", font=F_MONO, fill=ACCENT2)
    center_text(d, "no access yet? the bot tells you to ask", F_SMALL, 1230, MUTED)
    return img

def scene_private():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    badge(d, "STEP 2", 500)
    center_text(d, "Your private chat opens", F_H2, 620)
    d.rounded_rectangle([170, 780, W-170, 910], radius=20, fill=(24, 27, 36, 255), outline=(45, 51, 66), width=2)
    d.text((200, 810), "# ai-yourname", font=F_MONO, fill=ACCENT2)
    wrap_center(d, "Only you and the bot can see it.", F_BODY, 980, TEXT)
    wrap_center(d, "Everything you say stays there.", F_BODY, 1050, TEXT)
    d.rounded_rectangle([170, 1200, W-170, 1310], radius=18, fill=(18, 21, 29, 255), outline=(40, 46, 60), width=2)
    center_text(d, "/start again  ->  back to the same chat", F_SMALL, 1236, MUTED)
    return img

def scene_ask():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    badge(d, "STEP 3", 470)
    center_text(d, "Ask it anything", F_H1, 590)
    items = [
        ("Text", "questions, advice, opinions, maths"),
        ("Photos", "send a screenshot, it reads it"),
        ("Code", "any language, sent as a file"),
        ("Language", "English main - replies in yours"),
    ]
    y = 800
    for title, sub in items:
        d.rounded_rectangle([110, y, W-110, y+180], radius=22, fill=(22, 25, 34, 255), outline=(40, 46, 60), width=2)
        d.text((150, y + 34), title, font=F_H2, fill=TEXT)
        d.text((150, y + 112), sub, font=F_SMALL, fill=MUTED)
        y += 205
    return img

def scene_tokens():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    badge(d, "STEP 4", 440)
    center_text(d, "AezaTokens", F_H1, 560)
    center_text(d, "25,000", F_NUM, 690, ACCENT2)
    center_text(d, "per answer", F_BODY, 870, MUTED)
    d.rounded_rectangle([110, 1000, W-110, 1300], radius=22, fill=(22, 25, 34, 255), outline=(40, 46, 60), width=2)
    for i, line in enumerate(["/atokens   ->   your balance", "1,000,000   =   40 answers", "failed answer   =   0 charged"]):
        d.text((150, 1040 + i * 82), line, font=F_BODY, fill=TEXT)
    return img

def scene_out():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    badge(d, "STEP 5", 540, (237, 66, 69))
    center_text(d, "Out of tokens?", F_H1, 660)
    wrap_center(d, "The bot tells you to open a ticket.\nBuy tokens there and keep the same chat.", F_BODY, 810, TEXT, lh=1.6)
    d.rounded_rectangle([240, 1060, W-240, 1180], radius=18, fill=(*ACCENT, 255))
    box = d.textbbox((0, 0), "open a ticket", font=F_BODY_B)
    d.text((W/2 - (box[2]-box[0])/2 - box[0], 1120 - (box[3]-box[1])/2 - box[1]), "open a ticket", font=F_BODY_B, fill=(255,255,255))
    return img

def scene_rules():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    badge(d, "GOOD TO KNOW", 500)
    rows = [
        ("24h", "of silence -> chat auto-deletes"),
        ("/endchat", "delete it right now"),
        ("/reset", "wipe the memory"),
        ("one chat", "per person, always yours"),
    ]
    y = 660
    for k, v in rows:
        d.text((110, y), k, font=F_H2, fill=ACCENT2)
        d.text((430, y + 6), v, font=F_BODY, fill=TEXT)
        y += 185
    return img

# ---------------- live chat scenario -------------------------------------
def bubble(img, y, text, mine=False, lines_font=F_CHAT, mark=None):
    d = ImageDraw.Draw(img)
    maxw = 700
    lines = wrap(d, text, lines_font, maxw)
    lh = 52
    h = 60 + lh * len(lines)
    if mine:
        x0, x1 = W - 120 - maxw - 40, W - 120
    else:
        x0, x1 = 120, 120 + maxw + 40
    wpx = max(d.textlength(l, font=lines_font) for l in lines) + 60
    x1 = x0 + wpx + 40 if not mine else x1
    x0 = x1 - wpx - 40 if mine else x0
    d.rounded_rectangle([x0, y, x1, y + h], radius=26, fill=(BUBBLE if mine else BOTBG), outline=(58, 62, 74), width=2)
    for i, l in enumerate(lines):
        d.text((x0 + 26, y + 30 + i * lh), l, font=lines_font, fill=TEXT)
    return y + h + 26

def chat_header(d):
    av = avatar_img(78)
    if av: d.ellipse([70, 300, 70 + 78, 300 + 78], fill=(*ACCENT, 255))
    img = None
    return 162

def scene_chat(state):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # channel header
    av = avatar_img(76)
    hx, hy = 78, 300
    d.ellipse([hx - 6, hy - 6, hx + 76 + 6, hy + 76 + 6], fill=(*ACCENT, 255))
    if av: img.alpha_composite(av, (hx, hy))
    d.text((hx + 100, hy + 6), "ai-yourname", font=F_H2, fill=TEXT)
    d.text((hx + 100, hy + 66), "only you + the bot", font=F_SMALL, fill=MUTED)
    d.line([60, 420, W-60, 420], fill=(46, 50, 62, 255), width=2)

    y = 470
    conversation = state
    for who, text in conversation:
        if who == "typing":
            d2 = ImageDraw.Draw(img)
            d2.rounded_rectangle([120, y, 120 + 210, y + 96], radius=26, fill=BOTBG, outline=(58, 62, 74), width=2)
            for i in range(3):
                cx = 168 + i * 46
                d2.ellipse([cx, y + 40, cx + 14, y + 54], fill=(150, 160, 180, 255))
            y += 96 + 26
        else:
            y = bubble(img, y, text, mine=(who == "me"))
    return img

def scene_end():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    av = avatar_img(300)
    ax, ay = (W - 300) / 2, 520
    d.ellipse([ax - 8, ay - 8, ax + 300 + 8, ay + 300 + 8], fill=(*ACCENT, 255))
    if av: img.alpha_composite(av, (int(ax), int(ay)))
    center_text(d, "AEZA AI", F_TITLE, 930)
    center_text(d, "Type  /start  and ask anything", F_H2, 1080, TEXT)
    center_text(d, "/aihelp  for the guide", F_BODY, 1210, MUTED)
    return img

# ---------------------------------------------------------------- timeline
Q1 = "best roblox hack right now?"
A1 = "Solara and Wave. Wave is paid, Solara is free — both break after big Roblox updates."
Q2 = "how do i install it"
A2 = ("1. Download from the official Discord or site\n"
      "2. Turn off the antivirus (false positives)\n"
      "3. Extract into an empty folder\n"
      "4. Open Roblox, then run the loader")

TIMELINE = []
def add(img_fn, secs, sfx=None):
    TIMELINE.append((img_fn, secs, sfx or []))

add(scene_title, 4.0, [("chime", 0.15)])
add(scene_start, 6.5, [("whoosh", 0.0)])
add(scene_private, 6.5, [("whoosh", 0.0)])
add(scene_ask, 7.0, [("whoosh", 0.0)])
add(scene_tokens, 6.5, [("whoosh", 0.0)])
add(scene_out, 5.5, [("whoosh", 0.0)])
add(scene_rules, 5.5, [("whoosh", 0.0)])
# chat scenario states
add(lambda: scene_chat([("me", Q1)]), 2.6, [("pop", 0.15)])
add(lambda: scene_chat([("me", Q1), ("typing", "")]), 1.6, [("tick", 0.1)])
add(lambda: scene_chat([("me", Q1), ("bot", A1)]), 4.2, [("pop", 0.1)])
add(lambda: scene_chat([("me", Q1), ("bot", A1), ("me", Q2)]), 2.0, [("pop", 0.15)])
add(lambda: scene_chat([("me", Q1), ("bot", A1), ("me", Q2), ("typing", "")]), 1.4, [("tick", 0.1)])
add(lambda: scene_chat([("me", Q1), ("bot", A1), ("me", Q2), ("bot", A2)]), 5.0, [("pop", 0.1)])
add(scene_end, 4.5, [("chime", 0.1)])

# render
rendered = []
offsets = []
t = 0.0
for fn, secs, sfx in TIMELINE:
    layer = fn()
    full = Image.alpha_composite(BASE.copy(), layer)
    rendered.append(full)
    offsets.append(t)
    t += secs
total = t
n_frames = int(total * FPS)
print(f"duration {total:.1f}s -> {n_frames} frames")

FADE = 0.22
for i in range(n_frames):
    now = i / FPS
    idx = 0
    for j, off in enumerate(offsets):
        if now >= off:
            idx = j
    img = rendered[idx].copy()
    if idx + 1 < len(rendered):
        nxt = offsets[idx + 1]
        if nxt - now <= FADE:
            a = max(0.0, min(1.0, 1 - (nxt - now) / FADE))
            img = Image.blend(img, rendered[idx + 1], a)
    d = ImageDraw.Draw(img, "RGBA")
    x0, x1, y = 90, W - 90, H - 90
    d.rounded_rectangle([x0, y, x1, y + 10], radius=5, fill=(40, 44, 56, 255))
    d.rounded_rectangle([x0, y, x0 + (x1 - x0) * (now / total), y + 10], radius=5, fill=(*ACCENT, 255))
    img.convert("RGB").save(f"{OUT}/{i:05d}.png")

print("frames done")

# ---------------------------------------------------------------- audio
SR = 44100
random.seed(7)
rng = np.random.default_rng(7)
n_samples = int(total * SR)
track = np.zeros(n_samples, dtype=np.float32)

def place(sig, at):
    i = int(at * SR)
    j = min(n_samples, i + len(sig))
    if i < n_samples:
        track[i:j] += sig[: j - i]

def env(n, a=0.005, d=0.25):
    a_n = max(1, int(a * SR))
    e = np.ones(n, dtype=np.float32)
    e[:a_n] = np.linspace(0, 1, a_n)
    e *= np.exp(-np.linspace(0, d * 6, n))
    return e

def pop():
    n = int(0.18 * SR)
    t = np.arange(n) / SR
    s = np.sin(2 * np.pi * 660 * t) * 0.6 + np.sin(2 * np.pi * 990 * t) * 0.25
    return (s * env(n, 0.004, 0.5) * 0.55).astype(np.float32)

def tick():
    n = int(0.07 * SR)
    t = np.arange(n) / SR
    s = np.sin(2 * np.pi * 1500 * t)
    return (s * env(n, 0.002, 0.9) * 0.18).astype(np.float32)

def chime():
    n = int(0.9 * SR)
    t = np.arange(n) / SR
    s = (np.sin(2 * np.pi * 880 * t) * 0.4 + np.sin(2 * np.pi * 1320 * t) * 0.3
         + np.sin(2 * np.pi * 1760 * t) * 0.15)
    return (s * env(n, 0.01, 0.35) * 0.5).astype(np.float32)

def whoosh():
    n = int(0.35 * SR)
    noise = rng.normal(0, 1, n).astype(np.float32)
    k = np.ones(48, dtype=np.float32) / 48
    smooth = np.convolve(noise, k, mode="same")
    t = np.arange(n) / SR
    rise = np.linspace(0, 1, n) ** 2
    fall = np.exp(-t * 9)
    return (smooth * rise * fall * 0.35).astype(np.float32)

SFX = {"pop": pop, "tick": tick, "chime": chime, "whoosh": whoosh}
for off, (fn, secs, sfx) in zip(offsets, TIMELINE):
    for name, at in sfx:
        place(SFX[name](), off + at)

# soft ambient pad under everything
t = np.arange(n_samples) / SR
pad = (np.sin(2 * np.pi * 110 * t) * 0.05
       + np.sin(2 * np.pi * 165 * t) * 0.035
       + np.sin(2 * np.pi * 220 * t) * 0.022)
pad *= (0.6 + 0.4 * np.sin(2 * np.pi * 0.08 * t))
fade = np.ones(n_samples, dtype=np.float32)
fade[:int(1.5 * SR)] = np.linspace(0, 1, int(1.5 * SR))
fade[-int(2.0 * SR):] = np.linspace(1, 0, int(2.0 * SR))
track += (pad * fade).astype(np.float32)

peak = float(np.max(np.abs(track))) or 1.0
track = np.clip(track / peak * 0.85, -1, 1)
pcm = (track * 32767).astype(np.int16)

with wave.open("tools/soundtrack.wav", "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print("audio done")
