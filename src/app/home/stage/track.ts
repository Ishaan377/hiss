import { MARGIN, spotAtLap, type Frame } from '../../art/geometry.ts';
import { PHONE } from '../../art/Phone.tsx';

/** One place on the way round. */
export interface Stop {
  /** Where the microphone touches the seam. */
  x: number;
  y: number;
  /** Which way is out. */
  outX: number;
  outY: number;
  /** Degrees that stand the phone up here. It starts to turn before a corner and finishes after it, like a hand does. */
  turn: number;
  /** The middle of the phone, which is where a finger holds it. */
  handX: number;
  handY: number;
  /** The same place on the map, 0 to 1 from the top left corner. */
  lap: number;
}

const FINE = 4096;
const STOPS = 720;
/** The turn is spread this far either side of a corner, in drawing units. */
const TURNS_OVER = 34;
/** How much a place counts against being picked for being far from where the phone is now. */
const STAYS_NEAR = 0.02;

/** The way round the fridge door, by real distance, so that speed is speed, corners included. */
export class Track {
  readonly length: number;
  readonly stops: Stop[];

  constructor(frame: Frame) {
    const fine = Array.from({ length: FINE + 1 }, (_, i) => spotAtLap(frame, Math.min(i / FINE, 1 - 1e-9)));
    const far = [0];
    for (let i = 1; i <= FINE; i++) far.push(far[i - 1] + Math.hypot(fine[i].x - fine[i - 1].x, fine[i].y - fine[i - 1].y));
    this.length = far[FINE];

    let k = 0;
    const laps = Array.from({ length: STOPS }, (_, i) => {
      const s = (i / STOPS) * this.length;
      while (far[k + 1] < s) k++;
      return (k + (s - far[k]) / (far[k + 1] - far[k] || 1)) / FINE;
    });
    const spots = laps.map((lap) => spotAtLap(frame, lap));
    // From -45 degrees at the top left corner, once round to 315.
    const raw = spots.map((p, i) => {
      const a = (Math.atan2(p.outX, -p.outY) * 180) / Math.PI;
      return a + 360 * Math.round(((i / STOPS) * 360 - 45 - a) / 360);
    });
    const reach = Math.round((TURNS_OVER / this.length) * STOPS);
    const weights = Array.from({ length: 2 * reach + 1 }, (_, j) => 1 + Math.cos((Math.PI * (j - reach)) / (reach + 1)));
    const whole = weights.reduce((a, b) => a + b, 0);
    this.stops = spots.map((p, i) => {
      let turn = 0;
      weights.forEach((w, j) => {
        const at = i + j - reach;
        turn += (w * (raw[(at + STOPS) % STOPS] + 360 * Math.floor(at / STOPS))) / whole;
      });
      const a = (turn * Math.PI) / 180;
      return { x: p.x, y: p.y, outX: p.outX, outY: p.outY, turn, handX: p.x + Math.sin(a) * PHONE.height * 0.5, handY: p.y - Math.cos(a) * PHONE.height * 0.5, lap: laps[i] };
    });
  }

  /** Any distance will do. Going past the end comes round again. */
  at(distance: number): Stop {
    const s = ((distance / this.length) * STOPS) % STOPS;
    const spot = s < 0 ? s + STOPS : s;
    const i = Math.floor(spot) % STOPS;
    const k = spot - Math.floor(spot);
    const [a, b] = [this.stops[i], this.stops[(i + 1) % STOPS]];
    const wraps = i + 1 === STOPS;
    const mix = (from: number, to: number) => from + (to - from) * k;
    return {
      x: mix(a.x, b.x),
      y: mix(a.y, b.y),
      outX: mix(a.outX, b.outX),
      outY: mix(a.outY, b.outY),
      turn: mix(a.turn, b.turn + (wraps ? 360 : 0)),
      handX: mix(a.handX, b.handX),
      handY: mix(a.handY, b.handY),
      lap: mix(a.lap, b.lap + (wraps ? 1 : 0)) % 1,
    };
  }

  /** How far to go from one place to another, the short way round. */
  between(from: number, to: number): number {
    const by = (to - from) % this.length;
    return by > this.length / 2 ? by - this.length : by < -this.length / 2 ? by + this.length : by;
  }

  distanceOf(lap: number): number {
    const i = this.stops.findIndex((s) => s.lap >= lap);
    return ((i < 0 ? 0 : i) / STOPS) * this.length;
  }

  /** The place whose phone would be nearest a finger. Where two sides are about as near, it stays on the side it is on. */
  nearest(x: number, y: number, now: number): { by: number; away: number } {
    let best = 0;
    let least = Infinity;
    for (let i = 0; i < STOPS; i++) {
      const s = this.stops[i];
      const by = this.between(now, (i / STOPS) * this.length);
      const cost = (s.handX - x) ** 2 + (s.handY - y) ** 2 + STAYS_NEAR * by * by;
      if (cost < least) [least, best] = [cost, i];
    }
    const s = this.stops[best];
    return { by: this.between(now, (best / STOPS) * this.length), away: (x - s.handX) * s.outX + (y - s.handY) * s.outY };
  }
}

export const inside = (frame: Frame, x: number, y: number): boolean => x > MARGIN && x < MARGIN + frame.width && y > MARGIN && y < MARGIN + frame.height;
