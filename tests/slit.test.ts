import { describe, expect, it } from 'vitest';
import measured from '../research/measured_slits.json';
import organ from '../src/data/organ.json';
import accuracy from '../src/data/simulated-accuracy.json';
import wall from '../src/data/exam-wall.json';
import notes from '../src/data/notes.json';
import { tones } from '../src/sound/code.ts';
import { heardThrough, insulation, noteOf, thirdOctave } from '../src/sim/slit.ts';
import { Tank } from '../src/sim/tank.ts';

describe('the physics of a gap, in the browser', () => {
  it('gives the same answers as research/gap.py', () => {
    // Printed by the Python: frequency, width, depth, in the open, in a corner, and averaged over a third of an octave.
    for (const [hz, w, d, open, corner, third] of [
      [3000, 0.2, 40, 11.17, 4.97, 10.695],
      [4300, 0.5, 40, -0.999, -5.005, -2.058],
      [6000, 1, 40, 3.934, -1.85, 3.412],
      [9000, 4, 40, -2.265, -5.203, -3.149],
      [2000, 1.5, 75, -6.815, -13.84, -7.678],
    ]) {
      expect(insulation(hz, w, d)).toBeCloseTo(open, 2);
      expect(insulation(hz, w, d, true)).toBeCloseTo(corner, 2);
      expect(thirdOctave(hz, w, d)).toBeCloseTo(third, 2);
    }
    notes.mm.forEach((mm, i) => tones().forEach(({ hz }, k) => expect(Math.abs(heardThrough(hz, mm, 40) - notes.db[i][k])).toBeLessThan(0.35)));
  });

  it('is as close to three laboratories as the page says', () => {
    const labs = Object.entries(measured as Record<string, Record<string, number>>).filter(([name]) => name.startsWith('2x50'));
    const bands = [1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000];
    const apart = (a: (hz: number) => number | undefined, b: (hz: number) => number | undefined) => {
      const d = bands.map((hz) => [a(hz), b(hz)]).filter((v): v is [number, number] => v[0] !== undefined && v[1] !== undefined);
      return Math.sqrt(d.reduce((sum, [x, y]) => sum + (x - y) ** 2, 0) / d.length);
    };
    for (const [, lab] of labs) {
      const off = apart((hz) => lab[hz], (hz) => thirdOctave(hz, 2, 50));
      expect(off).toBeGreaterThan(3);
      expect(off).toBeLessThan(5);
    }
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
      const off = apart((hz) => labs[i][1][hz], (hz) => labs[j][1][hz]);
      expect(off).toBeGreaterThan(4.5);
      expect(off).toBeLessThan(8);
    }
  });

  it('tunes the organ to a true octave, from gaps as deep as real doors', () => {
    organ.deepMm.forEach((deep, i) => expect(Math.abs(1200 * Math.log2(noteOf(organ.widthMm, deep) / organ.hz[i]))).toBeLessThan(5));
    expect(organ.hz[7] / organ.hz[0]).toBeCloseTo(2, 3);
    expect(Math.min(...organ.deepMm)).toBeGreaterThan(35);
    expect(Math.max(...organ.deepMm)).toBeLessThan(80);
  });
});

describe('the wave tank', () => {
  const heard = (hz: number, gapMm: number) => {
    const tank = new Tank({ wide: 240, high: 140, cellMm: 1.25 }, 0.4);
    tank.set(40, gapMm);
    tank.tune(hz);
    tank.run(900);
    let [out, all] = [0, 0];
    for (let i = 0; i < 60; i++) {
      tank.run(5);
      const t = tank.through();
      out += t.outside;
      all += t.inside;
    }
    return { share: 10 * Math.log10(out / all + 1e-12), out, tank };
  };

  it('lets nothing past a sealed door', () => {
    expect(heard(4000, 0).out).toBeLessThan(1e-12);
  });

  it('sings at the note the other physics predicts', () => {
    const note = noteOf(2.5, 40);
    expect(heard(note, 2.5).share).toBeGreaterThan(heard(note * 1.35, 2.5).share + 6);
    expect(heard(note, 2.5).share).toBeGreaterThan(heard(note * 0.72, 2.5).share + 4);
  });

  it('stays calm for a long time', () => {
    const { tank } = heard(3800, 5);
    tank.run(3000);
    expect(Math.max(...tank.now.map(Math.abs))).toBeLessThan(3);
  }, 60_000);
});

describe('the wall of the exam', () => {
  type Paper = [number, number, number, number[][], number[][]];
  const papers = wall as unknown as Paper[];
  it('shows every scan, and adds up to the marks beside it', () => {
    expect(papers).toHaveLength(accuracy.doors);
    const gaps = papers.flatMap((p) => p[3]);
    expect(gaps).toHaveLength(accuracy.gaps.reduce((sum, g) => sum + g.gaps, 0));
    expect(gaps.filter((g) => g[4])).toHaveLength(accuracy.gaps.reduce((sum, g) => sum + g.found, 0));
    expect(papers.flatMap((p) => p[4]).filter((s) => s[5])).toHaveLength(accuracy.inventedLeaks);
  });
});
