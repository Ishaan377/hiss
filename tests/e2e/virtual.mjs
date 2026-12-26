// A virtual door for the browser tests: how loud each twelfth of the hiss is beside any spot, from the physics in research/gap.py.
import { readFileSync } from 'node:fs';
import { edgeLength } from '../../src/scan/types.ts';
import { tones } from '../../src/sound/code.ts';

const { mm, db } = JSON.parse(readFileSync('src/data/notes.json', 'utf8'));
const BANDS = 12;
/** What a hollow door lets through, band by band: less at the top. */
export const SOLID = Array.from({ length: BANDS }, (_, b) => 10 ** (-(25 + b * 0.35) / 10));
const NEAR_CM = 1.5;

function passes(widthMm) {
  const i = mm.reduce((best, v, k) => (Math.abs(Math.log(v / widthMm)) < Math.abs(Math.log(mm[best] / widthMm)) ? k : best), 0);
  return Array.from({ length: BANDS }, (_, b) => db[i].slice(b * 8, b * 8 + 8).reduce((s, v) => s + 10 ** (v / 10), 0) / 8);
}
/** Twelve powers, as shares of the hiss on the far side. */
export function beside(edge, cm, gaps) {
  const out = [...SOLID];
  for (const g of gaps) {
    if (g.edge !== edge) continue;
    const seen = (Math.atan((g.toCm - cm) / NEAR_CM) - Math.atan((g.fromCm - cm) / NEAR_CM)) / Math.PI;
    passes(g.widthMm).forEach((p, b) => (out[b] += (p * seen) / (4 * Math.PI * NEAR_CM * 10)));
  }
  return out;
}
export const along = (shape, edge, gaps, steps = 200) => Array.from({ length: steps }, (_, i) => beside(edge, (i / (steps - 1)) * edgeLength(shape, edge), gaps));

/** The notes of each band. The page plays them itself. */
export const loops = () => Array.from({ length: BANDS }, (_, b) => tones().slice(b * 8, b * 8 + 8));
