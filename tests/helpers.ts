import { tones } from '../src/sound/code.ts';

/** Small repeatable random generator, so a failing test fails the same way every time. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussian(rand: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
}

/** The hiss as another device would play it: started any time ago, on a slightly wrong clock. */
export function heardHiss(count: number, rate: number, startS: number, db: number, clockPpm = 0): Float32Array {
  const out = new Float32Array(count);
  const all = tones();
  const amp = 10 ** (db / 20) * Math.sqrt(2 / all.length);
  for (const tone of all) {
    const w = (2 * Math.PI * tone.hz * (1 + clockPpm * 1e-6)) / rate;
    const at = 2 * Math.PI * tone.hz * startS + tone.phase;
    const turn = 2 * Math.cos(w);
    let before = Math.cos(at - w);
    let now = Math.cos(at);
    for (let i = 0; i < count; i++) {
      out[i] += amp * now;
      const next = turn * now - before;
      before = now;
      now = next;
    }
  }
  return out;
}

/** White or pink-ish room noise at a level measured inside the hiss band's share of the spectrum. */
export function roomNoise(count: number, db: number, rand: () => number, pink = false): Float32Array {
  const out = new Float32Array(count);
  let a = 0;
  let b = 0;
  let c = 0;
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const white = gaussian(rand);
    if (pink) {
      a = 0.997 * a + 0.0296 * white;
      b = 0.985 * b + 0.0325 * white;
      c = 0.95 * c + 0.048 * white;
      out[i] = a + b + c + 0.05 * white;
    } else out[i] = white;
    sum += out[i] ** 2;
  }
  const scale = 10 ** (db / 20) / Math.sqrt(sum / count);
  for (let i = 0; i < count; i++) out[i] *= scale;
  return out;
}

export function mix(...parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts[0].length);
  for (const part of parts) for (let i = 0; i < out.length; i++) out[i] += part[i];
  return out;
}
