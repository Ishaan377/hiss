import type { Leak } from './profile.ts';
import type { Kind, Shape } from './types.ts';

const CORNER_CM = 8;

/** Where a leak is, the way you'd tell someone standing at the door. */
export function whereIs(leak: Leak, shape: Shape): string {
  const { widthCm: w, heightCm: h } = shape;
  const round = (cm: number) => Math.round(cm / 5) * 5;
  if (leak.edge === 'top' || leak.edge === 'bottom') {
    const [left, right] = leak.edge === 'top' ? [leak.fromCm, leak.toCm] : [w - leak.toCm, w - leak.fromCm];
    const side = leak.edge === 'top' ? 'Top' : 'Bottom';
    if (left <= CORNER_CM && right >= w - CORNER_CM) return `All along the ${side.toLowerCase()}`;
    if (right <= CORNER_CM * 2) return `${side} left corner`;
    if (left >= w - CORNER_CM * 2) return `${side} right corner`;
    return `${side} edge, ${round(left)} to ${round(right)} cm from the left`;
  }
  const [low, high] = leak.edge === 'left' ? [leak.fromCm, leak.toCm] : [h - leak.toCm, h - leak.fromCm];
  const side = leak.edge === 'left' ? 'Left' : 'Right';
  if (low <= CORNER_CM && high >= h - CORNER_CM) return `All down the ${side.toLowerCase()} side`;
  if (high <= CORNER_CM * 2) return `Bottom ${side.toLowerCase()} corner`;
  if (low >= h - CORNER_CM * 2) return `Top ${side.toLowerCase()} corner`;
  return `${side} side, ${round(low)} to ${round(high)} cm up`;
}

const FIXES: Record<Kind, { bottom: string; rest: string }> = {
  door: {
    bottom: 'Lay a draft snake or a rolled towel along it tonight. A door sweep fixes it for good.',
    rest: 'Stick a foam strip on the frame where the door closes against it.',
  },
  window: {
    bottom: 'Press a foam strip or removable caulk into the gap along the sill.',
    rest: 'Stick a foam strip where the window meets its frame, or use removable caulk for the winter.',
  },
  fridge: {
    bottom: 'Wipe the rubber seal and the metal behind it with warm soapy water, then scan again.',
    rest: 'Clean the seal here. If it is bent, warm it gently with a hair dryer and press it flat.',
  },
};

export function whatToDo(leak: Leak, shape: Shape): string {
  return FIXES[shape.kind][leak.edge === 'bottom' ? 'bottom' : 'rest'];
}

const ROUND_MM = [0.2, 0.3, 0.5, 0.7, 1, 1.5, 2, 3, 4, 5, 7, 10];
const nearest = (mm: number) => ROUND_MM.reduce((a, b) => (Math.abs(Math.log(b / mm)) < Math.abs(Math.log(a / mm)) ? b : a));

/** "roughly 1 to 2 mm wide". Never one number, because it isn't that sure. */
export function howWide([least, most]: [number, number]): string {
  const [a, b] = [nearest(least), nearest(most)];
  return a === b ? `about ${a} mm wide` : `roughly ${a} to ${b} mm wide`;
}

const BEDROOM_M3 = 30;
/** What that much air means, for someone who doesn't think in cubic metres. */
export function howMuchAir(perHour: number): string {
  const round = perHour < 3 ? Math.round(perHour * 2) / 2 : perHour < 20 ? Math.round(perHour) : Math.round(perHour / 5) * 5;
  if (round < 1) return 'In a light wind they let in less than a cubic metre of air an hour, which is very little.';
  const hours = BEDROOM_M3 / perHour;
  const often = hours < 0.75 ? 'more than once an hour' : hours < 1.5 ? 'about once an hour' : hours > 24 ? 'less than once a day' : `about every ${Math.round(hours)} hours`;
  return `In a light wind that’s something like ${round} m³ of air an hour: enough to swap all the air in a small bedroom ${often}.`;
}
