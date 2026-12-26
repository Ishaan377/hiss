/**
 * A slice of two rooms with a door between them, seen from above, and sound going through the gap: the wave equation,
 * solved step by step on a grid. It shows what the simulator's physics is about. (The scans the network learned from
 * used the faster note-by-note version in slit.ts, which also counts the drag of the walls.)
 */
const SOUND_SPEED = 343.2;
/** How far a wave gets in one step, in cells. Above 0.7 the sums blow up. */
const COURANT = 0.66;
/** Near the sides of the picture sound fades a little, and what reaches them walks straight out, so nothing bounces back. */
const SOAK = 30;
const LEAVES = (COURANT - 1) / (COURANT + 1);

export interface TankShape {
  /** Cells across and down. The door stands across the middle. */
  wide: number;
  high: number;
  /** Millimetres in one cell. */
  cellMm: number;
}

export class Tank {
  readonly wide: number;
  readonly high: number;
  readonly cellMm: number;
  /** Pressure now. Read it to draw it. */
  now: Float32Array;
  private before: Float32Array;
  private next: Float32Array;
  /** 0 inside the door, 1 in the open. */
  private readonly air: Uint8Array;
  private readonly fade: Float32Array;
  readonly doorFrom: number;
  doorTo: number;
  gapFrom = 0;
  gapTo = 0;
  private time = 0;
  private hz = 4000;
  private turn = 0;
  private loud = 0;

  constructor({ wide, high, cellMm }: TankShape, doorAt = 0.46) {
    this.wide = wide;
    this.high = high;
    this.cellMm = cellMm;
    const size = wide * high;
    this.now = new Float32Array(size);
    this.before = new Float32Array(size);
    this.next = new Float32Array(size);
    this.air = new Uint8Array(size).fill(1);
    this.fade = new Float32Array(size).fill(1);
    for (let y = 0; y < high; y++) {
      for (let x = 0; x < wide; x++) {
        const edge = Math.min(x, y, wide - 1 - x, high - 1 - y);
        if (edge < SOAK) this.fade[y * wide + x] = 1 - 0.035 * (1 - edge / SOAK) ** 2;
      }
    }
    this.doorFrom = Math.round(wide * doorAt);
    this.doorTo = this.doorFrom;
    this.set(40, 3);
  }

  /** Puts in a door this thick, with a gap this wide half way down it. */
  set(depthMm: number, gapMm: number): void {
    const { wide, high, air } = this;
    this.doorTo = this.doorFrom + Math.max(1, Math.round(depthMm / this.cellMm));
    const cells = Math.max(0, Math.round(gapMm / this.cellMm));
    this.gapFrom = Math.round(high / 2 - cells / 2);
    this.gapTo = this.gapFrom + cells;
    air.fill(1);
    for (let y = 0; y < high; y++) {
      if (y >= this.gapFrom && y < this.gapTo) continue;
      for (let x = this.doorFrom; x < this.doorTo; x++) {
        const i = y * wide + x;
        air[i] = 0;
        this.now[i] = this.before[i] = 0;
      }
    }
  }

  tune(hz: number): void {
    this.hz = hz;
  }

  /** Moves the sound on by this many steps. */
  run(steps: number, playing = true): void {
    const { wide, high, air, fade } = this;
    const k = COURANT ** 2;
    const dt = (COURANT * this.cellMm) / 1000 / SOUND_SPEED;
    const sourceX = Math.round(wide * 0.13);
    const sourceY = high >> 1;
    for (let s = 0; s < steps; s++) {
      const { now, before, next } = this;
      for (let y = 1; y < high - 1; y++) {
        let i = y * wide + 1;
        for (let x = 1; x < wide - 1; x++, i++) {
          if (!air[i]) continue;
          const p = now[i];
          // A hard surface sends back whatever pushes on it, so a neighbour inside the door counts as this cell again.
          const around = (air[i - 1] ? now[i - 1] : p) + (air[i + 1] ? now[i + 1] : p) + (air[i - wide] ? now[i - wide] : p) + (air[i + wide] ? now[i + wide] : p) - 4 * p;
          next[i] = (2 * p - before[i] + k * around) * fade[i];
        }
      }
      this.loud += ((playing ? 1 : 0) - this.loud) * 0.012;
      this.turn += 2 * Math.PI * this.hz * dt;
      const push = Math.sin(this.turn) * this.loud * 0.055;
      // The speaker is about as wide as a phone.
      for (let y = -14; y <= 14; y++) {
        const i = (sourceY + y) * wide + sourceX;
        next[i] += push;
      }
      const bottom = (high - 1) * wide;
      for (let x = 0; x < wide; x++) {
        next[x] = now[x + wide] + LEAVES * (next[x + wide] - now[x]);
        next[bottom + x] = now[bottom + x - wide] + LEAVES * (next[bottom + x - wide] - now[bottom + x]);
      }
      for (let i = 0; i <= bottom; i += wide) {
        next[i] = now[i + 1] + LEAVES * (next[i + 1] - now[i]);
        next[i + wide - 1] = now[i + wide - 2] + LEAVES * (next[i + wide - 2] - now[i + wide - 1]);
      }
      for (let i = 0; i < before.length; i++) before[i] = now[i] * fade[i];
      [this.now, this.next] = [next, now];
      this.time += dt;
    }
  }

  /** How strong the sound is just outside the gap, against how strong it is in front of the door. */
  through(): { outside: number; inside: number } {
    const { wide, now } = this;
    const row = this.high >> 1;
    let [outside, inside] = [0, 0];
    for (let d = -10; d <= 10; d++) {
      outside += now[(row + d) * wide + this.doorTo + 14] ** 2;
      inside += now[(row + d * 3) * wide + this.doorFrom - 10] ** 2;
    }
    return { outside: outside / 21, inside: inside / 21 };
  }

  get seconds(): number {
    return this.time;
  }
}
