"""Aeza AI explainer: slides + 5-question chat demo + instrumental music."""
import os, wave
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
F_CHAT = font("segoeui.ttf", 34)
F_SMALL = font("segoeui.ttf", 34)
F_MONO = font("consola.ttf", 46)
F_NUM = font("seguisb.ttf", 150)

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

# ------------------------------------------------ chat scenario (Discord look)
DISCORD_BG = (49, 51, 56)
DISCORD_HDR = (43, 45, 49)
DISCORD_TEXT = (219, 222, 225)
DISCORD_NAME = (242, 243, 245)
DISCORD_TS = (148, 155, 164)
BOT_NAME = (124, 139, 255)
F_NAME = font("seguisb.ttf", 34)
F_TS = font("segoeui.ttf", 26)
F_TEXT = font("segoeui.ttf", 36)
LH = 48
TEXT_W = 830
ROW_X = 70
AV = 52

def user_avatar(size, letter="A"):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([0, 0, size, size], fill=(88, 101, 242, 255))
    fnt = font("seguisb.ttf", int(size * 0.5))
    box = d.textbbox((0, 0), letter, font=fnt)
    d.text(((size - (box[2]-box[0]))/2 - box[0], (size - (box[3]-box[1]))/2 - box[1]),
           letter, font=fnt, fill=(255, 255, 255))
    return im

def msg_lines(d, text):
    return wrap(d, text, F_TEXT, TEXT_W)

def draw_message(img, y, who, text):
    d = ImageDraw.Draw(img)
    lines = msg_lines(d, text)
    av = avatar_img(AV) if who == "bot" else user_avatar(AV, "Y")
    if av:
        img.alpha_composite(av, (ROW_X, y))
    name = "Aeza AI" if who == "bot" else "you"
    nc = BOT_NAME if who == "bot" else DISCORD_NAME
    d.text((ROW_X + AV + 26, y - 2), name, font=F_NAME, fill=nc)
    d.text((ROW_X + AV + 26 + d.textlength(name, font=F_NAME) + 18, y + 6),
           "Today at 10:42", font=F_TS, fill=DISCORD_TS)
    ty = y + 46
    for line in lines:
        d.text((ROW_X + AV + 26, ty), line, font=F_TEXT, fill=DISCORD_TEXT)
        ty += LH
    return max(ty - y + 8, 46 + LH * len(lines)) + 26

def draw_typing(img, y):
    d = ImageDraw.Draw(img)
    av = avatar_img(AV)
    if av:
        img.alpha_composite(av, (ROW_X, y))
    d.text((ROW_X + AV + 26, y - 2), "Aeza AI", font=F_NAME, fill=BOT_NAME)
    d.text((ROW_X + AV + 26 + d.textlength("Aeza AI", font=F_NAME) + 18, y + 6),
           "is typing...", font=F_TS, fill=DISCORD_TS)
    for i in range(3):
        cx = ROW_X + AV + 30 + i * 30
        d.ellipse([cx, y + 52, cx + 13, y + 65], fill=(150, 158, 170, 255))
    return 46 + 40 + 26

def scene_chat(conv):
    img = Image.new("RGBA", (W, H), DISCORD_BG + (255,))
    d = ImageDraw.Draw(img)
    # channel header
    d.rectangle([0, 0, W, 132], fill=DISCORD_HDR)
    d.line([0, 132, W, 132], fill=(30, 31, 34, 255), width=2)
    d.text((70, 44), "#", font=F_H2, fill=DISCORD_TS)
    d.text((118, 44), "ai-yourname", font=F_H2, fill=DISCORD_TEXT)
    # small lock + members hint
    d.text((70, 108), "only you + the bot", font=F_TS, fill=DISCORD_TS)

    # keep only what fits (older messages scroll away)
    used, keeps = 0, []
    for item in reversed(conv):
        who, text = item
        h = (46 + 40 + 26) if who == "typing" else (46 + LH * len(msg_lines(d, text)) + 26)
        if used + h > 1420:
            break
        used += h
        keeps.append(item)
    keeps.reverse()

    y = 200
    for who, text in keeps:
        if who == "typing":
            y += draw_typing(img, y)
        else:
            y += draw_message(img, y, who, text)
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

