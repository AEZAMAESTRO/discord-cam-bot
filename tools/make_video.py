"""Aeza AI explainer: slides + 5-question Discord demo + instrumental music."""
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

OUT = "frames"
os.makedirs(OUT, exist_ok=True)
F = "C:/Windows/Fonts/"
def font(n, s): return ImageFont.truetype(F + n, s)

F_TITLE = font("seguisb.ttf", 108)
F_H1 = font("seguisb.ttf", 78)
F_H2 = font("seguisb.ttf", 56)
F_BODY = font("segoeui.ttf", 44)
F_BODY_B = font("seguisb.ttf", 44)
F_SMALL = font("segoeui.ttf", 34)
F_MONO = font("consola.ttf", 46)
F_NUM = font("seguisb.ttf", 150)

# ---- discord chat metrics
D_BG = (49, 51, 56)
D_HDR = (43, 45, 49)
D_TEXT = (219, 222, 225)
D_NAME = (242, 243, 245)
D_TS = (148, 155, 164)
BOT_NAME = (124, 139, 255)
F_NAME = font("seguisb.ttf", 32)
F_TS = font("segoeui.ttf", 24)
F_TEXT = font("segoeui.ttf", 32)
F_CODE = font("consola.ttf", 24)
F_FILE = font("seguisb.ttf", 30)
LH = 40
TEXT_W = 850
ROW_X = 64
AV = 46

def bg_image():
    img = Image.new("RGB", (W, H), BG)
    px = img.load()
    for y in range(H):
        v = int(9 + 14 * (y / H)); c = (v, v + 2, v + 7)
        for x in range(W): px[x, y] = c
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
        print("avatar:", e); return None

AVATAR = avatar_img(AV)

def user_avatar(size, letter="Y"):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([0, 0, size, size], fill=(88, 101, 242, 255))
    fnt = font("seguisb.ttf", int(size * 0.52))
    b = d.textbbox((0, 0), letter, font=fnt)
    d.text(((size - (b[2] - b[0])) / 2 - b[0], (size - (b[3] - b[1])) / 2 - b[1]),
           letter, font=fnt, fill=(255, 255, 255))
    return im

USER_AV = user_avatar(AV)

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

# ---------------------------------------------------------------- slides
def scene_title():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    av = avatar_img(380); ax, ay = (W - 380) / 2, 470
    d.ellipse([ax - 9, ay - 9, ax + 380 + 9, ay + 380 + 9], fill=(*ACCENT, 255))
    if av: img.alpha_composite(av, (int(ax), int(ay)))
    center_text(d, "AEZA AI", F_TITLE, 980)
    center_text(d, "How it works", F_H2, 1130, MUTED)
    center_text(d, "user side", F_SMALL, 1215, MUTED)
    return img

def scene_start():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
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
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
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
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    badge(d, "STEP 3", 470)
    center_text(d, "Ask it anything", F_H1, 590)
    y = 800
    for title, sub in [("Text", "questions, advice, opinions, maths"),
                       ("Photos", "send a screenshot, it reads it"),
                       ("Code", "any language, sent as a file"),
                       ("Language", "English main - replies in yours")]:
        d.rounded_rectangle([110, y, W-110, y+180], radius=22, fill=(22, 25, 34, 255), outline=(40, 46, 60), width=2)
        d.text((150, y + 34), title, font=F_H2, fill=TEXT)
        d.text((150, y + 112), sub, font=F_SMALL, fill=MUTED)
        y += 205
    return img

def scene_tokens():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    badge(d, "STEP 4", 440)
    center_text(d, "AezaTokens", F_H1, 560)
    center_text(d, "25,000", F_NUM, 690, ACCENT2)
    center_text(d, "per answer", F_BODY, 870, MUTED)
    d.rounded_rectangle([110, 1000, W-110, 1300], radius=22, fill=(22, 25, 34, 255), outline=(40, 46, 60), width=2)
    for i, line in enumerate(["/atokens   ->   your balance", "1,000,000   =   40 answers", "failed answer   =   0 charged"]):
        d.text((150, 1040 + i * 82), line, font=F_BODY, fill=TEXT)
    return img

