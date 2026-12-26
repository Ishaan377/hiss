import { findLeaks, STEP_CM, type Profile } from './profile.ts';
import { EDGES, type Edge, type Shape } from './types.ts';
import { whereIs } from './words.ts';

/** One place to hold an incense stick. Whether the app thinks it leaks is kept out of sight. */
export interface SmokeSpot {
  edge: Edge;
  cm: number;
  where: string;
  appSaysLeak: boolean;
  smokeMoved?: boolean;
}

/** Leaks and quiet places in equal numbers, shuffled, so whoever holds the smoke can't guess. */
export function smokeSpots(profile: Profile, shape: Shape, random: () => number): SmokeSpot[] {
  const leaks = findLeaks(profile).slice(0, 5);
  const spot = (edge: Edge, cm: number, appSaysLeak: boolean): SmokeSpot => ({
    edge,
    cm: Math.round(cm),
    where: whereIs({ edge, fromCm: cm - 2, toCm: cm + 2, peakDb: 0, size: 'small', amount: 0 }, shape),
    appSaysLeak,
  });
  const leaking = leaks.map((l) => spot(l.edge, (l.fromCm + l.toCm) / 2, true));
  const quiet = EDGES.flatMap((edge) =>
    profile[edge].flatMap((db, i) => {
      const cm = (i + 0.5) * STEP_CM;
      const near = profile[edge].slice(Math.max(0, i - 4), i + 5);
      return db !== null && near.every((v) => v !== null && v < 2.5) ? [spot(edge, cm, false)] : [];
    }),
  );
  const chosen: SmokeSpot[] = [];
  while (chosen.length < Math.max(2, leaking.length) && quiet.length) {
    const [next] = quiet.splice(Math.floor(random() * quiet.length), 1);
    if (chosen.every((c) => c.edge !== next.edge || Math.abs(c.cm - next.cm) > 20)) chosen.push(next);
  }
  return shuffled([...leaking, ...chosen], random);
}

function shuffled<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function agreement(spots: SmokeSpot[]): { agreed: number; checked: number } {
  const checked = spots.filter((s) => s.smokeMoved !== undefined);
  return { checked: checked.length, agreed: checked.filter((s) => s.smokeMoved === s.appSaysLeak).length };
}

/** A stack of bank cards is a cheap, exact way to make a gap: each one is 0.76 mm thick by standard. */
export const CARD_MM = 0.76;
