"""Speaks film/lines.json with Pocket TTS by Kyutai (MIT code, CC BY 4.0 voices), several takes of each line, and keeps the clearest.
    python film/voice.py takes [voice] [how many] [only,these]     then     python film/voice.py pick [only,these]
To use your own voice, put your recordings in out/film/voice/<id>.wav and skip this."""
import difflib, json, os, re, sys, time
import numpy as np, scipy.io.wavfile as wf
here = os.path.dirname(os.path.abspath(__file__)); out = f"{here}/../out/film/voice"; takes = f"{out}/takes"; os.makedirs(takes, exist_ok=True); lines = json.load(open(f"{here}/lines.json", encoding="utf8"))
if sys.argv[1] == "takes":
    from pocket_tts import TTSModel
    only = sys.argv[4].split(",") if len(sys.argv) > 4 else None; m = TTSModel.load_model(); voice = m.get_state_for_audio_prompt(sys.argv[2] if len(sys.argv) > 2 else "vera"); t = time.time()
    for l in lines:
        if only and l["id"] not in only: continue
        for k in range(int(sys.argv[3]) if len(sys.argv) > 3 else 4): a = m.generate_audio(voice, l["say"], copy_state=True).numpy(); wf.write(f"{takes}/{l['id']}-{k}.wav", m.sample_rate, (np.clip(a, -1, 1) * 32767).astype(np.int16))
        print(l["id"], round(time.time() - t), "s", flush=True)
else:
    from faster_whisper import WhisperModel
    w = WhisperModel("base.en", device="cpu", compute_type="int8", cpu_threads=6); plain = lambda s: re.sub(r"[^a-z0-9 ]", "", s.lower().replace("96", "ninety six").replace("1200", "twelve hundred").replace("99%", "ninety nine percent").replace("16000", "sixteen thousand").replace("16,000", "sixteen thousand").replace("1,200", "twelve hundred").replace("millimeter", "millimetre").replace("-", " ")).split()
    again = sys.argv[2].split(",") if len(sys.argv) > 2 else None; kept = json.load(open(f"{out}/lengths.json")) if again else {}
    for l in lines:
        if again and l["id"] not in again: continue
        best = []
        for f in sorted(x for x in os.listdir(takes) if re.fullmatch(re.escape(l["id"]) + r"-\d+\.wav", x)):
            r, a = wf.read(f"{takes}/{f}"); a = a.astype(np.float32) / 32768; loud = np.where(np.abs(a) > .015)[0]; a = a[max(0, loud[0] - int(.03 * r)):loud[-1] + int(.12 * r)]; n = int(len(a) * 16000 / r); x = np.interp(np.arange(n) * r / 16000, np.arange(len(a)), a).astype(np.float32)
            seg, _ = w.transcribe(x, beam_size=3); seg = list(seg); said = " ".join(s.text for s in seg); same = difflib.SequenceMatcher(None, plain(l["say"]), plain(said)).ratio(); sure = float(np.mean([s.avg_logprob for s in seg])) if seg else -9
            best.append((round(same + .25 * sure, 3), f, round(len(a) / r, 2), said.strip(), a, r))
        best.sort(key=lambda b: -b[0]); s, f, d, said, a, r = best[0]; wf.write(f"{out}/{l['id']}.wav", r, (a / np.abs(a).max() * 30000).astype(np.int16)); kept[l["id"]] = d; print(l["id"], f, d, "s", s, "|", said, "| others", [(b[0], b[2]) for b in best[1:]], flush=True)
    json.dump(kept, open(f"{out}/lengths.json", "w"), indent=1); late = [(l["id"], round(l["at"] + kept[l["id"]] - n["at"], 2)) for l, n in zip(lines, lines[1:]) if l["at"] + kept[l["id"]] > n["at"] - .15]; print("runs into the next line:", late)
