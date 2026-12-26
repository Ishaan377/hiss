"""Shrinks the moving pictures for the web: the camera's trip, the door's swing, the television and the organ.
    python studio/pack-moves.py <journey|journey-tall|swing|hole|sets|stage>"""
import glob, json, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); PUBLIC = f"{HERE}/../public/pictures"; OUT = f"{HERE}/../out"
def size(folder): return sum(os.path.getsize(f) for f in glob.glob(f"{folder}/*")) // 1024
def strip(files, folder, wide, q, digits):
    os.makedirs(folder, exist_ok=True); [os.remove(f) for f in glob.glob(f"{folder}/*.webp")]
    def one(a): i, f = a; im = Image.open(f).convert("RGB"); im = im.resize((wide, round(wide * im.height / im.width)), Image.LANCZOS) if wide != im.width else im; im.save(f"{folder}/{i:0{digits}d}.webp", quality=q, method=5)
    with ThreadPoolExecutor(10) as ex: list(ex.map(one, enumerate(files)))
    print(os.path.basename(folder), len(files), "pictures,", size(folder), "KB")
def feathered(im, reach=.22):
    w, h = im.size
    def ramp(n): d = np.minimum(np.arange(n) + .5, n - np.arange(n) - .5) / (n * reach); d = d.clip(0, 1); return d * d * (3 - 2 * d)
    out = im.convert("RGBA"); out.putalpha(Image.fromarray((np.outer(ramp(h), ramp(w)) * 255).round().astype("uint8"))); return out
what = sys.argv[1]
if what == "journey": strip(sorted(glob.glob(f"{OUT}/world/wide/*.png")), f"{PUBLIC}/journey", 900, 62, 3)
if what == "journey-tall": strip(sorted(glob.glob(f"{OUT}/world/tall/*.png")), f"{PUBLIC}/journey-tall", 600, 58, 3)
if what == "swing":
    fs = sorted(glob.glob(f"{OUT}/sets/swing/*.png")); w = Image.open(fs[0]).width; strip(fs, f"{PUBLIC}/swing", w, 72, 2); strip(fs, f"{PUBLIC}/swing-small", 440, 64, 2)
if what == "stage":
    for n in ("fridge", "fridge-open"):     # A phone shows the middle third of these.
        im = Image.open(f"{OUT}/final/{n}.png").convert("RGB"); W, H = im.size; a = im.resize((1500, round(1500 * H / W)), Image.LANCZOS); a.save(f"{PUBLIC}/{n}-small.webp", quality=78, method=6); print(n, a.size, os.path.getsize(f"{PUBLIC}/{n}-small.webp") // 1024, "KB")
    k = 6; w, h, pad = 27 * k, 56 * k, 9 * k; a = np.zeros((h + 2 * pad, w + 2 * pad), np.uint8); im = Image.fromarray(a); from PIL import ImageDraw; ImageDraw.Draw(im).rounded_rectangle((pad, pad, pad + w, pad + h), 4 * k, fill=170)
    im = im.filter(ImageFilter.GaussianBlur(3.1 * k)); s = Image.new("RGBA", im.size, (2, 12, 40, 0)); s.putalpha(im); s.save(f"{PUBLIC}/phone-shadow.webp", quality=80, method=6)
if what == "hole": strip(sorted(glob.glob(f"{OUT}/sets/hole/*.png")), f"{PUBLIC}/hole", 1100, 74, 2)
if what == "sets":
    tv = Image.open(f"{OUT}/sets/television.png").convert("RGB"); feathered(tv.resize((2000, round(2000 * tv.height / tv.width)), Image.LANCZOS), .16).save(f"{PUBLIC}/television.webp", quality=82, method=6)
    fs = sorted(glob.glob(f"{OUT}/sets/knob/*.png")); a = [Image.open(f).convert("RGB") for f in fs]; w, h = a[0].size; s = Image.new("RGB", (w * 7, h * -(-len(a) // 7))); [s.paste(im, ((i % 7) * w, (i // 7) * h)) for i, im in enumerate(a)]; s.save(f"{PUBLIC}/knob.webp", quality=82, method=6); print("knob", len(a), a[0].size)
    for n in ("organ", "organ-lit"): im = Image.open(f"{OUT}/sets/{n}.png").convert("RGB"); feathered(im.resize((2200, round(2200 * im.height / im.width)), Image.LANCZOS), .10).save(f"{PUBLIC}/{n}.webp", quality=80, method=6)
    print({f: os.path.getsize(f"{PUBLIC}/{f}.webp") // 1024 for f in ("television", "knob", "organ", "organ-lit")})