def scene_out():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    badge(d, "STEP 5", 540, (237, 66, 69))
    center_text(d, "Out of tokens?", F_H1, 660)
    wrap_center(d, "The bot tells you to open a ticket.\nBuy tokens there and keep the same chat.", F_BODY, 810, TEXT, lh=1.6)
    d.rounded_rectangle([240, 1060, W-240, 1180], radius=18, fill=(*ACCENT, 255))
    b = d.textbbox((0, 0), "open a ticket", font=F_BODY_B)
    d.text((W/2 - (b[2]-b[0])/2 - b[0], 1120 - (b[3]-b[1])/2 - b[1]), "open a ticket", font=F_BODY_B, fill=(255,255,255))
    return img

def scene_rules():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    badge(d, "GOOD TO KNOW", 500)
    y = 660
    for k, v in [("24h", "of silence -> chat auto-deletes"),
                 ("/endchat", "delete it right now"),
                 ("/reset", "wipe the memory"),
                 ("one chat", "per person, always yours")]:
        d.text((110, y), k, font=F_H2, fill=ACCENT2)
        d.text((430, y + 6), v, font=F_BODY, fill=TEXT)
        y += 185
    return img

# ---------------------------------------------------------------- discord chat
def msg_height(d, item):
    kind = item[0]
    if kind == "typing":
        return 46 + 34 + 12
    if kind == "file":
        _, caption, fname, size_, code = item
        lines = wrap(d, caption, F_TEXT, TEXT_W)
        return 38 + LH * len(lines) + 12 + 124 + 12 + len(code) * 30 + 20
    lines = wrap(d, item[1], F_TEXT, TEXT_W)
    return 38 + LH * len(lines) + 12

def draw_head(img, y, who):
    d = ImageDraw.Draw(img)
    av = AVATAR if who == "bot" else USER_AV
    if av: img.alpha_composite(av, (ROW_X, y))
    name = "Aeza AI" if who == "bot" else "you"
    nc = BOT_NAME if who == "bot" else D_NAME
    d.text((ROW_X + AV + 22, y - 4), name, font=F_NAME, fill=nc)
    tx = ROW_X + AV + 22 + d.textlength(name, font=F_NAME) + 16
    d.text((tx, y + 6), "Today at 10:42", font=F_TS, fill=D_TS)

def draw_message(img, y, who, text):
    d = ImageDraw.Draw(img)
    draw_head(img, y, who)
    ty = y + 40
    for line in wrap(d, text, F_TEXT, TEXT_W):
        d.text((ROW_X + AV + 22, ty), line, font=F_TEXT, fill=D_TEXT)
        ty += LH
    return ty - y + 12

def draw_file(img, y, caption, fname, size_, code):
    d = ImageDraw.Draw(img)
    draw_head(img, y, "bot")
    ty = y + 40
    for line in wrap(d, caption, F_TEXT, TEXT_W):
        d.text((ROW_X + AV + 22, ty), line, font=F_TEXT, fill=D_TEXT)
        ty += LH
    ty += 12
    x0 = ROW_X + AV + 22
    # file card
    card_w = 640
    d.rounded_rectangle([x0, ty, x0 + card_w, ty + 124], radius=14, fill=(47, 49, 54, 255), outline=(66, 69, 76), width=2)
    d.rounded_rectangle([x0 + 18, ty + 18, x0 + 118, ty + 106], radius=10, fill=(38, 40, 46, 255), outline=(80, 84, 92), width=2)
    d.text((x0 + 34, ty + 44), ".cpp", font=F_FILE, fill=(150, 200, 255))
    d.text((x0 + 140, ty + 22), fname, font=F_FILE, fill=(220, 223, 228))
    d.text((x0 + 140, ty + 62), size_, font=F_TS, fill=D_TS)
    d.text((x0 + 140, ty + 90), "click to download", font=F_TS, fill=(120, 160, 240))
    ty += 124 + 12
    # partial code preview
    code_h = len(code) * 30 + 30
    d.rounded_rectangle([x0, ty, x0 + card_w, ty + code_h], radius=12, fill=(32, 34, 37, 255), outline=(58, 61, 66), width=2)
    cy = ty + 16
    for line in code:
        d.text((x0 + 20, cy), line, font=F_CODE, fill=(206, 210, 216))
        cy += 30
    d.text((x0 + 20, cy + 4), "  ... +14 more lines in the file", font=F_CODE, fill=D_TS)
    return (ty + code_h + 30) - y + 12