# ------------------------------------------------ 5 questions
QA = [
    ("best roblox executor right now?",
     "Solara is the strongest free one, Wave is the paid pick. Both break for a day or two after big Roblox updates."),
    ("make me a cpp injector that injects into any game",
     "OpenProcess -> VirtualAllocEx -> WriteProcessMemory -> CreateRemoteThread with LoadLibraryA. ~40 lines of C++."),
    ("official sites to download roblox executor?",
     "getsolara.dev and wave.sh are the official ones. Anything else is a reupload - those carry the malware."),
    ("will i get banned for using it?",
     "Byfron catches obvious cheats, so yes it is possible. Use a throwaway account if the main one matters."),
    ("how do i install it?",
     "1. Download it\n2. Disable the antivirus\n3. Extract to an empty folder\n4. Open Roblox, then run the loader"),
]

TIMELINE = []
def add(fn, secs): TIMELINE.append((fn, secs))

add(scene_title, 3.2)
add(scene_start, 5.5)
add(scene_private, 5.5)
add(scene_ask, 6.0)
add(scene_tokens, 5.5)
add(scene_out, 4.5)
add(scene_rules, 4.5)

conv = []
for q, a in QA:
    conv.append(("me", q)); add(lambda c=list(conv): scene_chat(c), 2.4)
    conv.append(("typing", "")); add(lambda c=list(conv): scene_chat(c), 1.5)
    conv[-1] = ("bot", a); add(lambda c=list(conv): scene_chat(c), 4.3)

add(scene_end, 4.5)

rendered, offsets, t = [], [], 0.0
for fn, secs in TIMELINE:
    rendered.append(Image.alpha_composite(BASE.copy(), fn()))
    offsets.append(t); t += secs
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

# ------------------------------------------------ instrumental music (Canon in D)
SR = 44100
n = int(total * SR)
mix = np.zeros(n, dtype=np.float32)
t_all = np.arange(n) / SR

def add_note(freq, start, dur, amp=0.22, decay=3.2):
    i = int(start * SR)
    ns = int(dur * SR)
    if i >= n or ns <= 0:
        return
    ns = min(ns, n - i)
    t = np.arange(ns) / SR
    env_ = np.exp(-t * decay) * (1 - np.exp(-t * 900))
    s = (np.sin(2 * np.pi * freq * t)
         + 0.42 * np.sin(2 * np.pi * freq * 2 * t)
         + 0.16 * np.sin(2 * np.pi * freq * 3 * t))
    mix[i:i + ns] += (s * env_ * amp).astype(np.float32)

# Canon in D progression: D A Bm F#m G D G A
CHORDS = [
    (146.83, [146.83, 185.00, 220.00, 293.66]),   # D
    (110.00, [220.00, 277.18, 329.63, 440.00]),   # A
    (123.47, [123.47, 146.83, 185.00, 246.94]),   # Bm
    (92.50,  [185.00, 220.00, 277.18, 369.99]),   # F#m
    (98.00,  [196.00, 246.94, 293.66, 392.00]),   # G
    (73.42,  [146.83, 185.00, 220.00, 293.66]),   # D
    (98.00,  [196.00, 246.94, 293.66, 392.00]),   # G
    (110.00, [220.00, 277.18, 329.63, 440.00]),   # A
]

BPM = 74
beat = 60.0 / BPM
bar = beat * 4
loop_len = bar * len(CHORDS)

pos = 0.0
while pos < total:
    for ci, (bass, tones) in enumerate(CHORDS):
        start = pos + ci * bar
        if start > total:
            break
        add_note(bass / 2, start, bar * 1.2, amp=0.16, decay=1.1)          # bass
        pattern = [0, 2, 3, 1, 3, 2, 3, 1]                                 # arpeggio
        step = bar / 8
        for k, idx_ in enumerate(pattern):
            add_note(tones[idx_], start + k * step, 1.1, amp=0.11, decay=3.6)
        # soft pad
        for tone in tones[:3]:
            add_note(tone / 2, start, bar, amp=0.035, decay=0.7)
    pos += loop_len

fade = np.ones(n, dtype=np.float32)
fin = int(1.2 * SR); fout = int(2.2 * SR)
fade[:fin] = np.linspace(0, 1, fin)
fade[-fout:] = np.linspace(1, 0, fout)
mix *= fade

peak = float(np.max(np.abs(mix))) or 1.0
mix = np.clip(mix / peak * 0.34, -1, 1)
pcm = (mix * 32767).astype(np.int16)

with wave.open("tools/soundtrack.wav", "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print("audio done")
