import { describe, expect, it } from 'vitest';
import type { TimedReading } from '../src/audio/microphone.ts';
import { canTrust, lostTheHiss, scanFrom, slideFrom, solidFrom } from '../src/scan/build.ts';
import { agreement, smokeSpots } from '../src/scan/lab.ts';
import { letterFor } from '../src/scan/letter.ts';
import { buildProfile, findLeaks } from '../src/scan/profile.ts';
import { USUAL_SIZE } from '../src/scan/types.ts';
import { simulateScan } from '../src/sim/door.ts';
import { seeded } from '../src/sim/random.ts';

const reading = (time: number, level = -60, heard = true): TimedReading => ({ time, level, heard, noise: -80, clarity: 1, peak: 0.1 });
const steady = (from: number, to: number, level = -60, heard = true) =>
  Array.from({ length: Math.floor((to - from) / 80) }, (_, i) => reading(from + 40 + i * 80, level, heard));

describe('the solid middle', () => {
  it('takes the usual level, not the odd bang', () => {
    expect(solidFrom([...steady(0, 2400), reading(2500, -20)])).toEqual({ heard: true, db: -60 });
  });
  it('falls back to the room when the hiss can’t be heard through it', () => {
    expect(solidFrom(steady(0, 2400, -140, false))).toEqual({ heard: false, db: -86 });
  });
});

describe('one slide', () => {
  it('spreads the readings over the whole edge, whatever the speed', () => {
    const slide = slideFrom('top', steady(1000, 5000), 1000, 5000)!;
    expect(slide.samples[0].at).toBeCloseTo(0.01, 2);
    expect(slide.samples.at(-1)!.at).toBeCloseTo(0.99, 2);
    expect(slide.seconds).toBe(4);
  });
  it('ignores readings from before the press and after letting go', () => {
    const slide = slideFrom('top', steady(0, 9000), 3000, 6000)!;
    expect(slide.samples.every((s) => s.at >= 0 && s.at <= 1)).toBe(true);
  });
  it('refuses a tap or a slip', () => {
    expect(slideFrom('top', steady(0, 5000), 1000, 1400)).toBeNull();
    expect(slideFrom('top', [], 1000, 5000)).toBeNull();
  });
  it('notices when the other phone has stopped', () => {
    const silent = slideFrom('left', steady(0, 4000, -140, false), 0, 4000)!;
    expect(lostTheHiss({ heard: true, db: -60 }, silent)).toBe(true);
    expect(lostTheHiss({ heard: false, db: -86 }, silent)).toBe(false);
  });
});

describe('a finished scan', () => {
  it('isn’t trusted when the hiss was never there', () => {
    const silent = slideFrom('left', steady(0, 4000, -140, false), 0, 4000)!;
    expect(canTrust(scanFrom(USUAL_SIZE.door, { heard: false, db: -86 }, [silent], new Date()))).toBe(false);
  });
  it('is trusted when a well-sealed door hides the hiss but a gap lets it out', () => {
    const readings = [...steady(0, 3000, -140, false), ...steady(3000, 4000, -60)];
    const slide = slideFrom('left', readings, 0, 4000)!;
    const scan = scanFrom(USUAL_SIZE.door, { heard: false, db: -86 }, [slide], new Date());
    expect(canTrust(scan)).toBe(true);
    expect(findLeaks(buildProfile(scan))).toHaveLength(1);
  });
});

describe('the letter', () => {
  it('lists what was found and leaves the person to fill in who and where', () => {
    const scan = simulateScan(USUAL_SIZE.window, [{ edge: 'bottom', fromCm: 20, toCm: 60, widthMm: 4 }], { seed: 1 });
    const letter = letterFor(scan.shape, findLeaks(buildProfile(scan)), new Date('2026-12-24T10:00:00Z'));
    expect(letter).toContain('On 24 December 2026 I checked the window at [address]');
    expect(letter).toContain('It found one gap:');
    expect(letter).toMatch(/1\. Bottom edge, \d+ to \d+ cm from the left \((small|medium|big)\)/);
    expect(letter).toContain('[your name]');
  });
});

describe('the blind smoke test', () => {
  it('offers leaks and quiet places in equal numbers, in no telling order', () => {
    const shape = USUAL_SIZE.door;
    const scan = simulateScan(shape, [
      { edge: 'bottom', fromCm: 10, toCm: 50, widthMm: 4 },
      { edge: 'left', fromCm: 90, toCm: 120, widthMm: 2 },
      { edge: 'top', fromCm: 30, toCm: 55, widthMm: 2 },
    ], { seed: 4, wobble: 0.1 });
    const orders = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const spots = smokeSpots(buildProfile(scan), shape, seeded(seed));
      expect(spots.filter((s) => s.appSaysLeak)).toHaveLength(3);
      expect(spots.filter((s) => !s.appSaysLeak)).toHaveLength(3);
      orders.add(spots.map((s) => Number(s.appSaysLeak)).join(''));
    }
    expect(orders.size).toBeGreaterThan(4);
  });
  it('counts only the places somebody checked', () => {
    const spot = { edge: 'top' as const, cm: 1, where: '' };
    expect(agreement([{ ...spot, appSaysLeak: true, smokeMoved: true }, { ...spot, appSaysLeak: false, smokeMoved: true }, { ...spot, appSaysLeak: true }])).toEqual({ checked: 2, agreed: 1 });
  });
});
