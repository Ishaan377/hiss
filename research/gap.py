"""
What a gap does to sound and to air. Nothing here is fitted to any measurement.

Sound: air in a narrow slit drags on its walls and swaps heat with them (Zwikker and Kosten), so the slit is a lossy pipe,
open at both ends into a room. Steps in the path, like a door's rebate, are pipes joined end to end. A pipe has notes:
the hiss slips through best where half waves fit its depth.
Air: Baker, Sharples and Ward 1987, a drag part and a turbulent part.
"""
import json, os, numpy as np
RHO, C0, MU, GAMMA, P0, CP, KAPPA = 1.204, 343.2, 1.825e-5, 1.4, 101325., 1005., .0257

def pipe(f, w, d):
    """Transfer matrix of one straight stretch: width w, depth d, in metres. Per metre of length along the door."""
    om = 2 * np.pi * f; a = w / 2; kv = np.sqrt(1j * om * RHO / MU) * a; kt = np.sqrt(1j * om * RHO * CP / KAPPA) * a
    th = lambda q: np.where(np.real(q) > 18, 1., np.tanh(np.where(np.real(q) > 18, 0, q))); drag = 1 - th(kv) / kv; heat = 1 - th(kt) / kt; rho = RHO / drag; K = GAMMA * P0 / (GAMMA - (GAMMA - 1) * heat)
    k = om * np.sqrt(rho / K); Z = np.sqrt(rho * K) / w; return np.cos(k * d), 1j * Z * np.sin(k * d), 1j * np.sin(k * d) / Z, np.cos(k * d)

def mouth(f, w, corner=False):
    """What the room does to the end of a slit in a big flat wall, or in a corner where the floor acts as a mirror."""
    k = 2 * np.pi * f / C0; W = w * (2 if corner else 1); z = RHO * C0 * (k * W / 2 + 1j * k * W / np.pi * (np.log(2 / (k * W)) + 1.5 - .5772)); return z / w

def through(f, path, corner=False):
    """Flow out of the gap for a pressure of 1 on the wall outside, per metre. `path` is a list of (width, depth) in metres."""
    A = (1., 0., 0., 1.)
    for w, d in path: B = pipe(f, w, d); A = (A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3])
    z1, z2 = mouth(f, path[0][0], corner), mouth(f, path[-1][0], corner); return 1 / (A[0] * z2 + A[1] + z1 * (A[2] * z2 + A[3])), z2

def insulation(f, w, d, corner=False):
    """Sound reduction in dB, as laboratories measure it: sound arriving from everywhere, power counted per area of slit."""
    U, z = through(f, [(w, d)], corner); return -10 * np.log10(np.abs(U) ** 2 * np.real(z) * 8 * (2 if corner else 1) * RHO * C0 / w)

def airflow(w, d, bends=0, pascal=4.):
    """Air through a crack, in cubic metres an hour for each metre of its length."""
    A = 12 * MU * d / w ** 3; B = RHO * (1.5 + bends) / (2 * w ** 2); return 3600 * (-A + np.sqrt(A * A + 4 * B * pascal)) / (2 * B)

# Straight cracks from table 3 of Baker, Sharples and Ward: width and depth in mm, and the A and B they measured on half a metre.
CRACKS = [(c['widthMm'], c['depthMm'], c['A'], c['B']) for c in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'measured_cracks.json')))]

def third(f): return np.linspace(f * 2 ** (-1 / 6), f * 2 ** (1 / 6), 25)
def lab(f, w, d, corner): return -10 * np.log10(np.mean(10 ** (-insulation(third(f), w, d, corner) / 10)))

if __name__ == '__main__':
    data = json.load(open('measured_slits.json')); print('sound through real slits, 1 kHz and up. Labs disagree with each other by several dB.')
    for name, pts in data.items():
        w, d = [float(v) / 1000 for v in name.split()[0].split('x')]; f = np.array([int(k) for k in pts if int(k) >= 1000]); m = np.array([pts[str(k)] for k in f]); p = np.array([lab(k, w, d, w < .002) for k in f])
        print(f'  {name:32s} loudest near {f[m.argmin()]} Hz, model {f[p.argmin()]}; off by {np.sqrt(np.mean((p - m) ** 2)):.1f} dB, shape alone {np.std(p - m):.1f} dB')
    labs = [np.array([data[k].get(str(f), np.nan) for f in (1000, 1250, 1600, 2000, 2500, 3150)]) for k in data if k.startswith('2x50')]; print('  the three labs on the same 2 x 50 mm slit differ by', np.round([np.sqrt(np.nanmean((a - b) ** 2)) for i, a in enumerate(labs) for b in labs[:i]], 1), 'dB')
    e = []
    for w, d, A, B in CRACKS: q = 2 * 3600 * (-A + np.sqrt(A * A + 4 * B * 4)) / (2 * B); e.append(airflow(w / 1000, d / 1000) / q - 1)
    print('air through 15 real cracks at 4 Pa: typically off by', f'{100 * np.median(np.abs(e)):.0f}%, worst {100 * np.max(np.abs(e)):.0f}%')
    print('\nfor a door 40 mm deep: width, what passes at 3, 4.3, 6, 9 kHz in dB, and air at 4 Pa')
    for w in (.2, .5, 1, 2, 4): print(f'  {w} mm', np.round(-insulation(np.array([3000., 4300, 6000, 9000]), w / 1000, .04), 1), f'{airflow(w / 1000, .04):.1f} m3/h each metre')
