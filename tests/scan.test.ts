import { describe, expect, it } from 'vitest';
import { buildProfile, compareScans, findLeaks, STEP_CM } from '../src/scan/profile.ts';
import { USUAL_SIZE, type Scan } from '../src/scan/types.ts';
import { whatToDo, whereIs } from '../src/scan/words.ts';
import { simulateScan, slitPasses, type SimGap } from '../src/sim/door.ts';

const door = USUAL_SIZE.door;
const leaksOf = (scan: Scan) => findLeaks(buildProfile(scan));

describe('the simulated door', () => {
  it('gives the same scan for the same seed', () => {
    expect(simulateScan(door, [], { seed: 4 })).toEqual(simulateScan(door, [], { seed: 4 }));
  });
  it('chokes very thin gaps', () => {
    expect(slitPasses(0.2)).toBeLessThan(slitPasses(1));
    expect(slitPasses(4)).toBeGreaterThan(0.8);
  });
  it('is louder next to a wider gap', () => {
    const peak = (mm: number) => leaksOf(simulateScan(door, [{ edge: 'top', fromCm: 30, toCm: 60, widthMm: mm }]))[0]?.peakDb ?? 0;
    expect(peak(4)).toBeGreaterThan(peak(1.5));
  });
});

describe('finding leaks', () => {
  const gaps: SimGap[] = [
    { edge: 'bottom', fromCm: 20, toCm: 60, widthMm: 5 },
    { edge: 'right', fromCm: 95, toCm: 112, widthMm: 1.5 },
    { edge: 'top', fromCm: 70, toCm: 86, widthMm: 2.5 },
  ];

  it('finds each gap, in the right place, worst first, with a steady hand', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const leaks = leaksOf(simulateScan(door, gaps, { seed, wobble: 0.05 }));
      expect(leaks.map((l) => l.edge)).toEqual(['bottom', 'top', 'right']);
      for (const gap of gaps) {
        const leak = leaks.find((l) => l.edge === gap.edge)!;
        expect(Math.abs(leak.fromCm - gap.fromCm)).toBeLessThanOrEqual(6);
        expect(Math.abs(leak.toCm - gap.toCm)).toBeLessThanOrEqual(6);
      }
    }
  });

  it('still finds every gap when the hand drifts', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const leaks = leaksOf(simulateScan(door, gaps, { seed, wobble: 0.8 }));
      expect(new Set(leaks.map((l) => l.edge))).toEqual(new Set(['bottom', 'top', 'right']));
    }
  });

  it('almost never invents a leak on a sealed door', () => {
    let doorsWithLeaks = 0;
    for (let seed = 1; seed <= 100; seed++) if (leaksOf(simulateScan(door, [], { seed })).length) doorsWithLeaks++;
    expect(doorsWithLeaks).toBeLessThanOrEqual(3);
  });

  it('keeps an edge nobody scanned apart from a sealed one', () => {
    const scan = simulateScan(door, gaps);
    const partial = { ...scan, edges: scan.edges.filter((e) => e.edge !== 'left') };
    const profile = buildProfile(partial);
    expect(profile.left.every((v) => v === null)).toBe(true);
    expect(profile.top.every((v) => typeof v === 'number')).toBe(true);
    expect(profile.left).toHaveLength(Math.round(door.heightCm / STEP_CM));
  });

  it('copes with an edge slid so fast it has only a few readings', () => {
    const scan = simulateScan(door, gaps, { speedCmPerS: 150 });
    expect(buildProfile(scan).bottom.every((v) => Number.isFinite(v))).toBe(true);
  });
});

describe('before and after', () => {
  const gap: SimGap = { edge: 'bottom', fromCm: 10, toCm: 70, widthMm: 5 };
  const before = buildProfile(simulateScan(door, [gap], { seed: 2 }));

  it('shows the gap has gone quiet', () => {
    const after = buildProfile(simulateScan(door, [], { seed: 3 }));
    const change = compareScans(before, after);
    expect(change.quieter).toBeGreaterThan(0.95);
    expect(change.worstBeforeDb).toBeGreaterThan(10);
    expect(change.worstAfterDb).toBeLessThan(5);
  });
  it('says so when nothing changed', () => {
    const again = buildProfile(simulateScan(door, [gap], { seed: 5 }));
    expect(Math.abs(compareScans(before, again).quieter)).toBeLessThan(0.2);
  });
  it('compares only edges scanned both times', () => {
    const scan = simulateScan(door, [], { seed: 6 });
    const topOnly = buildProfile({ ...scan, edges: scan.edges.filter((e) => e.edge === 'top') });
    expect(compareScans(before, topOnly).quieter).toBe(0);
  });
});

describe('putting it into words', () => {
  const leak = (edge: SimGap['edge'], fromCm: number, toCm: number) => ({ edge, fromCm, toCm, peakDb: 12, size: 'medium' as const, amount: 1 });
  it('says where a leak is from the point of view of someone facing the door', () => {
    expect(whereIs(leak('top', 20, 45), door)).toBe('Top edge, 20 to 45 cm from the left');
    expect(whereIs(leak('bottom', 20, 45), door)).toBe('Bottom edge, 45 to 70 cm from the left');
    expect(whereIs(leak('right', 95, 115), door)).toBe('Right side, 90 to 110 cm up');
    expect(whereIs(leak('left', 95, 115), door)).toBe('Left side, 95 to 115 cm up');
    expect(whereIs(leak('bottom', 0, 12), door)).toBe('Bottom right corner');
    expect(whereIs(leak('left', 0, 12), door)).toBe('Bottom left corner');
    expect(whereIs(leak('bottom', 2, 88), door)).toBe('All along the bottom');
    expect(whereIs(leak('right', 0, 204), door)).toBe('All down the right side');
  });
  it('suggests a fix that suits the thing being scanned', () => {
    expect(whatToDo(leak('bottom', 0, 60), door)).toContain('draft snake');
    expect(whatToDo(leak('left', 0, 60), USUAL_SIZE.fridge)).toContain('seal');
  });
});
