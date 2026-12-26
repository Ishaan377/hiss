"""
Whole scans of doors, windows and fridges that never existed, note by note.

Behind the door, each of the 96 notes fills the room with its own pattern of loud and quiet spots. Through the gap it goes as gap.py says,
through the solid part it leaks a little, and on the near side the phone hears both, plus the echo of its own room, plus the household.
"""
import json, os, numpy as np
from gap import C0, RHO, airflow, mouth, through
HZ = np.array(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tones.json')))); K = 2 * np.pi * HZ / C0; T, BANDS = len(HZ), 12
DX = .005; STEP = .02; READ = .08; LEAK_MM = .25; EDGES = ('top', 'right', 'bottom', 'left')
SIZES = dict(door=((.70, 1.0), (1.95, 2.15)), window=((.5, 1.4), (.5, 1.5)), fridge=((.48, .75), (.55, 1.4)))

def smooth(r, n, every, size):
    """A wandering line: random values `every` so often, joined up smoothly."""
    m = max(2, int(np.ceil(n / every)) + 2); return np.interp(np.arange(n) / every, np.arange(m), r.normal(0, size, m))
def field(r, x, waves=18):
    """A room full of echoes along a line: for every note, waves from all over. Power 1 on average. Notes by places."""
    c = r.uniform(-1, 1, (T, waves)); a = (r.normal(size=(T, waves)) + 1j * r.normal(size=(T, waves))) / np.sqrt(2 * waves); turn = (K[:, None] * c)[:, :, None].astype(np.float32) * np.asarray(x, np.float32); return np.einsum('tw,twx->tx', a.astype(np.complex64), np.cos(turn) + 1j * np.sin(turn))

def path_of(r, kind, edge):
    """The way through: a list of (width compared with the gap, depth). Straight, or stepped where the door meets its stop."""
    if kind == 'fridge': return [(1., r.uniform(.008, .016)), (r.uniform(1.5, 5), r.uniform(.02, .05))]
    deep = r.uniform(.033, .048) if kind == 'door' else r.uniform(.018, .06)
    if edge == 'bottom' and kind == 'door' or r.random() < .3: return [(1., deep)]
    s = r.uniform(.35, .75); return [(1., deep * s), (r.uniform(.6, 1.7), deep * (1 - s))]

def widths(r, kind, edge, n, sealed=False):
    """How wide the gap is at every half centimetre, in millimetres. A good seal still leaves a hair."""
    w = np.exp(np.log(r.uniform(.004, .05)) + smooth(r, n, 30, .35)); count = 0 if sealed else r.choice([0, 1, 2], p=[.42, .40, .18]); bottom = edge == 'bottom' and kind == 'door'; x = np.arange(n) * DX
    for _ in range(count):
        big = np.exp(r.uniform(np.log(.3), np.log(10 if bottom else 6))); long = r.uniform(.05, .6) if r.random() > (.45 if bottom else .12) else 2.5; a = r.uniform(-.05, max(.01, n * DX - min(long, .4))); s = np.clip((x - a) / max(.005, r.uniform(.005, .5) * long), 0, 1) * np.clip((a + long - x) / max(.005, r.uniform(.005, .5) * long), 0, 1); lean = 1 + r.uniform(-.8, .8) * (np.clip((x - a) / long, 0, 1) - .5); w = np.maximum(w, big * s ** .7 * lean)
    return np.maximum(w, .003)

def home(r, hard=False):
    """Everything that stays the same for one whole scan: the thing, the two phones, the two rooms."""
    kind = r.choice(['door', 'window', 'fridge'], p=[.45, .3, .25]); (a, b), (c, d) = SIZES[kind]; octave = np.log2(HZ / 5200); phones = np.zeros(T); steps = np.arange(T) / 8
    phones = np.interp(steps, np.arange(14), r.normal(0, r.uniform(1, 5), 14)) + r.uniform(-9, 2) * np.maximum(0, octave) + r.uniform(-4, 4) * octave
    dull = dict(door=(20, 35), window=(23, 37), fridge=(26, 44))[kind]; solid = r.uniform(*dull) + r.uniform(0, 7) * octave - r.uniform(0, 8) * np.exp(-((octave - r.uniform(-1.4, .6)) / .22) ** 2) + np.interp(steps, np.arange(14), r.normal(0, 1.2, 14))
    soak = r.uniform(5, 25); hush = r.uniform(-34, -4); noise = hush + r.uniform(-7, 1) * octave + np.interp(steps, np.arange(14), r.normal(0, 1.5, 14))
    return dict(kind=kind, sealed=r.random() < .13, w=r.uniform(a, b), h=r.uniform(c, d), phones=10 ** (phones / 20), solid=10 ** (-solid / 20), noise_db=noise - r.uniform(16, 30), soak=soak, direct=r.uniform(0, .75) if r.random() < .6 else 0., back=r.uniform(.15, 1.2), stands=r.uniform(.2, .8), drops=r.uniform(.04, .45) if r.random() < .35 else 0., near=r.uniform(.006, .025), speed=np.exp(r.uniform(np.log(.06), np.log(.24))), wobble=r.uniform(.05, .8), scrape=r.uniform(-8, 26) if r.random() < .6 else None, agc=r.uniform(.15, .6) if r.random() < .25 else 0., talk=r.random() < .3) | (dict(near=r.uniform(.025, .045), speed=r.uniform(.24, .36), wobble=r.uniform(.8, 1.2), scrape=r.uniform(18, 32), soak=r.uniform(2.5, 5), noise_db=noise - r.uniform(8, 16)) if hard else {})

def heard(r, p, noise):
    """What the meter makes of one reading: 96 powers with the room taken off, and the room."""
    n = (r.normal(size=p.shape) + 1j * r.normal(size=p.shape)) * np.sqrt(noise / 3); got = np.abs(p + n) ** 2 + r.exponential(1, p.shape) * noise / 3 - noise * (1 + .18 * r.normal(size=p.shape)); return got

def edge(r, H, name, total=None):
    """One slide along one edge. Gives the readings, and the truth."""
    long = H['w'] if name in ('top', 'bottom') else H['h']; n = int(round(long / DX)); x = np.arange(n) * DX; w = widths(r, H['kind'], name, n, H['sealed']); path = path_of(r, H['kind'], name); corner = H['kind'] == 'door' and name == 'bottom'
    grid = np.exp(np.linspace(np.log(.003), np.log(14), 64)) / 1000; U = np.zeros((64, T), complex); Z = np.zeros((64, T)); f = HZ[None]; g = grid[:, None]
    out, z = through(f, [(g * s, d) for s, d in path], corner); U[:], Z[:] = out, np.real(z)
    at = np.interp(np.log(w / 1000), np.log(grid), np.arange(64)); lo = np.minimum(at.astype(int), 62); t = (at - lo)[:, None]; mag = np.exp((1 - t) * np.log(np.abs(U[lo])) + t * np.log(np.abs(U[lo + 1]))); ph = np.exp(1j * np.angle(U[lo + (t[:, 0] > .5)])); flow = (mag * ph).T      # notes by places
    straight = np.exp(-1j * K[:, None] * np.sqrt((x[None] - H['stands'] * long) ** 2 + H['back'] ** 2)); push = (np.sqrt(1 - H['direct']) * field(r, x) + np.sqrt(H['direct']) * straight) * np.sqrt(4 if corner else 2) * H['phones'][:, None]; flow = flow * push; power = (np.abs(flow) ** 2 * Z[lo].T).sum(1) * DX
    # The hand: about steady, with drift, stops and starts, and a changing distance.
    seconds = max(1.4, long / H['speed']); reads = max(8, int(seconds / READ)); fine = 2 * reads + 1; u = np.linspace(0, 1, fine); push_ = np.exp(smooth(r, fine, max(4, fine / 7), .55 * H['wobble'])); s = np.r_[0, np.cumsum((push_[1:] + push_[:-1]) / 2)]; s = s / s[-1] * long * (1 + r.normal(0, .015)) + r.normal(0, .013); s = np.clip(s, -.02, long + .02)
    d = H['near'] * np.exp(smooth(r, fine, 8, .35 * (.4 + H['wobble']))) + .02 * (smooth(r, fine, 10, 1) > 2.1); reach = int(.18 / DX); mid = np.clip((s / DX).astype(int), 0, n - 1); idx = mid[:, None] + np.arange(-reach, reach + 1); ok = (idx >= 0) & (idx < n); idx = np.clip(idx, 0, n - 1); R = np.sqrt((s[:, None] - x[idx]) ** 2 + d[:, None] ** 2)
    turn = K[:, None, None].astype(np.float32) * R.astype(np.float32); G = (np.cos(turn) - 1j * np.sin(turn)) * (ok / R).astype(np.float32); p = 1j * K[:, None] * RHO * C0 / 2 / np.pi * DX * np.einsum('tfi,tfi->tf', G, flow.astype(np.complex64)[:, idx])
    leaf = field(r, s) * (H['solid'] * H['phones'])[:, None]; back = np.sqrt(4 * RHO * C0 * (power * r.uniform(1, 2.5) + H['w'] * H['h'] * (H['solid'] * H['phones']) ** 2 / 4 / RHO / C0) / H['soak'])
    p = p + leaf + field(r, s, 10) * back[:, None]; p = p[:, :fine]
    # Each reading covers about two centimetres of movement.
    loud = 10 ** (H['noise_db'] / 10); rub = np.zeros(reads); q = 0.
    for i in range(reads): q = r.random() if r.random() < .12 else q * .7; rub[i] = q
    base = np.mean((H['solid'] * H['phones']) ** 2); tilt = 2 ** (r.uniform(-4, 1) * np.log2(HZ / 5200) / 3); N = loud[None] * (1 + (3 * np.maximum(0, smooth(r, reads, 5, 1))[:, None] if H['talk'] else 0)) * np.ones((reads, 1))
    if H['scrape'] is not None: N = N + base * 10 ** (H['scrape'] * rub[:, None] / 10) * (rub[:, None] > .05) * tilt
    j = 2 * np.arange(reads) + 1; got = sum(k * heard(r, p[:, j + o].T, N) for k, o in ((.25, -1), (.5, 0), (.25, 1)))
    gain = np.ones(reads)
    if H['agc']: lev = 10 * np.log10(np.maximum((np.abs(p[:, j]) ** 2).mean(0) + N.mean(1), 1e-20)); slow = np.zeros(reads); slow[0] = lev[0]; [slow.__setitem__(i, slow[i - 1] + (lev[i] - slow[i - 1]) * .07) for i in range(1, reads)]; gain = 10 ** (-H['agc'] * (slow - slow[0]) / 10)
    # A busy phone misses readings, and the last moment before letting go nearly always.
    keep = r.random(reads) >= H['drops']; keep[-r.integers(1, 3):] &= r.random() < .5; keep[:r.integers(0, 2)] = False; keep[reads // 2] = True; when = (np.arange(reads) + .5) / reads
    return dict(edge=name, long=long, got=(got * gain[:, None])[keep], noise=(N * gain[:, None])[keep], times=when[keep], room=N, where=s[j][keep], w=w, path=path, back=back, power=power, p=p, gain=gain, seconds=reads * READ)

def middle(r, H, back):
    """Three seconds against the solid part, away from any edge."""
    k = 34; spot = np.cumsum(r.normal(0, .0006, k)); p = field(r, spot) * (H['solid'] * H['phones'])[:, None] + field(r, spot, 10) * back[:, None]; N = np.ones((k, 1)) * 10 ** (H['noise_db'] / 10)[None]; m_ = heard(r, p.T, N), N; H['middle_p'] = p; return m_

def bands(got, noise):
    """Twelve groups of eight notes. A note far louder than its neighbours is an alarm or a kettle, not us."""
    g = got.reshape(len(got), BANDS, 8); v = noise.reshape(len(noise), BANDS, 8); m = np.sort(np.maximum(g + v, 0), 2)[:, :, 4:5]; keep = (g + v) <= 8 * m; c = np.maximum(keep.sum(2), 1); return (g * keep).sum(2) / c, (v * keep).sum(2) / c
def whole(got, noise):
    """The one number the first version of Hiss used."""
    a = np.maximum(got + noise, 0); keep = a <= 8 * np.sort(a, 1)[:, T // 2:T // 2 + 1]; c = keep.sum(1); o = (got * keep).sum(1) / c; v = (noise * keep).sum(1) / c; return o, v, (o + v) / np.maximum(v, 1e-30) > 1.3

def scan(seed, hard=False):
    r = np.random.default_rng(seed); H = home(r, hard); es = [edge(r, H, e) for e in EDGES]; back = np.sqrt(sum(e['back'] ** 2 for e in es) / 4); m = middle(r, H, back); return H, es, m
if __name__ == '__main__':
    import time; t = time.time(); H, es, m = scan(1); print(round(time.time() - t, 2), 's', H['kind'], round(H['speed'], 2)); so, sn, sh = whole(*m); base = np.median(so)
    for e in es:
        o, v, h = whole(e['got'], e['noise']); db = 10 * np.log10(np.maximum(o, base * .05) / base); print(e['edge'], f"{e['long']:.2f} m, widest {e['w'].max():.2f} mm;", 'dB over solid:', np.round(np.interp(np.linspace(0, len(db) - 1, 14), np.arange(len(db)), db)).astype(int), 'mm:', np.round(np.interp(np.linspace(0, e['long'], 14), np.arange(len(e['w'])) * DX, e['w']), 1))
