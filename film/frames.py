"""Turns the rendered pictures into smaller ones the film page can load quickly. Any that aren't rendered yet borrow the nearest one.   python film/frames.py"""
import glob, os
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)); W = f"{here}/../out/film/world"; os.makedirs(f"{W}/jpg", exist_ok=True); jobs, short = [], {}
for k, n in (("a", 840), ("b", 240), ("c", 15)):
    have = sorted(int(os.path.basename(f)[:4]) for f in glob.glob(f"{W}/{k}/[0-9]*.png") if os.path.getsize(f) > 1000); short[k] = n - len(have)
    for i in range(1, n + 1): near = i if i in have else min(have, key=lambda h: (abs(h - i), h)) if have else None; near and jobs.append((f"{W}/{k}/{near:04d}.png", f"{W}/jpg/{k}{i:04d}.jpg", near == i))
def one(j):
    a, b, real = j; mark = b + ".real"
    if os.path.exists(mark): return 0
    try: Image.open(a).convert("RGB").save(b, quality=94, subsampling=0)
    except Exception: return 0
    if real: open(mark, "w").close()
    return 1
with ThreadPoolExecutor(8) as ex: print(sum(ex.map(one, jobs)), "written; still to render:", short)
