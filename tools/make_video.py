"""Renders the Aeza AI explainer video (vertical 1080x1920) with Pillow."""
import os, math, textwrap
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
def font(name, size):
    return ImageFont.truetype(F + name, size)

F_TITLE = font("seguisb.ttf", 108)
F_H1 = font("seguisb.ttf", 78)
F_H2 = font("seguisb.ttf", 56)
F_BODY = font("segoeui.ttf", 44)
F_BODY_B = font("seguisb.ttf", 44)
F_SMALL = font("segoeui.ttf", 34)
F_MONO = font("consola.ttf", 46)
F_NUM = font("seguisb.ttf", 150)

def bg_image():
    """static gradient background with two soft glows"""
    img = Image.new("RGB", (W, H), BG)
    px = img.load()
    for y in range(H):
        for x in range(0, W, 4):
            # vertical gradient
            v = int(9 + 14 * (y / H))
            px_col = (v, v + 2, v + 7)
            for xx in range(x, min(x + 4, W)):
                px[xx, y] = px_col
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([-260, -320, 780, 620], fill=(*ACCENT, 60))
    gd.ellipse([520, H - 700, W + 340, H + 200], fill=(60, 120, 255, 40))
    glow = glow.filter(ImageFilter.GaussianBlur(180)) if False else glow
    return Image.alpha_composite(img.convert("RGBA"), glow)

from PIL import ImageFilter

BASE = bg_image()

def text_center(d, text, font, cx, cy, fill=TEXT):
    """centres text on (cx, cy) using exact glyph bbox"""
    box = d.textbbox((0, 0), text, font=font)
    w, h = box[2] - box[0], box[3] - box[1]
    d.text((cx - w / 2 - box[0], cy - h / 2 - box[1]), text, font=font, fill=fill)

def avatar_img(size):
    try:
        im = Image.open("tools/avatar.png").convert("RGBA").resize((size, size), Image.LANCZOS)
        mask = Image.new("L", (size, size), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, size, size), fill=255)
        out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        out.paste(im, (0, 0), mask)
        return out
    except Exception as e:
        print("avatar load failed:", e)
        return None

def center_text(d, text, font, y, fill=TEXT, spacing=12):
    w = d.textlength(text, font=font)
    d.text(((W - w) / 2, y), text, font=font, fill=fill)

def wrap_center(d, text, font, y, fill=MUTED, maxw=900, lh=1.45):
    words = text.split()
    lines, cur = [], ""
    for word in words:
        test = (cur + " " + word).strip()
        if d.textlength(test, font=font) <= maxw:
            cur = test
        else:
            lines.append(cur); cur = word
    if cur: lines.append(cur)
    for i, line in enumerate(lines):
        center_text(d, line, font, y + i * font.size * lh, fill=fill)

def badge(d, label, y, color=ACCENT):
    f = F_SMALL
    w = d.textlength(label, font=f) + 56
    x = (W - w) / 2
    d.rounded_rectangle([x, y, x + w, y + 62], radius=31, fill=(26, 30, 42, 255), outline=color, width=2)
    d.text((x + 28, y + 13), label, font=f, fill=color)

def scene_title():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    av = avatar_img(430)
    if av is not None:
        ring = ImageDraw.Draw(img)
        ring.ellipse([(W-430)/2 - 6, 826 - 6, (W+430)/2 + 6, 826 + 430 + 6], fill=(*ACCENT, 255))
        img.alpha_composite(av, (int((W - 430) / 2), 826))
    center_text(d, "AEZA AI", F_TITLE, 1010)
    wrap_center(d, "How it works  ·  user side", F_BODY, 1150)
    return img

def scene_step1():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    badge(d, "STEP 1", 520)
    center_text(d, "Type  /start", F_H1, 640)
    wrap_center(d, "in the channel you were told to use", F_BODY, 780)
    # message bubble
    d.rounded_rectangle([90, 940, W-90, 1180], radius=28, fill=(24, 27, 36, 255), outline=(45, 51, 66), width=2)
    d.ellipse([130, 985, 196, 1051], fill=(*ACCENT, 255))
    d.text((214, 985), "you", font=F_BODY_B, fill=TEXT)
    d.rounded_rectangle([130, 1080, 500, 1150], radius=16, fill=(30, 34, 46, 255))
    d.text((152, 1092), "/start", font=F_MONO, fill=ACCENT2)
    center_text(d, "✕ no permission -> the bot tells you to ask for access", F_SMALL, 1240, MUTED)
    return img

def scene_step2():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    badge(d, "STEP 2", 520)
    center_text(d, "Your private chat opens", F_H2, 640)
    d.rounded_rectangle([170, 800, W-170, 930], radius=20, fill=(24, 27, 36, 255), outline=(45, 51, 66), width=2)
    d.text((200, 830), "# ai-yourname", font=F_MONO, fill=ACCENT2)
    wrap_center(d, "Only you and the bot can see it.\nEverything you say stays there.", F_BODY, 990, TEXT, lh=1.6)
    d.rounded_rectangle([170, 1220, W-170, 1330], radius=18, fill=(18, 21, 29, 255), outline=(40, 46, 60), width=2)
    center_text(d, "/start  again  ->  takes you back to it", F_SMALL, 1256, MUTED)
    return img

