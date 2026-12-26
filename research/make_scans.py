"""Turns simulated scans into what the network sees. python make_scans.py <to learn from> <for the exam> <for the harsh exam>"""
import os; os.environ['OMP_NUM_THREADS'] = os.environ['OPENBLAS_NUM_THREADS'] = '1'
import json, sys, time, numpy as np
from concurrent.futures import ProcessPoolExecutor
import scans; from gap import airflow; from scans import BANDS, DX, EDGES, STEP
KINDS, LONGEST, CHANNELS = ('door', 'window', 'fridge'), 110, 41

def solid(m):
    """The solid part, band by band. Where the room drowns it, the room sets the floor."""
    g, v = scans.bands(*m); g, v = np.median(g, 0), np.median(v, 0); return np.maximum(g, .25 * v), np.clip(10 * np.log10(np.maximum(g, .05 * v) / v), -10, 30) / 20
def inputs(e, base, margin, kind):
    """One edge as rows of numbers, a column for every 2 cm. src/scan/ear.ts does exactly the same."""
    g, v = scans.bands(e['got'], e['noise']); n = max(1, round(e['long'] / STEP)); at = e['times'] * n; X = np.zeros((CHANNELS, n), np.float32)
    for i in range(n):
        w = np.where((at >= i) & (at < i + 1))[0]; w = w if len(w) else [int(np.abs(at - i - .5).argmin())]; a, b = g[w].mean(0), v[w].mean(0)
        X[:12, i] = np.clip(10 * np.log10(np.maximum(a, .05 * base) / base), -13, 40) / 20; X[12:24, i] = np.clip(10 * np.log10(np.maximum(b, 1e-3 * base) / base), -30, 40) / 20
    X[24:36] = margin[:, None]; X[36 + KINDS.index(kind)] = 1; X[39] = kind == 'door' and e['edge'] == 'bottom'; X[40] = 1; return X
def truth(e, n):
    """How wide the gap really was where the hand really was, and how much air a metre of it lets through. Both as powers of ten."""
    deep, bends = sum(d for _, d in e['path']), len(e['path']) - 1; a = spots(e, n, np.log10(e['w'])); b = spots(e, n, np.log10(np.maximum(airflow(e['w'] / 1000, deep, bends), 1e-4))); return np.stack([a, b])
def spots(e, n, lw):
    at = e['times'] * n; lw = lw[np.clip((e['where'] / DX).astype(int), 0, len(lw) - 1)]; return np.array([lw[w].mean() if len(w := np.where((at >= i - .25) & (at < i + 1.25))[0]) else lw[int(np.abs(at - i - .5).argmin())] for i in range(n)], np.float32)
def short(a): return np.array([float(f'{v:.4g}') for v in np.ravel(a)]).reshape(np.shape(a)).tolist()
def job(a):
    seed, keep, hard = a; H, es, m = scans.scan(seed, hard); base, margin = solid(m); out = []; full = []
    for e in es:
        x = inputs(e, base, margin, H['kind']); n = x.shape[1]; X = np.zeros((CHANNELS, LONGEST), np.float16); Y = np.full((2, LONGEST), -4, np.float16); X[:, :n] = x; Y[:, :n] = truth(e, n); out.append((X, Y, n))
        if keep:
            g, v = scans.bands(e['got'], e['noise']); o, nn, h = scans.whole(e['got'], e['noise']); full.append(dict(edge=e['edge'], cm=round(e['long'] * 100, 1), ms=round(e['seconds'] * 1000), t=np.round(e['times'] * e['seconds'] * 1000).tolist(), g=short(g), v=short(v), o=short(o), n=short(nn), h=h.tolist(), w=np.round(e['w'], 3).tolist(), path=e['path']))
    if keep: o, nn, h = scans.whole(*m); g, v = scans.bands(*m); full = dict(seed=seed, kind=H['kind'], w=H['w'], h=H['h'], edges=full, middle=dict(g=short(g), v=short(v), o=short(o), n=short(nn), h=h.tolist()), agc=H['agc'], scrape=H['scrape'])
    return out, full
if __name__ == '__main__' and len(sys.argv) == 2:       # practice papers, for choosing how sure to be. Neither exam is touched.
    with ProcessPoolExecutor(14) as ex, open('../out/practice.jsonl', 'w') as f: [f.write(json.dumps(g[1]) + '\n') for g in ex.map(job, [(3 * 10 ** 7 + s, True, s % 5 == 0) for s in range(int(sys.argv[1]))], chunksize=4)]
elif __name__ == '__main__':
    a, b, c = (int(v) for v in sys.argv[1:4]); t = time.time(); jobs = [(s, False, False) for s in range(a)] + [(10 ** 7 + s, True, False) for s in range(b)] + [(2 * 10 ** 7 + s, True, True) for s in range(c)]
    with ProcessPoolExecutor(14) as ex: got = list(ex.map(job, jobs, chunksize=4))
    for name, part in (('learn', got[:a]), ('exam', got[a:a + b])): es = [e for g in part for e in g[0]]; np.savez(f'../out/{name}.npz', X=np.array([e[0] for e in es]), Y=np.array([e[1] for e in es]), n=np.array([e[2] for e in es]))
    for name, part in (('exam', got[a:a + b]), ('hard', got[a + b:])):
        with open(f'../out/{name}.jsonl', 'w') as f: [f.write(json.dumps(g[1]) + '\n') for g in part]
    print(f'{a} + {b} + {c} scans in {time.time() - t:.0f} s')
