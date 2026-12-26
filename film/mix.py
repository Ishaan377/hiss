"""Mixes the film's sound. The music is playing inside the fridge: the door muffles it, a gap lets it out, foam shuts it in again.
    python film/mix.py <folder with stems/ and hiss.wav>      Writes out/film/sound.wav"""
import json, os, sys, numpy as np, scipy.io.wavfile as wf
from scipy.signal import butter, resample_poly, sosfilt, sosfiltfilt
here = os.path.dirname(os.path.abspath(__file__)); OUT = f"{here}/../out/film"; SCORE = sys.argv[1]; R = 48000; LONG = 108.; N = int(LONG * R); t = np.arange(N) / R; words = json.load(open(f"{OUT}/words.json", encoding="utf8")); rng = np.random.default_rng(7)
def load(p):
    r, a = wf.read(p); a = a.astype(np.float32) / (np.iinfo(a.dtype).max if a.dtype.kind == "i" else 1); a = a if a.ndim > 1 else np.stack([a, a], 1); a = resample_poly(a, R, r, axis=0) if r != R else a; b = np.zeros((N, 2), np.float32); n = min(N, len(a)); b[:n] = a[:n]; return b
line = lambda *p: np.interp(t, [a for a, _ in p], [b for _, b in p]).astype(np.float32); db = lambda v: 10 ** (np.asarray(v) / 20)
def low(x, hz, order=2): return sosfilt(butter(order, hz, "low", fs=R, output="sos"), x, axis=0).astype(np.float32)
def high(x, hz, order=2): return sosfilt(butter(order, hz, "high", fs=R, output="sos"), x, axis=0).astype(np.float32)
def band(x, a, b, order=2): return sosfilt(butter(order, (a, b), "band", fs=R, output="sos"), x, axis=0).astype(np.float32)
stem = {k: load(f"{SCORE}/stems/{k}.wav") for k in ("kick", "clap", "hats", "bass", "keys", "organ", "fx")}


def tidy(x): return x / np.sqrt(np.mean(x ** 2))
# The gap organ came out clean as a toy. Breath round every note, less whistle on top, and a small room to stand in.
o = stem["organ"]; flutter = tidy(low(rng.normal(size=(N, 2)).astype(np.float32), 140)); o = o * (1 + .62 * flutter); o = o - band(o, 2900, 6600, 1) * (1 - db(-8))
near = rng.normal(size=(int(.8 * R), 2)).astype(np.float32) * np.exp(-np.arange(int(.8 * R)) / R * 8.5)[:, None]; near = band(near, 400, 5000); near /= np.sqrt((near ** 2).sum(0))
from scipy.signal import fftconvolve
o = o * line((51.1, 1), (51.2, 0), (53.9, 0), (54.0, 1))[:, None]       # while "deep" and "shallow" are said, only those two gaps sound
stem["organ"] = (o + np.stack([fftconvolve(o[:, i], near[:, i])[:N] for i in (0, 1)], 1) * .30).astype(np.float32)
# The two big moments have to be bigger than everything round them: louder drums, wider chords.
big = line((19.98, 0), (20.0, .7), (27.8, .55), (28.1, 0), (73.97, 0), (74.0, 1), (83.8, 1), (84.1, 0))
for k in ("kick", "clap", "hats"): stem[k] = stem[k] * db(2.4 * big)[:, None].astype(np.float32)
stem["bass"] = stem["bass"] * db(1.2 * big)[:, None].astype(np.float32); m_ = stem["keys"].mean(1, keepdims=True); stem["keys"] = (m_ + (stem["keys"] - m_) * (1 + .75 * big)[:, None]).astype(np.float32)

