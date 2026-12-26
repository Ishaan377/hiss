/**
 * The hiss both phones know by heart: 96 quiet tones with silent spaces between them.
 *
 * The listening phone looks for sound at the tones and compares it with the spaces. A television or a
 * fan fills both alike, so it cancels out. Only our hiss fills one and not the other.
 */
export const BAND_LOW_HZ = 3000;
export const BAND_HIGH_HZ = 9000;
export const TONE_COUNT = 96;
/** The whole pattern repeats this often, long enough that the ear hears a hiss and not a flutter. */
export const LOOP_S = 4;

const SLOT_HZ = (BAND_HIGH_HZ - BAND_LOW_HZ) / TONE_COUNT;
/** Room kept clear at both ends of a slot, so neighbouring tones are always at least 30 Hz apart. */
const SLOT_MARGIN_HZ = 15;
/** Tallest spike allowed, as a multiple of the typical loudness. */
const SPIKE_LIMIT = 2.5;

export interface Tone {
  hz: number;
  phase: number;
}

let cached: Tone[] | undefined;

/** One tone per slot, at an irregular spot inside it. Both phones always work out the same list. */
export function tones(): Tone[] {
  if (cached) return cached;
  let state = 20261224;
  const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  cached = Array.from({ length: TONE_COUNT }, (_, i) => {
    const spot = SLOT_MARGIN_HZ + next() * (SLOT_HZ - 2 * SLOT_MARGIN_HZ);
    return {
      // Quarter-hertz steps make the loop join up exactly.
      hz: Math.round((BAND_LOW_HZ + i * SLOT_HZ + spot) * LOOP_S) / LOOP_S,
      phase: next() * 2 * Math.PI,
    };
  });
  return cached;
}

/** One loop of the hiss, ready to play over and over. */
export function renderHiss(sampleRate: number): Float32Array<ArrayBuffer> {
  const loop = sumOfTones(sampleRate, sampleRate * LOOP_S);
  const typical = Math.sqrt(loop.reduce((sum, v) => sum + v * v, 0) / loop.length);
  // Rounding off the rare tall spikes lets a small speaker play everything else much louder.
  const limit = typical * SPIKE_LIMIT;
  return loop.map((v) => 0.9 * Math.max(-1, Math.min(1, v / limit)));
}

function sumOfTones(sampleRate: number, count: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(count);
  for (const { hz, phase } of tones()) {
    const step = (2 * Math.PI * hz) / sampleRate;
    const turn = 2 * Math.cos(step);
    let before = Math.cos(phase - step);
    let now = Math.cos(phase);
    for (let i = 0; i < count; i++) {
      out[i] += now;
      const next = turn * now - before;
      before = now;
      now = next;
    }
  }
  return out;
}
