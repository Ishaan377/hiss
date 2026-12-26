"""One simulated window with four gaps, scanned by an ordinary hand in an ordinary room. Kept as the app would have kept it."""
import json, numpy as np, scans, make_scans as m
GAPS = dict(top=(.12, .58, 1.6), right=(.70, 1.20, 3.4), bottom=(0, .34, 2.4), left=(.30, .52, .8))
def widths(r, kind, edge, n, sealed=False):
    x = np.arange(n) * scans.DX; a, b, mm = GAPS[edge]; s = np.clip((x - a) / .04 + (a <= 0), 0, 1) * np.clip((b - x) / .04 + (b >= n * scans.DX - .01), 0, 1); return np.maximum(.02, mm * s * (1 + .15 * np.sin(x * 9)))
scans.widths = widths; r = np.random.default_rng(12); H = scans.home(r); H.update(kind='window', w=1.0, h=1.2, sealed=False, agc=0, scrape=2, talk=True, wobble=.25, speed=.13, near=.012, direct=.3, drops=0., noise_db=H['noise_db'] - 4)
es = [scans.edge(r, H, e) for e in scans.EDGES]; mid = scans.middle(r, H, np.sqrt(sum(e['back'] ** 2 for e in es) / 4)); base, margin = m.solid(mid); so, sn, sh = scans.whole(*mid); db = lambda v: round(float(10 * np.log10(max(v, 1e-14))), 1); edges = []
for e in es:
    g, v = scans.bands(e['got'], e['noise']); o, n, h = scans.whole(e['got'], e['noise']); k = round(e['long'] / .02); at = e['times']; rows = []
    for i in range(k): w = np.where(np.floor(at * k) == i)[0]; w = w if len(w) else [int(np.abs(at * k - i - .5).argmin())]; rows.append(dict(ours=[float(f'{q:.3g}') for q in g[w].mean(0) / base], room=[float(f'{q:.3g}') for q in v[w].mean(0) / base]))
    edges.append(dict(edge=e['edge'], seconds=round(e['seconds'], 1), samples=[dict(at=round(float(a), 3), level=db(x), noise=db(y)) for a, x, y in zip(at, o, n)], rows=rows))
json.dump(dict(id='example', when='2026-12-26T12:00:00.000Z', shape=dict(kind='window', name='Window', widthCm=100, heightCm=120), solidDb=db(np.median(so)), solidHeard=bool(sh.mean() > .5), heardShare=1, simulated=True, margin=[round(float(q) * 20, 1) for q in margin], edges=edges), open('../src/data/example.json', 'w'), separators=(',', ':')); print('heard the solid part:', sh.mean())