# How far the fridge is open: the highest pitch that still gets out, and how loud it all is.
CUT = line((0, 13000), (4.6, 12000), (5.3, 3200), (5.75, 800), (6.0, 235), (13.9, 235), (14.6, 420), (15.6, 1300), (16.0, 5200), (17.2, 7600), (19.45, 9000), (19.98, 9000), (20.0, 20000), (85.2, 20000), (87.5, 5200), (89.6, 1100), (90.6, 260), (91.9, 230), (92.0, 20000), (102.5, 20000), (103.2, 3400), (103.75, 800), (104.0, 235), (108, 235))
LOUD = db(line((0, -3.5), (4.6, -3.5), (5.95, -8), (6.0, -9), (13.9, -9), (15.9, -5), (16.0, -2.5), (19.4, -1.5), (19.98, -1.5), (20.0, 0), (84.0, 0), (84.9, -6), (90.6, -11), (91.7, -14), (91.98, -30), (92.0, 0), (102.5, 0), (103.95, -6), (104.0, -9), (106.4, -11), (107.7, -50)))
STEPS = [235, 480, 980, 2000, 4100, 8300, 20000]
def through_door(x):
    """Several strengths of the same muffling, blended by how far the door is open right now."""
    at = np.interp(np.log(CUT), np.log(STEPS), np.arange(len(STEPS))); y = np.zeros_like(x)
    for i, hz in enumerate(STEPS):
        w = np.clip(1 - np.abs(at - i), 0, 1).astype(np.float32)
        if w.max() > 0: y += (x if hz == 20000 else low(low(x, hz), hz * 1.15)) * w[:, None]
    # A laptop can't play what is left behind a shut door, so the wall hums along a little higher up.
    closed = np.clip(np.log(1100 / CUT) / np.log(1100 / 235), 0, 1).astype(np.float32); y += band(x, 230, 480) * (closed * .88)[:, None]
    return y * LOUD[:, None].astype(np.float32)

# Where someone is talking, so that everything else can lean back.
say = np.zeros(N, np.float32)
for w in words.values(): say = np.maximum(say, np.clip(np.minimum((t - w["start"] + .16) / .16, (w["end"] + .30 - t) / .30), 0, 1).astype(np.float32))
duck, talk = db(-4.2 * say)[:, None], db(-4.5 * say)[:, None]
def behind(x): m = band(x, 900, 4800, 1); return (x - m) * duck + m * duck * talk      # the part of the music that covers a voice steps back further
music = through_door(sum(stem[k] for k in ("kick", "clap", "bass", "keys", "fx")) + stem["hats"] * db(-1 - 2.5 * say)[:, None]); music = behind(music) + through_door(stem["organ"]) * db(-2.5 * say)[:, None]
rough = lambda x: 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)

# The voice, close and dry, with a touch of the kitchen.
voice = np.zeros(N, np.float32)
for k, w in words.items():
    a = load(f"{OUT}/voice/{k}.wav")[:, 0]; a = a[:int((w["end"] - w["start"] + .05) * R)]; at = int(w["start"] * R); a = high(a, 85); a = a + .28 * band(a, 2600, 6500, 1); e = np.sqrt(low(a ** 2, 9, 1).clip(1e-9)); a = a * (np.maximum(e, .02) / .11) ** -.38; a *= .112 / np.sqrt(np.mean(a[np.abs(a) > .01] ** 2)); n = min(len(a), N - at); voice[at:at + n] += a[:n]
tail = rng.normal(size=(int(.42 * R), 2)).astype(np.float32) * np.exp(-np.arange(int(.42 * R)) / R * 13)[:, None]; tail = band(tail, 300, 5200); tail /= np.sqrt((tail ** 2).sum(0)); from scipy.signal import fftconvolve
said = voice[:, None] * 1.18 + np.stack([fftconvolve(voice, tail[:, i])[:N] for i in (0, 1)], 1).astype(np.float32) * .085

# The app's own hiss, only where you'd hear it: as the second phone gets to the gap.
hiss = np.tile(load(f"{SCORE}/hiss.wav")[:4 * R], (28, 1))[:N]; hiss = low(high(hiss, 2500), 8200) * (line((0, 0), (13.8, 0), (14.6, .012), (15.8, .05), (16.1, .085), (17.6, .06), (19.3, .07), (19.48, 0), (84.0, 0), (84.5, .085), (87.2, .080), (88.6, .056), (89.6, .024), (90.05, 0), (108, 0)))[:, None]      # and again at the window, until the foam has it all

