/**
 * What a gap does to sound: the simulator's own physics (research/gap.py), running on this page.
 *
 * Air in a narrow slit drags on its walls and swaps heat with them, so the slit is a lossy pipe, open at both
 * ends into a room. A pipe has notes: the hiss slips through best where half waves fit its depth.
 * Nothing here is fitted to any measurement.
 */
const AIR_WEIGHT = 1.204;
const SOUND_SPEED = 343.2;
const AIR_DRAG = 1.825e-5;
const HEAT_RATIO = 1.4;
const AIR_PRESSURE = 101_325;
const HEAT_HELD = 1005;
const HEAT_PASSED = 0.0257;
const EULER = 0.5772;

/** A complex number: how strong, and how far behind. */
type C = readonly [number, number];
const add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const scaled = (a: C, s: number): C => [a[0] * s, a[1] * s];
const inverse = (a: C): C => {
  const size = a[0] ** 2 + a[1] ** 2;
  return [a[0] / size, -a[1] / size];
};
const div = (a: C, b: C): C => mul(a, inverse(b));
const root = (a: C): C => {
  const size = Math.hypot(...a);
  const re = Math.sqrt((size + a[0]) / 2);
  return [re, Math.sign(a[1] || 1) * Math.sqrt((size - a[0]) / 2)];
};
const tanh = (a: C): C => {
  if (a[0] > 18) return [1, 0];
  const below = Math.cosh(2 * a[0]) + Math.cos(2 * a[1]);
  return [Math.sinh(2 * a[0]) / below, Math.sin(2 * a[1]) / below];
};
const cos = (a: C): C => [Math.cos(a[0]) * Math.cosh(a[1]), -Math.sin(a[0]) * Math.sinh(a[1])];
const sin = (a: C): C => [Math.sin(a[0]) * Math.cosh(a[1]), Math.cos(a[0]) * Math.sinh(a[1])];
const ONE: C = [1, 0];

/** One minus the share of the air that the walls hold back. `slow` is drag, or heat. */
function freeShare(turning: number, slow: number, half: number): C {
  const q = scaled(root([0, turning / slow]), half);
  return add(ONE, scaled(div(tanh(q), q), -1));
}

/** What the room does to the end of a slit in a big flat wall. In a corner the floor is a mirror. */
function mouth(hz: number, width: number, corner: boolean): C {
  const k = (2 * Math.PI * hz) / SOUND_SPEED;
  const w = width * (corner ? 2 : 1);
  const z = AIR_WEIGHT * SOUND_SPEED;
  return [(z * (k * w)) / 2 / width, (z * ((k * w) / Math.PI) * (Math.log(2 / (k * w)) + 1.5 - EULER)) / width];
}

/** How much sound power leaves the gap for a pressure of 1 on the wall outside. Widths and depths in metres. */
function powerOut(hz: number, width: number, depth: number, corner: boolean): number {
  const turning = 2 * Math.PI * hz;
  const half = width / 2;
  const drag = freeShare(turning, AIR_DRAG / AIR_WEIGHT, half);
  const heat = freeShare(turning, HEAT_PASSED / (AIR_WEIGHT * HEAT_HELD), half);
  const weight = scaled(inverse(drag), AIR_WEIGHT);
  const spring = scaled(inverse(add([HEAT_RATIO, 0], scaled(heat, 1 - HEAT_RATIO))), HEAT_RATIO * AIR_PRESSURE);
  const k = scaled(root(div(weight, spring)), turning);
  const z = scaled(root(mul(weight, spring)), 1 / width);
  const [c, s] = [cos(scaled(k, depth)), sin(scaled(k, depth))];
  const js: C = [-s[1], s[0]];
  const end = mouth(hz, width, corner);
  // Pressure outside, over flow out: the slit, with the room's push at both ends.
  const whole = add(add(mul(c, end), mul(z, js)), mul(end, add(mul(div(js, z), end), c)));
  return end[0] / (whole[0] ** 2 + whole[1] ** 2);
}

/** Sound reduction in dB, the way laboratories measure it: sound arriving from everywhere, counted per area of slit. */
export function insulation(hz: number, widthMm: number, depthMm: number, corner = false): number {
  const width = widthMm / 1000;
  const out = powerOut(hz, width, depthMm / 1000, corner);
  return -10 * Math.log10((out * 8 * (corner ? 2 : 1) * AIR_WEIGHT * SOUND_SPEED) / width);
}

/** The same, averaged over a third of an octave like the laboratories' numbers. */
export function thirdOctave(hz: number, widthMm: number, depthMm: number, corner = false): number {
  const steps = 25;
  let sum = 0;
  const [low, high] = [hz * 2 ** (-1 / 6), hz * 2 ** (1 / 6)];
  for (let i = 0; i < steps; i++) sum += 10 ** (-insulation(low + ((high - low) * i) / (steps - 1), widthMm, depthMm, corner) / 10);
  return -10 * Math.log10(sum / steps);
}

/** How loud a note is on your side of a gap, in dB, for each metre of its length. Zero is a gap 1 mm wide with nothing in the way. */
export const heardThrough = (hz: number, widthMm: number, depthMm: number): number => 10 * Math.log10(widthMm) - insulation(hz, widthMm, depthMm);

/** The lowest note a gap sings: where one half wave fits its depth. */
export function noteOf(widthMm: number, depthMm: number): number {
  // Near sound speed over twice the depth, a little lower because the air outside the ends moves too.
  const guess = SOUND_SPEED / (2 * (depthMm / 1000));
  let best = guess;
  for (let reach = guess * 0.4, step = guess / 60; step > 0.2; reach = step * 2, step /= 8) {
    const from = best - reach;
    let most = -Infinity;
    const until = best + (step === guess / 60 ? guess * 0.12 : reach);
    for (let hz = from; hz <= until; hz += step) {
      const loud = -insulation(hz, widthMm, depthMm);
      if (loud > most) [most, best] = [loud, hz];
    }
  }
  return best;
}

/** How deep a gap has to be to sing this note. */
export function depthFor(hz: number, widthMm: number): number {
  let [thin, thick] = [4, 400];
  for (let i = 0; i < 40; i++) {
    const middle = (thin + thick) / 2;
    if (noteOf(widthMm, middle) > hz) thin = middle;
    else thick = middle;
  }
  return (thin + thick) / 2;
}
