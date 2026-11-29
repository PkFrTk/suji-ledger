# 从 icons/icon-512.png 生成 Android 各密度启动图标
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "icons" / "icon-512.png"
RES = ROOT / "android" / "app" / "src" / "main" / "res"

DENSITIES = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
}

src = Image.open(SRC).convert("RGBA")
for density, size in DENSITIES.items():
    out_dir = RES / f"mipmap-{density}"
    out_dir.mkdir(parents=True, exist_ok=True)
    src.resize((size, size), Image.LANCZOS).save(out_dir / "ic_launcher.png", "PNG")
    print("wrote", out_dir / "ic_launcher.png")
print("done")
