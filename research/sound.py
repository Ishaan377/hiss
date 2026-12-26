"""Turns unseen scans into real sound, so the app can be tested from its ear to its map. python sound.py <scans> <speech.wav>"""
import os; os.environ['OMP_NUM_THREADS'] = os.environ['OPENBLAS_NUM_THREADS'] = '1'
import json, sys, wave, numpy as np
from concurrent.futures import ProcessPoolExecutor
import scans; from scans import HZ, T
RATE = 48000
def render(p, every, seconds, noise, r, speech, gain):
    """Each note with the strength and phase it has as the hand moves. `noise` is its power beside each note, reading by reading."""
    n = int(seconds * RATE); t = np.arange(n) / RATE; knots = np.arange(p.shape[1]) * every; out = np.zeros(n); lead = r.uniform(0, 4)
    for i in range(T): a = np.interp(t, knots, p[i].real) + 1j * np.interp(t, knots, p[i].imag); out += np.sqrt(2) * np.real(a * np.exp(2j * np.pi * HZ[i] * (t + lead)))
    f = np.fft.rfftfreq(n, 1 / RATE); usual = np.median(noise, 0); order = np.argsort(HZ); shape = np.interp(f, HZ[order], usual[order]); hush = np.fft.irfft(np.fft.rfft(r.normal(size=n)) * np.sqrt(shape * RATE / 2 / 18), n); swell = np.sqrt(np.interp(t, (np.arange(len(noise)) + .5) * seconds / len(noise), noise.mean(1) / usual.mean())); hush *= swell
    if speech is not None: k = r.integers(0, len(speech) - n) if len(speech) > n else 0; s = np.resize(speech[k:], n); hush = hush + s / np.sqrt(np.mean(s ** 2)) * np.sqrt(np.mean(hush ** 2)) * 4
    return (out + hush) * np.interp(t, (np.arange(len(gain)) + .5) * seconds / len(gain), np.sqrt(gain))
def job(a):
    k, path = a; seed = 4 * 10 ** 7 + k; H, es, m = scans.scan(seed); r = np.random.default_rng(seed + 1); speech = None
    if k % 3 == 0: w = wave.open(path); speech = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float)
    parts = [render(H['middle_p'], .08, 34 * .08, m[1], r, speech, np.ones(34))] + [render(e['p'], .04, e['seconds'], e['room'], r, speech, e['gain']) for e in es]; peak = max(np.abs(q).max() for q in parts); np.concatenate([(q / peak * 26000 + r.normal(0, .5, len(q))).astype(np.int16) for q in parts]).tofile(f'../out/sound/{k}.pcm')
    return dict(k=k, kind=H['kind'], w=H['w'], h=H['h'], agc=H['agc'], talk=k % 3 == 0, middle=len(parts[0]), edges=[dict(edge=e['edge'], cm=round(e['long'] * 100, 1), samples=len(q), w=np.round(e['w'], 3).tolist(), path=e['path']) for e, q in zip(es, parts[1:])])
if __name__ == '__main__':
    os.makedirs('../out/sound', exist_ok=True)
    with ProcessPoolExecutor(12) as ex, open('../out/sound/list.jsonl', 'w') as f: [f.write(json.dumps(x) + '\n') for x in ex.map(job, [(k, sys.argv[2]) for k in range(int(sys.argv[1]))])]
