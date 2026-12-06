"""Cut Frosty out of the style reference for Hunyuan3D-2mini (shape only).

rembg (u2net) alpha, then a background-colour key so enclosed pockets of the dark backdrop
(between legs, under wings) are dropped too. Only the alpha channel is made: the RGB pixels,
watermark included, are left exactly as they are. Writes to tools/ref (gitignored).

    tools/hy3d-venv/Scripts/python.exe tools/prep_frosty_v3_ref.py
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from rembg import new_session, remove
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "art" / "ref" / "dragon-style-reference.png"
OUT = ROOT / "tools" / "ref" / "frosty-v3-ref-rgba.png"
PREVIEW = ROOT / "tools" / "ref" / "frosty-v3-ref-preview.png"
SIZE = 1024
FILL = 0.88


def main() -> int:
    src = Image.open(SRC).convert("RGB")
    up = src.resize((src.width * 2, src.height * 2), Image.LANCZOS)    # more pixels for u2net
    cut = remove(up, session=new_session("u2net"), post_process_mask=True)
    alpha = np.asarray(cut)[..., 3].astype(np.float32) / 255.0

    rgb = np.asarray(up).astype(np.float32) / 255.0
    lum = rgb @ np.array([0.299, 0.587, 0.114])
    sat = rgb.max(-1) - rgb.min(-1)
    # backdrop: dark, grey; the dragon is warm white or tan (shadowed clay stays brighter or warmer)
    bg = (lum < 0.40) & (sat < 0.06)
    # key only thick flat pockets: erode, then grow back so shaded edges of the clay survive
    m = Image.fromarray((bg * 255).astype(np.uint8))
    m = m.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(11))
    bg_key = np.asarray(m) > 127
    # keep only key regions that touch the backdrop rembg already found (the pupils are dark and
    # grey too, but they sit inside the iris, so they are never connected to the backdrop)
    lab, _ = ndimage.label(bg_key)
    touching = np.unique(lab[(alpha < 0.5) & bg_key])
    bg_key = np.isin(lab, touching[touching > 0])
    alpha = np.where(bg_key, 0.0, alpha)
    a_img = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))

    rgba = up.convert("RGBA")
    rgba.putalpha(a_img)
    box = a_img.point(lambda v: 255 if v > 24 else 0).getbbox()
    rgba = rgba.crop(box)
    w, h = rgba.size
    scale = FILL * SIZE / max(w, h)
    rgba = rgba.resize((round(w * scale), round(h * scale)), Image.LANCZOS)
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    canvas.paste(rgba, ((SIZE - rgba.width) // 2, (SIZE - rgba.height) // 2))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(OUT)
    grey = Image.new("RGBA", canvas.size, (110, 110, 110, 255))
    grey.alpha_composite(canvas)
    grey.convert("RGB").save(PREVIEW)
    print(f"wrote {OUT} bbox={box} fill={FILL}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
