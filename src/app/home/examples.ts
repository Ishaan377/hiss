import realScans from '../../data/real.json';
import { buildProfile, compareScans } from '../../scan/profile.ts';
import { USUAL_SIZE, type Edge, type Scan } from '../../scan/types.ts';
import { simulateScan } from '../../sim/door.ts';

interface RealScan {
  scan: Scan;
  /** Recording of each edge, taken by the listening phone during that scan. */
  sound: Partial<Record<Edge, string>>;
}

/** Scans of real things, put here by scripts/import-lab.mjs. Until there are any, the page uses pretend ones. */
const real = realScans as { hero?: RealScan };

export const hero = real.hero
  ? {
      shape: real.hero.scan.shape,
      profile: buildProfile(real.hero.scan),
      sound: real.hero.sound,
      from: `You’re hearing a real ${real.hero.scan.shape.kind}, recorded on ${new Date(real.hero.scan.when).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.`,
    }
  : { shape: USUAL_SIZE.fridge, profile: pretendFridge(), sound: undefined, from: 'This fridge is simulated.' };

function pretendFridge() {
  return buildProfile(
    simulateScan(
      USUAL_SIZE.fridge,
      [
        { edge: 'right', fromCm: 92, toCm: 110, widthMm: 2.2 },
        { edge: 'bottom', fromCm: 0, toCm: 17, widthMm: 3.4 },
        { edge: 'left', fromCm: 58, toCm: 70, widthMm: 1.1 },
      ],
      { seed: 11, wobble: 0.1 },
    ),
  );
}

export const window_ = USUAL_SIZE.window;
export const windowBefore = buildProfile(
  simulateScan(
    window_,
    [
      { edge: 'top', fromCm: 12, toCm: 58, widthMm: 2.4 },
      { edge: 'right', fromCm: 70, toCm: 120, widthMm: 4 },
      { edge: 'bottom', fromCm: 0, toCm: 34, widthMm: 4.5 },
      { edge: 'left', fromCm: 30, toCm: 52, widthMm: 1.4 },
    ],
    { seed: 3, wobble: 0.1 },
  ),
);
export const windowAfter = buildProfile(
  simulateScan(window_, [{ edge: 'left', fromCm: 36, toCm: 50, widthMm: 1 }], { seed: 8, wobble: 0.1 }),
);
export const windowChange = compareScans(windowBefore, windowAfter);
