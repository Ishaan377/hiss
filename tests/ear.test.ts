import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import example from '../src/data/example.json' with { type: 'json' };
import { Ear, rowsFrom, solidBands } from '../src/scan/ear.ts';
import { leaksIn, readScan } from '../src/scan/read.ts';
import type { Scan } from '../src/scan/types.ts';
import { howMuchAir, howWide } from '../src/scan/words.ts';
import { airflow } from '../src/sim/gap.ts';
import { renderHiss, tones } from '../src/sound/code.ts';
import { BANDS, HissMeter, WINDOW_S } from '../src/sound/meter.ts';

const ear = new Ear(JSON.parse(readFileSync('src/data/ear.json', 'utf8')));
const scan = example as unknown as Scan;

describe('the network', () => {
  it('gives the same answers here as where it was trained', () => {
    const papers = JSON.parse(readFileSync('tests/ear-check.json', 'utf8')) as { n: number; x: number[]; y: number[] }[];
    for (const { n, x, y } of papers) {
      const out = ear.run(Float32Array.from(x), n);
      y.forEach((v, i) => expect(Math.abs(out[i] - v)).toBeLessThan(0.02));
    }
  });

  it('reads the example window: four gaps, the widest first, each about as wide as it was made', () => {
    const { leaks, air } = readScan(scan, ear);
    expect(leaks.map((l) => l.edge)).toEqual(['right', 'bottom', 'top', 'left']);
    const made = { right: 3.4, bottom: 2.4, top: 1.6, left: 0.8 };
    for (const l of leaks) {
      expect(l.widthMm![0]).toBeLessThan(made[l.edge] * 1.25);
      expect(l.widthMm![1]).toBeGreaterThan(made[l.edge] / 1.25);
    }
    expect(air).toBeGreaterThan(3);
  });

  it('falls back to loudness when a phone can’t hear every band', () => {
    const { margin: _, ...plain } = scan;
    const { leaks } = readScan(plain, ear);
    expect(leaks.length).toBeGreaterThan(1);
    expect(leaks.every((l) => l.widthMm === undefined)).toBe(true);
  });

  it('needs two steps in a row before it calls something a leak', () => {
    const heard = (chance: number[]) => ({ chance, widthMm: chance.map(() => 1), within: chance.map(() => 1.3), air: chance.map(() => 1) });
    expect(leaksIn(heard([0, 0, 0.95, 0, 0]), 'top')).toEqual([]);
    expect(leaksIn(heard([0, 0.95, 0.95, 0, 0]), 'top')).toHaveLength(1);
    expect(leaksIn(heard([0.95, 0.9, 0.2, 0.9, 0.95]), 'top')).toHaveLength(1);
    // Half sure all the way along is not enough.
    expect(leaksIn(heard([0.6, 0.7, 0.6, 0.7, 0.6]), 'top')).toEqual([]);
  });
});

describe('hearing in twelve bands', () => {
  const RATE = 48_000;
  const size = Math.round(RATE * WINDOW_S);
  it('hears which part of the hiss a gap favours', () => {
    const meter = new HissMeter(RATE);
    const sound = new Float32Array(size);
    const loud = (i: number) => (Math.floor(i / 8) === 3 ? 0.03 : 0.01);
    tones().forEach(({ hz, phase }, i) => {
      for (let k = 0; k < size; k++) sound[k] += loud(i) * Math.cos((2 * Math.PI * hz * k) / RATE + phase);
    });
    const { ours } = meter.read(sound).bands!;
    expect(ours).toHaveLength(BANDS);
    expect(ours.indexOf(Math.max(...ours))).toBe(3);
    expect(10 * Math.log10(ours[3] / ours[8])).toBeCloseTo(9.5, 0);
  });
  it('gives up on bands when the microphone stops at 8 kHz', () => {
    expect(new HissMeter(16_000).read(new Float32Array(2560)).bands).toBeUndefined();
  });
  it('compares every step with the solid part', () => {
    const hiss = renderHiss(RATE);
    const meter = new HissMeter(RATE);
    const at = (loud: number, i: number) => ({ ...meter.read(hiss.subarray(i * 3840, i * 3840 + size).map((v) => v * loud)), time: i * 80 + 40 });
    const solid = solidBands(Array.from({ length: 30 }, (_, i) => at(0.01, i)))!;
    const rows = rowsFrom(Array.from({ length: 30 }, (_, i) => at(i < 15 ? 0.01 : 0.1, i)), 0, 2400, 40, solid)!;
    expect(rows).toHaveLength(20);
    expect(rows[2].ours[5]).toBeCloseTo(1, 1);
    expect(rows[17].ours[5]).toBeGreaterThan(80);
  });
});

describe('air through a crack', () => {
  // Width and depth in mm, and what Baker, Sharples and Ward worked out from their measurements of 1987, at 4 pascals.
  it.each([
    [1.4, 152, 1.22],
    [3.05, 152, 10.0],
    [1.79, 50, 6.28],
    [3.2, 50, 18.42],
  ])('a real one %s mm wide and %s deep', (width, depth, measured) => {
    expect(airflow(width, depth) / measured).toBeGreaterThan(0.75);
    expect(airflow(width, depth) / measured).toBeLessThan(1.25);
  });
});

describe('saying it plainly', () => {
  it('gives widths as a range', () => {
    expect(howWide([0.9, 2.2])).toBe('roughly 1 to 2 mm wide');
    expect(howWide([1.9, 2.1])).toBe('about 2 mm wide');
  });
  it('turns air into bedrooms', () => {
    expect(howMuchAir(0.4)).toContain('less than a cubic metre');
    expect(howMuchAir(10)).toContain('about every 3 hours');
    expect(howMuchAir(30)).toContain('about once an hour');
  });
});
