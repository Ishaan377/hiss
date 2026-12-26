import type { Kind } from '../../scan/types.ts';

/** Where the thing sits in its picture, as shares of the picture. Printed by studio/kitchen.py. */
export const PLACE: Record<Kind, { x: number; y: number; w: number; h: number }> = {
  fridge: { x: 0.43523, y: 0.3, w: 0.12955, h: 0.4 },
  door: { x: 0.44787, y: 0.3, w: 0.10427, h: 0.4 },
  window: { x: 0.40104, y: 0.3, w: 0.19792, h: 0.4 },
};
export const PICTURE_SHAPE = 3200 / 1900;

const at = (file: string) => `${import.meta.env.BASE_URL}pictures/${file}`;

export const picture = {
  fridge: at('fridge.webp'),
  fridgeOpen: at('fridge-open.webp'),
  door: at('door.webp'),
  shelf: at('shelf.webp'),
  seam: at('seam.webp'),
  foam: at('foam.webp'),
  phone: at('phone.webp'),
  /** The room with its edges faded out, so it sits on a page of the same blue. */
  room: (kind: Kind) => at(`room-${kind}.webp`),
  /** The thing on its own, for a button. */
  thing: (kind: Kind) => at(`thing-${kind}.webp`),
  /** The parts of the same pictures that a phone's screen has room for. */
  fridgeSmall: at('fridge-small.webp'),
  fridgeOpenSmall: at('fridge-open-small.webp'),
  phoneShadow: at('phone-shadow.webp'),
  /** A front door with a bigger and bigger hole in it. */
  hole: (i: number) => at(`hole/${String(i).padStart(2, '0')}.webp`),
  television: at('television.webp'),
  knob: at('knob.webp'),
  organ: at('organ.webp'),
  organLit: at('organ-lit.webp'),
  /** The door on its way round, cut down to the part that moves. */
  swinging: (i: number, small: boolean) => at(`swing${small ? '-small' : ''}/${String(i).padStart(2, '0')}.webp`),
  /** The camera's trip through the kitchen, for scrolling through. */
  journey: (i: number, tall: boolean) => at(`journey${tall ? '-tall' : ''}/${String(i).padStart(3, '0')}.webp`),
};
/** Printed by studio/sets.py. */
export const TELEVISION = { screen: { x: 0.35892, y: 0.43108, w: 0.21057, h: 0.26665 }, knob: { x: 0.58497, y: 0.42079, w: 0.06591, h: 0.10044 } };
export const ORGAN = {
  /** Each block with its gap: left edge, top, width and height. */
  notes: [
    [0.1079, 0.17051, 0.10065, 0.61756],
    [0.20622, 0.23913, 0.09948, 0.54893],
    [0.30432, 0.3011, 0.09853, 0.48696],
    [0.4022, 0.32879, 0.0978, 0.45928],
    [0.5, 0.38084, 0.09715, 0.40722],
    [0.59766, 0.42633, 0.09664, 0.36173],
    [0.69521, 0.4677, 0.09624, 0.32036],
    [0.79273, 0.48634, 0.09586, 0.30172],
  ] as const,
  /** The middle of each gap. */
  slits: [0.15844, 0.25614, 0.35375, 0.45125, 0.54871, 0.6461, 0.74344, 0.84077] as const,
};
/** Left, top, right and bottom of the moving part, as shares of the picture. */
export const SWING_CROP = [0.395, 0.235, 0.665, 0.8] as const;
export const SWING_FRAMES = 40;
/** The hole goes from a gap this wide to one this wide. */
export const HOLE_FRAMES = 24;
export const HOLE_FROM_MM = 0.5;
export const HOLE_TO_MM = 5;
