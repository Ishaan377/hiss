"""Shrinks the finished pictures for the web.   python studio/pack.py out/final public/pictures   Moving ones are in pack-moves.py."""
import os, sys
import numpy as np
from PIL import Image

final, to = sys.argv[1:3]
RECT = {"fridge": (.43523, .3, .12955, .4), "door": (.44787, .3, .10427, .4), "window": (.40104, .3, .19792, .4)}
load = lambda n: Image.open(f"{final}/{n}.png")
def save(im, name, q): im.save(f"{to}/{name}.webp", quality=q, method=6)

def feathered(im, reach=.30):
    """Fades the last part of every side to nothing, along a curve with no visible start or end."""
    w, h = im.size
    def ramp(n): d = np.minimum(np.arange(n) + .5, n - np.arange(n) - .5) / (n * reach); d = d.clip(0, 1); return d * d * (3 - 2 * d)
    a = np.outer(ramp(h), ramp(w)); out = im.convert("RGBA"); out.putalpha(Image.fromarray((a * 255).round().astype("uint8"))); return out

for kind, (x, y, w, h) in RECT.items():
    im = load(kind).convert("RGB"); W, H = im.size
    save(feathered(im.resize((2000, round(2000 * H / W)), Image.LANCZOS)), f"room-{kind}", 82)
    tall = h * H * 1.42; wide = tall * 3 / 4.6; cx, cy = (x + w / 2) * W, (y + h / 2) * H + (.02 * H if kind == "fridge" else 0)
    if wide < w * W * 1.2: wide = w * W * 1.36; tall = wide * 4.6 / 3
    save(im.crop((round(cx - wide / 2), round(cy - tall / 2), round(cx + wide / 2), round(cy + tall / 2))).resize((390, 598), Image.LANCZOS), f"thing-{kind}", 84)
for n in ("fridge", "fridge-open"): save(load(n).convert("RGB"), n, 80)
for n in ("door", "window"): save(load(n).convert("RGB").resize((2400, 1425), Image.LANCZOS), n, 80)
for n in ("shelf", "seam", "foam"): save(load(n).convert("RGB"), n, 82)
phone = load("phone").convert("RGBA"); phone = phone.crop(phone.getbbox()); save(phone.resize((162, 336), Image.LANCZOS), "phone", 88)
print({f: os.path.getsize(f"{to}/{f}") // 1024 for f in os.listdir(to) if f.endswith("webp")})
