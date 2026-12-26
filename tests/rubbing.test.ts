import { describe, expect, it } from 'vitest';
import { scanFrom, slideFrom, solidFrom } from '../src/scan/build.ts';
import { buildProfile, findLeaks } from '../src/scan/profile.ts';
import { EDGES, USUAL_SIZE, type Edge } from '../src/scan/types.ts';
import { hissBeside, type SimGap } from '../src/sim/door.ts';
import { seeded } from '../src/sim/random.ts';
import { renderHiss } from '../src/sound/code.ts';
import { HissMeter, WINDOW_S } from '../src/sound/meter.ts';

const RATE = 48_000;
const SECONDS = 6;
const hiss = renderHiss(RATE);
const door = USUAL_SIZE.window;

/** What the microphone hears on one edge: hiss through the glass and the gaps, a room, and a phone that scrapes and knocks. */
function sound(edge: Edge | null, gaps: SimGap[], scrape: number, seed: number): Float32Array {
  const random = seeded(seed);
  const out = new Float32Array(RATE * SECONDS);
  const length = edge === 'left' || edge === 'right' ? door.heightCm : door.widthCm;
  let rub = 0;
  let knock = 0;
  let loud = 0;
  for (let i = 0; i < out.length; i++) {
    if (i % 2400 === 0) {
      loud = Math.sqrt(hissBeside(edge ?? 'top', edge ? (i / out.length) * length : 0, edge ? gaps : []));
      rub = edge && random() < 0.25 ? random() : rub * 0.75;
      if (edge && random() < 0.06) knock = 1;
    }
    knock *= 0.996;
    out[i] = hiss[i % hiss.length] * 0.1 * loud + (random() * 2 - 1) * (0.0006 + scrape * rub ** 2 + scrape * 4 * knock);
  }
  return out;
}

function scan(gaps: SimGap[], scrape: number, seed: number) {
  const meter = new HissMeter(RATE);
  const size = Math.round(RATE * WINDOW_S);
  const listen = (heard: Float32Array) =>
    Array.from({ length: Math.floor((heard.length - size) / 3840) }, (_, i) => ({
      ...meter.read(heard.subarray(i * 3840, i * 3840 + size)),
      time: ((i * 3840 + size / 2) / RATE) * 1000,
    }));
  const solid = solidFrom(listen(sound(null, [], 0, seed)));
  const slides = EDGES.map((edge, i) => slideFrom(edge, listen(sound(edge, gaps, scrape, seed * 10 + i)), 0, SECONDS * 1000)!);
  return findLeaks(buildProfile(scanFrom(door, solid, slides, new Date(0))));
}

describe('a phone that scrapes along the frame, as real sound through the real meter', () => {
  it.each([1, 2, 3, 4])('finds no leaks in a sealed window (%i)', (seed) => {
    expect(scan([], 0.2, seed)).toEqual([]);
  });

  it('still finds the real gap, and only that one', () => {
    const leaks = scan([{ edge: 'right', fromCm: 40, toCm: 70, widthMm: 2.5 }], 0.2, 5);
    expect(leaks.map((l) => l.edge)).toEqual(['right']);
    expect(Math.abs((leaks[0].fromCm + leaks[0].toCm) / 2 - 55)).toBeLessThan(8);
  });
});