def scene_step3():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    badge(d, "STEP 3", 500)
    center_text(d, "Ask it anything", F_H1, 620)
    items = [
        ("Text", "questions, advice, opinions, maths"),
        ("Photos", "send a screenshot, it reads it"),
        ("Code", "any language, sent as a file"),
        ("Language", "English main - replies in yours"),
    ]
    y = 830
    for title, sub in items:
        d.rounded_rectangle([110, y, W-110, y+180], radius=22, fill=(22, 25, 34, 255), outline=(40, 46, 60), width=2)
        d.text((150, y + 34), title, font=F_H2, fill=TEXT)
        d.text((150, y + 112), sub, font=F_SMALL, fill=MUTED)
        y += 205
    return img

def scene_tokens():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    badge(d, "STEP 4", 470)
    center_text(d, "AezaTokens", F_H1, 590)
    center_text(d, "25,000", F_NUM, 720, ACCENT2)
    center_text(d, "per answer", F_BODY, 900, MUTED)
    d.rounded_rectangle([110, 1030, W-110, 1330], radius=22, fill=(22, 25, 34, 255), outline=(40, 46, 60), width=2)
    lines = [
        "/atokens   ->   your balance",
        "1,000,000   =   40 answers",
        "failed answer   =   0 charged",
    ]
    y = 1070
    for line in lines:
        d.text((150, y), line, font=F_BODY, fill=TEXT)
        y += 82
    return img

def scene_out():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    badge(d, "STEP 5", 560, (237, 66, 69))
    center_text(d, "Out of tokens?", F_H1, 680)
    wrap_center(d, "The bot tells you to open a ticket.\nBuy tokens there and keep the same chat.", F_BODY, 830, TEXT, lh=1.6)
    d.rounded_rectangle([240, 1080, W-240, 1200], radius=18, fill=(*ACCENT, 255))
    text_center(d, "open a ticket", F_BODY_B, W / 2, 1140, (255, 255, 255))
    return img

def scene_rules():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    badge(d, "GOOD TO KNOW", 520)
    rows = [
        ("24h", "of silence -> chat auto-deletes"),
        ("/endchat", "delete it right now"),
        ("/reset", "wipe the memory"),
        ("one chat", "per person, always yours"),
    ]
    y = 680
    for k, v in rows:
        d.text((110, y), k, font=F_H2, fill=ACCENT2)
        d.text((420, y + 6), v, font=F_BODY, fill=TEXT)
        y += 190
    return img

def scene_end():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    av = avatar_img(300)
    if av is not None:
        ImageDraw.Draw(img).ellipse([(W-300)/2 - 5, 640 - 5, (W+300)/2 + 5, 640 + 300 + 5], fill=(*ACCENT, 255))
        img.alpha_composite(av, (int((W - 300) / 2), 640))
    center_text(d, "AEZA AI", F_TITLE, 1000)
    wrap_center(d, "Type /start and ask anything.", F_H2, 1090, TEXT)
    center_text(d, "/sendinfo  for the full guide", F_BODY, 1240, MUTED)
    return img

SCENES = [
    (scene_title, 4.0),
    (scene_step1, 7.0),
    (scene_step2, 7.0),
    (scene_step3, 8.0),
    (scene_tokens, 7.0),
    (scene_out, 6.0),
    (scene_rules, 6.0),
    (scene_end, 5.0),
]

# pre-render each scene once
rendered = []
for fn, dur in SCENES:
    layer = fn()
    full = Image.alpha_composite(BASE.copy(), layer)
    rendered.append((full, dur))

total = sum(d for _, d in rendered)
n_frames = int(total * FPS)
print(f"total duration {total}s -> {n_frames} frames")

FADE = 0.45  # seconds of crossfade

# timeline offsets
offsets = []
t = 0.0
for _, d in rendered:
    offsets.append(t)
    t += d

def bar(draw, t):
    """progress bar at the bottom"""
    x0, x1, y = 90, W - 90, H - 90
    draw.rounded_rectangle([x0, y, x1, y + 10], radius=5, fill=(40, 44, 56, 255))
    prog = t / total
    draw.rounded_rectangle([x0, y, x0 + (x1 - x0) * prog, y + 10], radius=5, fill=(*ACCENT, 255))

for i in range(n_frames):
    t = i / FPS
    # find scene
    idx = 0
    for j, off in enumerate(offsets):
        if t >= off:
            idx = j
    img = rendered[idx][0].copy()
    # crossfade into the next scene
    if idx + 1 < len(rendered):
        next_start = offsets[idx + 1]
        if next_start - t <= FADE:
            a = 1 - (next_start - t) / FADE
            nxt = rendered[idx + 1][0]
            img = Image.blend(img, nxt, max(0.0, min(1.0, a)))
    d = ImageDraw.Draw(img, "RGBA")
    bar(d, t)
    img.convert("RGB").save(f"{OUT}/{i:05d}.png", optimize=False)

print("frames done")
