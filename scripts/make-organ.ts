// Works out how deep eight gaps must be to sing an octave, from the simulator's own physics. node scripts/make-organ.ts   Writes src/data/organ.json
import { writeFileSync } from 'node:fs';
import { depthFor, noteOf } from '../src/sim/slit.ts';

const WIDE_MM = 1;
const SCALE = [['C', 0], ['D', 2], ['E', 4], ['F', 5], ['G', 7], ['A', 9], ['B', 11], ['C', 12]] as const;
/** The top octave of a piano, which happens to be the octave of real doors. */
const LOWEST_HZ = 2093.0;
const hz = SCALE.map(([, up]) => LOWEST_HZ * 2 ** (up / 12));
const deepMm = hz.map((v) => Math.round(depthFor(v, WIDE_MM) * 10) / 10);
writeFileSync('src/data/organ.json', `${JSON.stringify({ widthMm: WIDE_MM, names: SCALE.map(([n]) => n), hz: hz.map((v) => Math.round(v * 10) / 10), deepMm }, null, 2)}\n`);
console.log(deepMm.join(' '), '| checks:', deepMm.map((d, i) => `${Math.round(1200 * Math.log2(noteOf(WIDE_MM, d) / hz[i]))}c`).join(' '));