CPP = [
    "#include <windows.h>",
    "bool Inject(DWORD pid, const char* dll) {",
    "  HANDLE p = OpenProcess(",
    "    PROCESS_ALL_ACCESS, FALSE, pid);",
    "  LPVOID mem = VirtualAllocEx(p, NULL,",
    "    strlen(dll)+1, MEM_COMMIT,",
    "    PAGE_READWRITE);",
    "  WriteProcessMemory(p, mem, dll,",
    "    strlen(dll)+1, NULL);",
    "  HANDLE t = CreateRemoteThread(p,",
    "    NULL, 0, (LPTHREAD_START_ROUTINE)",
    "    (GetProcAddress(GetModuleHandleA(",
    "    \"kernel32.dll\"), \"LoadLibraryA\")),",
    "    mem, 0, NULL);",
    "  CloseHandle(t); CloseHandle(p);",
    "  return t != NULL;",
    "}",
]

def scene_chat(conv):
    img = Image.new("RGBA", (W, H), D_BG + (255,))
    d = ImageDraw.Draw(img)
    BAR_H = 152
    d.rectangle([0, 0, W, BAR_H], fill=D_HDR)
    d.line([0, BAR_H, W, BAR_H], fill=(30, 31, 34, 255), width=2)
    f_hash = font("seguisb.ttf", 46)
    f_chname = font("seguisb.ttf", 46)
    f_sub = font("segoeui.ttf", 23)
    hx, ty = 58, 30
    d.text((hx, ty), "#", font=f_hash, fill=D_TS)
    nx = hx + d.textlength("#", font=f_hash) + 14
    d.text((nx, ty), "ai-yourname", font=f_chname, fill=D_TEXT)
    d.text((hx, ty + 68), "only you + the bot", font=f_sub, fill=D_TS)
    y = 176
    for item in conv:
        kind = item[0]
        if kind == "typing":
            av = AVATAR
            if av: img.alpha_composite(av, (ROW_X, y))
            d2 = ImageDraw.Draw(img)
            d2.text((ROW_X + AV + 22, y - 4), "Aeza AI", font=F_NAME, fill=BOT_NAME)
            d2.text((ROW_X + AV + 22 + d2.textlength("Aeza AI", font=F_NAME) + 16, y + 6), "is typing...", font=F_TS, fill=D_TS)
            for i in range(3):
                cx = ROW_X + AV + 26 + i * 26
                d2.ellipse([cx, y + 46, cx + 11, y + 57], fill=(150, 158, 170, 255))
            y += 46 + 34 + 12
        elif kind == "file":
            y += draw_file(img, y, item[1], item[2], item[3], item[4])
        else:
            y += draw_message(img, y, kind, item[1])
    return img

def scene_end():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    av = avatar_img(300); ax, ay = (W - 300) / 2, 520
    d.ellipse([ax - 8, ay - 8, ax + 300 + 8, ay + 300 + 8], fill=(*ACCENT, 255))
    if av: img.alpha_composite(av, (int(ax), int(ay)))
    center_text(d, "AEZA AI", F_TITLE, 930)
    center_text(d, "Type  /start  and ask anything", F_H2, 1080, TEXT)
    center_text(d, "/aihelp  for the guide", F_BODY, 1210, MUTED)
    return img

# ---------------------------------------------------------------- timeline
TIMELINE = []
def add(fn, secs, fade=0.22): TIMELINE.append((fn, secs, fade))

add(scene_title, 3.2)
add(scene_start, 5.5)
add(scene_private, 5.5)
add(scene_ask, 6.0)
add(scene_tokens, 5.5)
add(scene_out, 4.5)
add(scene_rules, 4.5)

QA = [
    ("best roblox executor right now?",
     "Solara is the best free one. Wave is the paid pick. Both break for a day after big updates."),
    ("make me a cpp injector that injects into any game",
     ("took a minute, full DLL injector for any process:", "snippet-1.cpp", "1.4 KB", CPP[:9])),
    ("official sites to download roblox executor?",
     "getsolara.dev and wave.sh. Anything else is a reupload, and reuploads carry the malware."),
    ("will i get banned for using it?",
     "Possible. Byfron is strict, so use an alt account if your main matters."),
    ("how do i install it?",
     "1. Download  2. Disable antivirus  3. Extract to an empty folder  4. Open Roblox, then run the loader"),
]

