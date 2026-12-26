import { EDGES, edgeLength, type Edge, type Scan } from './types.ts';

/** The map is drawn in steps this long. */
export const STEP_CM = 2;
/** Louder than the solid door by this much counts as a leak. */
export const LEAK_DB = 5;
export const MEDIUM_DB = 9;
export const BIG_DB = 14;
/** Shorter than this is more likely a bump of the hand than a gap. */
const SHORTEST_LEAK_CM = 4;
/** Next to the very end of a gap the hiss is about this much quieter than beside its middle. */
const SPILL_DB = 4;
const SPILL_STEPS = 5;
/** Readings this close together are blended. */
const BLEND_CM = 3;
/** A single reading is off by about this share of the noise in it. */
const READING_SPREAD = 0.1;
/** Only believe the part of a reading that stands this many times clear of its own uncertainty. */
const SURE = 3;

export type Size = 'small' | 'medium' | 'big';

/** For each edge, how much louder than the solid door each step is. Null where nobody has scanned. */
export type Profile = Record<Edge, (number | null)[]>;

export interface Leak {
  edge: Edge;
  /** Along the edge, from the corner where its slide starts. */
  fromCm: number;
  toCm: number;
  peakDb: number;
  size: Size;
  /** Total sound let through, which is what decides the order. */
  amount: number;
  /** Likely narrowest and widest, when the network read it. */
  widthMm?: [number, number];
}

export interface Comparison {
  /** Share of the leaking sound that is gone, 0 to 1. Negative when it got worse. */
  quieter: number;
  worstBeforeDb: number;
  worstAfterDb: number;
}

export function buildProfile(scan: Scan): Profile {
  return Object.fromEntries(
    EDGES.map((edge) => {
      const length = edgeLength(scan.shape, edge);
      const steps = Math.max(1, Math.round(length / STEP_CM));
      const samples = scan.edges
        .find((e) => e.edge === edge)
        ?.samples.map((s) => ({
          cm: s.at * length,
          power: 10 ** ((s.level - scan.solidDb) / 10),
          doubt: s.noise === undefined ? 0 : READING_SPREAD * 10 ** ((s.noise - scan.solidDb) / 10),
        }));
      if (!samples?.length) return [edge, Array<null>(steps).fill(null)];
      return [edge, Array.from({ length: steps }, (_, i) => blended(samples, ((i + 0.5) * length) / steps))];
    }),
  ) as Profile;
}

interface Heard {
  cm: number;
  /** Compared with the solid door, which is 1. */
  power: number;
  /** How far off `power` could be, on the same scale. */
  doubt: number;
}

/**
 * The loudness at one place, from the readings around it. A phone that scrapes along the frame drowns the
 * hiss for a moment, so noisy readings count for less, and what is left of the doubt is taken off.
 */
function blended(samples: Heard[], cm: number): number {
  let sum = 0;
  let weights = 0;
  let doubt = 0;
  let nearest = samples[0];
  for (const s of samples) {
    const near = 1 - Math.abs(s.cm - cm) / BLEND_CM;
    if (near > 0) {
      const weight = near / (1 + s.doubt ** 2);
      sum += s.power * weight;
      weights += weight;
      doubt += (weight * s.doubt) ** 2;
    }
    if (Math.abs(s.cm - cm) < Math.abs(nearest.cm - cm)) nearest = s;
  }
  const power = weights > 0 ? sum / weights : nearest.power;
  const sure = power - SURE * (weights > 0 ? Math.sqrt(doubt) / weights : nearest.doubt);
  // Doubt can hide a leak but never makes the door better than solid.
  return 10 * Math.log10(Math.max(sure, Math.min(power, 1), 0.1));
}

export function sizeOf(db: number): Size | null {
  return db >= BIG_DB ? 'big' : db >= MEDIUM_DB ? 'medium' : db >= LEAK_DB ? 'small' : null;
}

/** Every leak on the map, the one letting most through first. */
export function findLeaks(profile: Profile): Leak[] {
  return EDGES.flatMap((edge) => leaksAlong(edge, profile[edge])).sort((a, b) => b.amount - a.amount);
}

function leaksAlong(edge: Edge, steps: (number | null)[]): Leak[] {
  const leaks: Leak[] = [];
  const loud = (i: number) => (steps[i] ?? -Infinity) >= LEAK_DB;
  for (let i = 0; i < steps.length; i++) {
    if (!loud(i)) continue;
    let end = i;
    // One quiet step in the middle is a wobble, not the end of the gap.
    while (loud(end + 1) || (loud(end + 2) && steps[end + 1] !== null)) end += loud(end + 1) ? 1 : 2;
    const leak = trimmed(edge, steps, i, end);
    if (leak) leaks.push(leak);
    i = end;
  }
  return leaks;
}

/** Sound spreads past the ends of a gap. Pull the ends in to where the gap itself stops. */
function trimmed(edge: Edge, steps: (number | null)[], from: number, to: number): Leak | null {
  const db = (i: number) => steps[i] ?? 0;
  let peakDb = 0;
  let amount = 0;
  for (let i = from; i <= to; i++) {
    peakDb = Math.max(peakDb, db(i));
    amount += (10 ** (db(i) / 10) - 1) * STEP_CM;
  }
  let a = from;
  let b = to;
  while (a < b && a - from < SPILL_STEPS && db(a) < peakDb - SPILL_DB) a++;
  while (b > a && to - b < SPILL_STEPS && db(b) < peakDb - SPILL_DB) b--;
  const size = sizeOf(peakDb);
  if (!size || (b - a + 1) * STEP_CM < SHORTEST_LEAK_CM) return null;
  return { edge, fromCm: a * STEP_CM, toCm: (b + 1) * STEP_CM, peakDb, size, amount };
}

/** Before and after sealing. Only edges scanned both times are counted. */
export function compareScans(before: Profile, after: Profile): Comparison {
  let was = 0;
  let is = 0;
  let worstBeforeDb = 0;
  let worstAfterDb = 0;
  const leaking = (db: number) => (db >= LEAK_DB ? 10 ** (db / 10) - 1 : 0);
  for (const edge of EDGES) {
    if (before[edge].every((v) => v === null) || after[edge].every((v) => v === null)) continue;
    for (const db of before[edge]) {
      was += leaking(db ?? 0);
      worstBeforeDb = Math.max(worstBeforeDb, db ?? 0);
    }
    for (const db of after[edge]) {
      is += leaking(db ?? 0);
      worstAfterDb = Math.max(worstAfterDb, db ?? 0);
    }
  }
  return { quieter: was > 0 ? 1 - is / was : 0, worstBeforeDb, worstAfterDb };
}
