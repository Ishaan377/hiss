"""Can every word be heard over the music? Writes down the finished mix with a speech recogniser and compares it with the script.   python film/understood.py"""
import difflib, json, os, re, subprocess, sys
import numpy as np
from faster_whisper import WhisperModel
here = os.path.dirname(os.path.abspath(__file__)); src = sys.argv[1] if len(sys.argv) > 1 else f"{here}/../out/film/sound.wav"
a = np.frombuffer(subprocess.run(["ffmpeg", "-loglevel", "error", "-i", src, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True).stdout, np.float32); words = json.load(open(f"{here}/../out/film/words.json", encoding="utf8")); lines = {l["id"]: l["say"] for l in json.load(open(f"{here}/lines.json", encoding="utf8"))}
same = {"96": "ninety six", "16000": "sixteen thousand", "1200": "twelve hundred", "99": "ninety nine percent", "around": "round", "millimeter": "millimetre", "teli": "telly", "tele": "telly"}; plain = lambda s: " ".join(same.get(w, w) for w in re.sub(r"[^a-z0-9 ]", "", s.lower().replace("%", "").replace(",", "").replace("-", " ").replace("’", "'").replace("'", "")).split()).split()
m = WhisperModel("small.en", device="cpu", compute_type="int8", cpu_threads=6, local_files_only=True); right = total = 0
for k, w in words.items():
    part = a[int(max(0, w["start"] - .35) * 16000):int((w["end"] + .35) * 16000)]; said = " ".join(s.text for s in m.transcribe(part, beam_size=5)[0]); want, got = plain(lines[k]), plain(said); hit = sum(b.size for b in difflib.SequenceMatcher(None, want, got, autojunk=False).get_matching_blocks()); right += hit; total += len(want)
    if hit < len(want): print(f"{k}: {hit} of {len(want)} | {said.strip()}")
print(f"{right} of {total} words understood over the music")
