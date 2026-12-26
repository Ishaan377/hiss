import type { Ear, Heard } from './ear.ts';
import { buildProfile, findLeaks, LEAK_DB, STEP_CM, type Leak, type Profile, type Size } from './profile.ts';
import { EDGES, type Edge, type Scan } from './types.ts';

/** A place counts as leaking from here. */
const SURE = 0.4;
/** And somewhere in each leak it has to be this sure. Chosen on 900 practice scans, not on the exam. */
const SURE_SOMEWHERE = 0.93;
const MEDIUM_MM = 1;
const BIG_MM = 2.5;
/** Two steps in a row. One alone is a wobble of the hand. */
const FEWEST_STEPS = 2;

/** A finished map, and which way it was read. */
export interface Map {
  profile: Profile;
  leaks: Leak[];
  /** Roughly how much air gets through in a light wind, in cubic metres an hour. Only when the network read it. */
  air?: number;
}

/** Reads a scan with the network if there is one and the sound was good enough for it, and by plain loudness if not. */
export function readScan(scan: Scan, ear?: Ear): Map {
  const profile = buildProfile(scan);
  if (!ear || !scan.margin || !scan.edges.length || scan.edges.some((e) => !e.rows)) return { profile, leaks: findLeaks(profile) };
  const { margin } = scan;
  const { kind } = scan.shape;
  const heard = scan.edges.map((e) => ({ edge: e.edge, heard: ear.hear(e.rows!, margin, kind, e.edge) }));
  const leaks = heard.flatMap(({ edge, heard: h }) => leaksIn(h, edge)).sort((a, b) => b.amount - a.amount);
  const drawn = Object.fromEntries(EDGES.map((edge) => [edge, profile[edge].map(() => null)])) as unknown as Profile;
  for (const { edge, heard: h } of heard) drawn[edge] = h.chance.map(() => 0);
  for (const leak of leaks) {
    const h = heard.find((x) => x.edge === leak.edge)!.heard;
    for (let i = leak.fromCm / STEP_CM; i < leak.toCm / STEP_CM; i++) drawn[leak.edge][i] = raysFor(h.widthMm[i]);
  }
  const air = leaks.reduce((sum, l) => sum + l.amount, 0);
  return { profile: drawn, leaks, ...(leaks.length && kind !== 'fridge' ? { air } : {}) };
}

/** Length of the rays for a width, on the scale the drawing uses. */
export const raysFor = (mm: number) => LEAK_DB + 0.1 + 17 * Math.min(1, Math.max(0, Math.log(mm / 0.25) / Math.log(6 / 0.25)));

export const sizeOfGap = (mm: number): Size => (mm >= BIG_MM ? 'big' : mm >= MEDIUM_MM ? 'medium' : 'small');

export function leaksIn({ chance, widthMm, within, air }: Heard, edge: Edge): Leak[] {
  const leaks: Leak[] = [];
  const on = (i: number) => (chance[i] ?? 0) >= SURE;
  for (let i = 0; i < chance.length; i++) {
    if (!on(i)) continue;
    let end = i;
    while (on(end + 1) || on(end + 2)) end += on(end + 1) ? 1 : 2;
    if (end - i + 1 >= FEWEST_STEPS && Math.max(...chance.slice(i, end + 1)) >= SURE_SOMEWHERE) {
      const part = widthMm.slice(i, end + 1);
      const middle = Math.exp(part.reduce((sum, w) => sum + Math.log(w), 0) / part.length);
      const doubt = Math.exp(within.slice(i, end + 1).reduce((sum, w) => sum + Math.log(w), 0) / part.length);
      leaks.push({
        edge,
        fromCm: i * STEP_CM,
        toCm: (end + 1) * STEP_CM,
        peakDb: raysFor(Math.max(...part)),
        size: sizeOfGap(middle),
        amount: (air.slice(i, end + 1).reduce((sum, a) => sum + a, 0) * STEP_CM) / 100,
        widthMm: [middle / doubt, middle * doubt],
      });
    }
    i = end;
  }
  return leaks;
}
