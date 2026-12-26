import type { Heard, Rows } from '../scan/ear.ts';
import { STEP_CM } from '../scan/profile.ts';
import { tones } from '../sound/code.ts';
import { BANDS } from '../sound/meter.ts';
import { heardThrough } from './slit.ts';

/** How much a hollow door dulls each twelfth of the hiss: less at the bottom, more at the top. */
const DOOR_DB = (band: number) => 25 + band * 0.35;
const NEAR_CM = 1.5;
const QUIET_ROOM_DB = 20;
const PER_BAND = 8;

/** What a phone would hear along one edge with one gap in it: a steady hand, a quiet room, and the physics of slit.ts. */
export function edgeWithGap(widthMm: number, depthMm: number, fromCm: number, toCm: number, lengthCm: number): { rows: Rows; margin: number[] } {
  const passes = Array.from({ length: BANDS }, (_, b) => {
    const part = tones().slice(b * PER_BAND, (b + 1) * PER_BAND);
    return part.reduce((sum, { hz }) => sum + 10 ** (heardThrough(hz, widthMm, depthMm) / 10), 0) / PER_BAND;
  });
  const solid = Array.from({ length: BANDS }, (_, b) => 10 ** (-DOOR_DB(b) / 10));
  const room = 10 ** (-QUIET_ROOM_DB / 10);
  const rows = Array.from({ length: Math.round(lengthCm / STEP_CM) }, (_, i) => {
    const cm = (i + 0.5) * STEP_CM;
    // The share of the gap this microphone can see, from one end of it to the other.
    const seen = (Math.atan((toCm - cm) / NEAR_CM) - Math.atan((fromCm - cm) / NEAR_CM)) / Math.PI;
    return { ours: solid.map((s, b) => 1 + (passes[b] * seen) / (4 * Math.PI * NEAR_CM * 10) / s), room: solid.map(() => room) };
  });
  return { rows, margin: solid.map(() => QUIET_ROOM_DB) };
}

/** What the network says about the gap in the middle of that edge: the narrowest and widest it could be, or null if it heard none. */
export function verdict(heard: Heard, sure = 0.4): [number, number] | null {
  const at = heard.chance.flatMap((c, i) => (c >= sure ? [i] : []));
  if (at.length < 2) return null;
  const mean = (v: number[]) => Math.exp(at.reduce((sum, i) => sum + Math.log(v[i]), 0) / at.length);
  const [middle, doubt] = [mean(heard.widthMm), mean(heard.within)];
  return [middle / doubt, middle * doubt];
}