# A television at full blast: a crowd, a jingle of nothing, and somebody talking very fast.
tv = np.zeros((N, 2), np.float32); a, b = int(38.15 * R), int(45.5 * R); crowd = band(rng.normal(size=(b - a, 2)).astype(np.float32), 350, 6500, 1); u = np.arange(b - a) / R; crowd *= (1 + .5 * np.sin(2 * np.pi * 3.1 * u) * np.sin(2 * np.pi * .43 * u) + .3 * np.sin(2 * np.pi * 7.3 * u))[:, None].astype(np.float32); crowd /= np.sqrt(np.mean(crowd ** 2))
news = load(f"{here}/../out/speech.wav") if os.path.exists(f"{here}/../out/speech.wav") else None; tv[a:b] = crowd * .062
if news is not None: s = band(np.resize(news[:int(20 * R)], (b - a, 2)), 420, 5200); tv[a:b] += s / np.sqrt(np.mean(s ** 2)) * .085 * db(-26 * say[a:b])[:, None]       # never two people talking at once
BLAST = line((38.15, 0), (38.7, .14), (39.6, 1), (40.24, 1), (40.42, 0))
tv = np.tanh(tv * 7) / 7 * (line((0, 0), (38.15, 0), (38.7, .14), (39.6, 1), (45.45, 1), (45.5, 0), (108, 0)) * db(6.5 * BLAST - 12 * say * (1 - BLAST)))[:, None]; tv = tv.astype(np.float32); music = music * db(-6 * BLAST)[:, None].astype(np.float32)

fx = np.zeros((N, 2), np.float32)
def put(x, at, gain=1., pan=0.): i = int(at * R); n = min(len(x), N - i); fx[i:i + n] += (np.stack([x[:n] * (1 - max(0, pan)), x[:n] * (1 + min(0, pan))], 1) * gain).astype(np.float32)
def thunk():
    u = np.arange(int(.55 * R)) / R; f = 128 * (42 / 128) ** np.clip(u / .13, 0, 1); body = np.sin(2 * np.pi * np.cumsum(f) / R) * np.exp(-u * 13); rattle = band(rng.normal(size=len(u)).astype(np.float32), 700, 5200) * np.exp(-u * 48) * .5; seal = low(rng.normal(size=len(u)).astype(np.float32), 420) * np.exp(-u * 26) * 1.6; return (body * .95 + rattle + seal).astype(np.float32)
def click(hz=1900, d=.03): u = np.arange(int(d * R)) / R; return (np.sin(2 * np.pi * hz * u) * np.exp(-u * 190) + rng.normal(size=len(u)) * np.exp(-u * 420) * .5).astype(np.float32)
def pipe(hz, d):
    """One gap of the organ, blown."""
    n = int((d + .5) * R); u = np.arange(n) / R; x = rng.normal(size=n).astype(np.float32); y = sum(g * sosfilt(butter(2, (hz * k * .985, hz * k * 1.015), "band", fs=R, output="sos"), x) * 7 for k, g in ((1, 1), (2, .22))) + .30 * np.sin(2 * np.pi * hz * u) + .10 * np.sin(np.pi * hz * u); return (y * np.clip(u / .03, 0, 1) * np.where(u < d, 1, np.exp(-(u - d) * 9))).astype(np.float32)
own = tidy(load(f"{SCORE}/hiss.wav")[:4 * R, 0])
def whoosh(d, up=True): n = int(d * R); u = np.linspace(0, 1, n); x = rng.normal(size=n).astype(np.float32); a, b = low(x, 600), low(own[int(rng.integers(0, R)):][:n], 6500) * .8; k = u if up else 1 - u; return ((a * (1 - k) + b * k * .7) * np.sin(np.pi * u ** (1.6 if up else .7)) ** 2).astype(np.float32)
def impact(crash=1.6):
    """A drum you feel, and a splash of the app's hiss over it."""
    n = int((crash + .1) * R); u = np.arange(n) / R; f = 62 + 105 * np.exp(-u / .035); body = np.sin(2 * np.pi * np.cumsum(f) / R) * np.exp(-u * 8.5); knock = band(rng.normal(size=n).astype(np.float32), 900, 4200) * np.exp(-u * 60) * .9; splash = low(np.resize(own, n), 7000) * np.exp(-u * 4.2 / crash) * np.clip(u / .004, 0, 1) * .15; return (np.tanh(1.5 * body) + knock + splash).astype(np.float32)
