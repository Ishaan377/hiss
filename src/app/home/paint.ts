import type { Tank } from '../../sim/tank.ts';

/* Drawing shared by the page and the film. */

/** Edge, from and to in cm, width in tenths of a millimetre, and whether Hiss found it. */
export type Gap = [number, number, number, number, 0 | 1];
/** Edge, from, to, narrowest and widest it could be, and whether there was nothing there. */
export type Said = [number, number, number, number, number, 0 | 1];
/** One scan of the exam: door, window or fridge, how wide and high, what was there, and what Hiss said. */
export type Paper = [number, number, number, Gap[], Said[]];

const LOOKS = [{ w: 0.42, h: 0.86 }, { w: 0.7, h: 0.8 }, { w: 0.46, h: 0.76 }];

/** One scan, a few pixels tall. */
export function tile(brush: CanvasRenderingContext2D, [kind, w, h, gaps, said]: Paper, x: number, y: number, size: number, lit: number): void {
  const look = LOOKS[kind];
  const [tw, th] = [look.w * size, look.h * size];
  const [x0, y0] = [x + (size - tw) / 2, y + (size - th) / 2];
  brush.lineWidth = Math.max(0.8, size * 0.045);
  brush.strokeStyle = `rgb(143 176 234 / ${0.24 + 0.36 * lit})`;
  brush.beginPath();
  brush.rect(x0, y0, tw, th);
  if (kind === 1) {
    brush.moveTo(x0 + tw / 2, y0);
    brush.lineTo(x0 + tw / 2, y0 + th);
  } else if (kind === 2) {
    brush.moveTo(x0, y0 + th * 0.3);
    brush.lineTo(x0 + tw, y0 + th * 0.3);
  }
  brush.stroke();
  if (!lit) return;
  const along = (e: number, from: number, to: number, long: number) => {
    const [a, b] = [Math.max(0, from / long), Math.min(1, to / long)];
    if (e === 0) return [x0 + a * tw, y0, x0 + b * tw, y0];
    if (e === 1) return [x0 + tw, y0 + a * th, x0 + tw, y0 + b * th];
    if (e === 2) return [x0 + tw - a * tw, y0 + th, x0 + tw - b * tw, y0 + th];
    return [x0, y0 + th - a * th, x0, y0 + th - b * th];
  };
  brush.lineCap = 'round';
  brush.lineWidth = Math.max(1.6, size * 0.13) * (0.4 + 0.6 * lit);
  const line = (e: number, from: number, to: number, colour: string) => {
    const [ax, ay, bx, by] = along(e, from, to, e % 2 ? h : w);
    brush.strokeStyle = colour;
    brush.beginPath();
    brush.moveTo(ax, ay);
    brush.lineTo(bx, by);
    brush.stroke();
  };
  for (const g of gaps) line(g[0], g[1], g[2], g[4] ? '#ff5232' : '#fff');
  for (const s of said) if (s[5]) line(s[0], s[1], s[2], '#fff');
  brush.lineCap = 'butt';
}

/** The far side is drawn this many times stronger, or you couldn't see it. */
const FAR_GAIN = 5;
const blend = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * Math.min(1, Math.max(0, k)));
const packed = ([r, g, b]: number[]) => (255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r);
const BASE = [13, 56, 134];
const DEEP = [4, 26, 73];
const PALE = [196, 214, 245];
const RED = [255, 82, 50];
const HOT = [255, 214, 196];
const INSIDE = Uint32Array.from({ length: 512 }, (_, i) => packed(i < 256 ? blend(DEEP, BASE, i / 255) : blend(BASE, PALE, ((i - 256) / 255) ** 1.15)) >>> 0);
const OUTSIDE = Uint32Array.from(
  { length: 512 },
  (_, i) => packed(i < 256 ? blend(blend(DEEP, RED, 0.24), BASE, (i / 255) ** 1.4) : i < 430 ? blend(BASE, RED, ((i - 256) / 174) ** 0.9) : blend(RED, HOT, (i - 430) / 81)) >>> 0,
);
let image: ImageData | undefined;

/** The sound in the tank: white and blue behind the door, red where it got out. `standing` turns it to run downwards. */
export function paintTank(brush: CanvasRenderingContext2D, tank: Tank, standing: boolean, farGain = FAR_GAIN): void {
  const { wide, high, now: p } = tank;
  const [w, h] = standing ? [high, wide] : [wide, high];
  if (image?.width !== w || image.height !== h) image = brush.createImageData(w, h);
  const pixels = new Uint32Array(image.data.buffer);
  for (let y = 1; y < high - 1; y++) {
    for (let x = 1; x < wide - 1; x++) {
      const i = y * wide + x;
      const out = x >= tank.doorTo;
      // Lit from the upper left, so that waves look like ripples in enamel.
      const v = p[i] * 300 + (p[i] - p[i + 1] + p[i] - p[i + wide]) * 520;
      const shade = Math.min(511, Math.max(0, 256 + v * (out ? farGain : 1))) | 0;
      pixels[standing ? x * high + (high - 1 - y) : i] = out ? OUTSIDE[shade] : INSIDE[shade];
    }
  }
  brush.putImageData(image, 0, 0);
}