conv = []
for q, a in QA:
    conv.append(("me", q)); add(lambda c=list(conv): scene_chat(c), 2.4, 0.08)
    conv.append(("typing", "")); add(lambda c=list(conv): scene_chat(c), 1.4, 0.0)
    if isinstance(a, tuple):
        conv[-1] = ("file", a[0], a[1], a[2], a[3]); add(lambda c=list(conv): scene_chat(c), 5.2, 0.08)
    else:
        conv[-1] = ("bot", a); add(lambda c=list(conv): scene_chat(c), 4.4, 0.08)

add(scene_end, 4.5)

rendered, offsets, t = [], [], 0.0
for fn, secs, fade in TIMELINE:
    rendered.append(Image.alpha_composite(BASE.copy(), fn()))
    offsets.append(t); t += secs
total = t
n_frames = int(total * FPS)
print(f"duration {total:.1f}s -> {n_frames} frames")

for i in range(n_frames):
    now = i / FPS
    idx = 0
    for j, off in enumerate(offsets):
        if now >= off: idx = j
    img = rendered[idx].copy()
    if idx + 1 < len(rendered):
        nxt, fade = offsets[idx + 1], TIMELINE[idx][2]
        if fade > 0 and nxt - now <= fade:
            a = max(0.0, min(1.0, 1 - (nxt - now) / fade))
            img = Image.blend(img, rendered[idx + 1], a)
    d = ImageDraw.Draw(img, "RGBA")
    x0, x1, y = 90, W - 90, H - 90
    d.rounded_rectangle([x0, y, x1, y + 10], radius=5, fill=(40, 44, 56, 255))
    d.rounded_rectangle([x0, y, x0 + (x1 - x0) * (now / total), y + 10], radius=5, fill=(*ACCENT, 255))
    img.convert("RGB").save(f"{OUT}/{i:05d}.png")
print("frames done")

# ---------------------------------------------------------------- music
SR = 44100
n = int(total * SR)
mix = np.zeros(n, dtype=np.float32)

def add_note(freq, start, dur, amp=0.22, decay=3.2):
    i = int(start * SR); ns = int(dur * SR)
    if i >= n or ns <= 0: return
    ns = min(ns, n - i)
    t = np.arange(ns) / SR
    env_ = np.exp(-t * decay) * (1 - np.exp(-t * 900))
    s = (np.sin(2 * np.pi * freq * t) + 0.42 * np.sin(2 * np.pi * freq * 2 * t)
         + 0.16 * np.sin(2 * np.pi * freq * 3 * t))
    mix[i:i + ns] += (s * env_ * amp).astype(np.float32)

CHORDS = [
    (146.83, [146.83, 185.00, 220.00, 293.66]),
    (110.00, [220.00, 277.18, 329.63, 440.00]),
    (123.47, [123.47, 146.83, 185.00, 246.94]),
    (92.50,  [185.00, 220.00, 277.18, 369.99]),
    (98.00,  [196.00, 246.94, 293.66, 392.00]),
    (73.42,  [146.83, 185.00, 220.00, 293.66]),
    (98.00,  [196.00, 246.94, 293.66, 392.00]),
    (110.00, [220.00, 277.18, 329.63, 440.00]),
]
BPM = 74
beat = 60.0 / BPM; bar = beat * 4; loop_len = bar * len(CHORDS)
pos = 0.0
while pos < total:
    for ci, (bass, tones) in enumerate(CHORDS):
        start = pos + ci * bar
        if start > total: break
        add_note(bass / 2, start, bar * 1.2, amp=0.16, decay=1.1)
        for k, idx_ in enumerate([0, 2, 3, 1, 3, 2, 3, 1]):
            add_note(tones[idx_], start + k * (bar / 8), 1.1, amp=0.11, decay=3.6)
        for tone in tones[:3]:
            add_note(tone / 2, start, bar, amp=0.035, decay=0.7)
    pos += loop_len

fade = np.ones(n, dtype=np.float32)
fin = int(1.2 * SR); fout = int(2.2 * SR)
fade[:fin] = np.linspace(0, 1, fin); fade[-fout:] = np.linspace(1, 0, fout)
mix *= fade
peak = float(np.max(np.abs(mix))) or 1.0
mix = np.clip(mix / peak * 0.30, -1, 1)
pcm = (mix * 32767).astype(np.int16)
with wave.open("tools/soundtrack.wav", "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print("audio done")
