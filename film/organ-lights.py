"""Which gap is sounding, and how loudly, straight from the music, so the picture can't be out of step.   python film/organ-lights.py <organ.wav>"""
import json, os, sys, numpy as np, scipy.io.wavfile as wf
here = os.path.dirname(os.path.abspath(__file__)); r, a = wf.read(sys.argv[1]); a = a.astype(np.float64).mean(1); hz = json.load(open(f"{here}/../src/data/organ.json"))["hz"]; FPS, FROM, TO, WIN = 60, 44., 60., .085; rows = np.zeros((8, int((TO - FROM) * FPS))); n = int(WIN * r); shape = np.hanning(n); t = np.arange(n) / r
for i in range(rows.shape[1]):
    c = int((FROM + i / FPS) * r); part = a[max(0, c - n // 3):][:n]
    if len(part) == n: rows[:, i] = [abs(np.sum(part * shape * np.exp(-2j * np.pi * h * t))) for h in hz]
rows /= np.percentile(rows.max(0), 97) + 1e-9; top = rows.max(0, keepdims=True); rows = np.where(rows > .5 * top, rows, 0) * (rows > .10); rows[7] *= rows[0] < .30 * rows[7] + 1e-9      # the top C is also the low one's first overtone
json.dump({"from": FROM, "fps": FPS, "notes": np.round(np.clip(rows, 0, 1), 2).tolist()}, open(f"{here}/../out/film/organ.json", "w")); names = "CDEFGABc"
seq = [names[int(rows[:, i].argmax())] if rows[:, i].max() > .3 else "." for i in range(rows.shape[1])]; print("".join(c for i, c in enumerate(seq) if i == 0 or c != seq[i - 1]))