put(impact(2.0), 20.0, .40); put(impact(2.2), 74.0, .44); put(impact(1.2), 78.0, .28); [put(impact(.6), v, .24) for v in (81.0, 82.5)]; put(impact(1.4), 98.0, .20)
put(thunk(), 5.985, .62); put(thunk(), 103.985, .62); put(whoosh(1.3), 4.7, .16); put(whoosh(1.3), 102.7, .16)
for k in range(9): put(click(1500 + 70 * k), 38.22 + k * .165, .085, .3)      # the volume knob, notch by notch
put(click(1200, .05), 45.5, .22, .3)
hz = json.load(open(f"{here}/../src/data/organ.json"))["hz"]; at = lambda line_, w: next(b for a, b in words[line_]["words"] if a.lower().startswith(w)); put(pipe(hz[0], 1.05), at("note", "deep"), .088, -.35); put(pipe(hz[7], 1.15), at("note", "shallow"), .056, .35); put(click(700, .06), at("map", "worst"), .16, .2)
put(whoosh(.7), 27.45, .07); put(whoosh(.55), 58.72, .06); put(whoosh(1.6), 72.4, .07)
fx += np.stack([fftconvolve(fx[:, i], tail[:, i])[:N] for i in (0, 1)], 1).astype(np.float32) * .10

# Every line has to stand well clear of everything else where consonants live. Where one doesn't, the rest gives way there, and only there.
CLEAR_DB, MOST_DB = 13., 11.
rest = music * db(-1.5) + hiss + tv + fx; mine, busy = band(said, 1000, 4500), band(rest, 1000, 4500); give = np.zeros(N, np.float32); told = []
for k, w in words.items():
    a, b = int(w["start"] * R), int(w["end"] * R); clear = rough(mine[a:b]) - rough(busy[a:b]); need = float(np.clip(CLEAR_DB - clear, 0, MOST_DB)); give = np.maximum(give, need * np.clip(np.minimum((t - w["start"] + .22) / .22, (w["end"] + .35 - t) / .35), 0, 1).astype(np.float32)); told.append(f"{k} {clear:+.0f}" + (f" gets {need:.0f}" if need else ""))
part_ = band(rest, 800, 5200, 1); rest = rest - part_ * (1 - db(-give * 1.25))[:, None].astype(np.float32); print("voice over the rest, dB:", ", ".join(told)); print("afterwards, the closest:", min(round(float(rough(mine[int(w["start"] * R):int(w["end"] * R)]) - rough(band(rest, 1000, 4500)[int(w["start"] * R):int(w["end"] * R)])), 1) for w in words.values()), "dB")
mix = rest + said; mix[int(107.9 * R):] = 0
# Loudness for the web: -14 LUFS, true peaks under -1 dB, with a limiter that looks ahead.
def lufs(x):
    y = sosfilt([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1, -1.69065929318241, .73248077421585], [1, -2, 1, 1, -1.99004745483398, .99007225036621]], x, axis=0); n = int(.4 * R); h = int(.1 * R); c = np.cumsum(np.vstack([np.zeros((1, 2)), y ** 2]), 0); p = ((c[n::h] - c[:-n:h]) / n).sum(1); l = -.691 + 10 * np.log10(p + 1e-12); g = p[l > -70]; g = g[-.691 + 10 * np.log10(g) > -.691 + 10 * np.log10(g.mean()) - 10]; return -.691 + 10 * np.log10(g.mean())
from scipy.ndimage import maximum_filter1d, uniform_filter1d
for _ in range(3):
    mix = mix * db(-14 - lufs(mix)); up = np.abs(resample_poly(mix, 4, 1, axis=0)).max(1).reshape(-1, 4).max(1)[:N]; need = np.minimum(1, .84 / np.maximum(up, 1e-6)); g = -maximum_filter1d(-need, int(.006 * R)); mix = mix * uniform_filter1d(g, int(.005 * R))[:, None].astype(np.float32)
wf.write(f"{OUT}/sound.wav", R, (np.clip(mix, -.999, .999) * 32767).astype(np.int16)); part = lambda a, b: round(float(rough(mix[int(a * R):int(b * R)])), 1)
print("loudness", round(float(lufs(mix)), 1), "LUFS; peak", round(float(20 * np.log10(np.abs(mix).max())), 1), "| open", part(1, 4), "shut", part(8.6, 10), "gap", part(16.5, 19), "groove", part(29, 35), "finale", part(80.8, 83.8), "breath", part(19.6, 19.95), "drop", part(20, 21.5), "television", part(39.5, 40.3), "sealed", part(90.8, 91.6), "chords", part(97.3, 98), "end", part(104.5, 106))
