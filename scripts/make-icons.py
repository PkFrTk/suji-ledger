# 生成 PWA 图标（192 / 512 / apple-touch）
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"
OUT.mkdir(exist_ok=True)

JADE_TOP = (58, 142, 113)
JADE_BOTTOM = (34, 96, 75)
CREAM = (242, 247, 239)


def gradient(size):
    img = Image.new("RGB", (size, size), JADE_TOP)
    px = img.load()
    for y in range(size):
        t = y / max(size - 1, 1)
        color = tuple(round(JADE_TOP[i] + (JADE_BOTTOM[i] - JADE_TOP[i]) * t) for i in range(3))
        for x in range(size):
            px[x, y] = color
    return img


def rounded_mask(size, radius):
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return mask


def draw_mark(img, size):
    draw = ImageDraw.Draw(img)
    s = size / 512
    stroke = max(round(26 * s), 2)
    # 账本轮廓
    left, top, right, bottom = 156 * s, 150 * s, 356 * s, 368 * s
    radius = 26 * s
    draw.rounded_rectangle([left, top, right, bottom], radius=radius, outline=CREAM, width=stroke)
    # 书脊横线
    draw.line([(left, 306 * s), (356 * s, 306 * s)], fill=CREAM, width=stroke)
    # 圆点
    cx, cy, r = 318 * s, 204 * s, 16 * s
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=CREAM)


def save(size, name, radius_ratio=0.227):
    img = gradient(size)
    draw_mark(img, size)
    mask = rounded_mask(size, round(size * radius_ratio))
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    out.save(OUT / name, "PNG")
    print("wrote", OUT / name)


save(512, "icon-512.png")
save(192, "icon-192.png")
save(180, "apple-touch-icon.png", radius_ratio=0.0)
save(32, "favicon-32.png", radius_ratio=0.227)
print("done")
