"""When every word is said, for the captions.   python film/words.py [only,these]   Writes out/film/words.json"""
import difflib, json, os, re, sys
import numpy as np, scipy.io.wavfile as wf
from faster_whisper import WhisperModel
here = os.path.dirname(os.path.abspath(__file__)); voice = f"{here}/../out/film/voice"; SPOKEN = {"96": 2, "16,000": 2, "1,200": 2, "99%": 3}; plain = lambda w: re.sub(r"[^a-z0-9]", "", w.lower().replace("’", "").replace("'", ""))
w = WhisperModel("base.en", device="cpu", compute_type="int8", cpu_threads=6); again = sys.argv[1].split(",") if len(sys.argv) > 1 else None; out = json.load(open(f"{here}/../out/film/words.json", encoding="utf8")) if again else {}
for l in json.load(open(f"{here}/lines.json", encoding="utf8")):
    if again and l["id"] not in again: continue
    r, a = wf.read(f"{voice}/{l['id']}.wav"); a = a.astype(np.float32) / 32768; long = len(a) / r; n = int(long * 16000); x = np.interp(np.arange(n) * r / 16000, np.arange(len(a)), a).astype(np.float32)
    heard = [h for s in w.transcribe(x, word_timestamps=True, beam_size=5, initial_prompt=l["say"])[0] for h in s.words]; say = l["say"].split(); ha = [(plain(p), h.start) for h in heard for p in h.word.replace("-", " ").split()]; at = [None] * len(say)
    for m in difflib.SequenceMatcher(None, [plain(s) for s in say], [h[0] for h in ha], autojunk=False).get_matching_blocks():
        for k in range(m.size): at[m.a + k] = ha[m.b + k][1]
    known = [(0, 0.)] + [(i, t) for i, t in enumerate(at) if t is not None] + [(len(say), long)]; at = [t if t is not None else float(np.interp(i, [k[0] for k in known], [k[1] for k in known])) for i, t in enumerate(at)]
    shown, i = [], 0
    for word in l.get("show", l["say"]).replace("'", "’").split(): shown.append([word, round(l["at"] + max(0, at[min(i, len(at) - 1)]), 3)]); i += SPOKEN.get(word.rstrip(".,"), 1)
    assert i == len(say), (l["id"], i, len(say)); out[l["id"]] = dict(start=l["at"], end=round(l["at"] + long, 3), words=shown); print(l["id"], round(long, 2), " ".join(f"{a}@{t:.1f}" for a, t in shown)[:150])
json.dump(out, open(f"{here}/../out/film/words.json", "w", encoding="utf8"), ensure_ascii=False)
