import { BAND_HIGH_HZ, BAND_LOW_HZ, tones } from './code.ts';
import { PowerSpectrum } from './fft.ts';

export interface Reading {
  /** Loudness of our hiss alone, in dB. Only means something next to another reading from the same phone. */
  level: number;
  /** Loudness of everything else around the tones, on the same scale. */
  noise: number;
  /** True when the hiss clearly stands out from the room. */
  heard: boolean;
  /** 0 when the hiss is lost in the room, 1 when it is plain as day. */
  clarity: number;
  /** Largest sample, 1 being the most the microphone can report. */
  peak: number;
  /** The same two things for each twelfth of the hiss, as plain power. Missing when the microphone can't hear all of it. */
  bands?: { ours: number[]; room: number[] };
}

/** Groups of eight neighbouring tones. A gap has its own pitch, and this is fine enough to catch it. */
export const BANDS = 12;

/** Long enough to separate the tones, short enough to follow a moving hand. */
export const WINDOW_S = 0.16;
/** Quieter than any real microphone, so silence has a number too. */
const QUIETEST_DB = -140;

/** Nearly all of a tone lands this close to it, even while the phone is moving. */
const TONE_HALF_WIDTH_HZ = 9;
/** Spaces start this far from the nearest tone. */
const SPACE_FROM_TONE_HZ = 3 / WINDOW_S;
const NEIGHBOURHOOD_HZ = 220;
/** A tone this many times louder than the middle one is an alarm or a kettle, not us. */
const OUTLIER = 8;
/** How far the tones must rise over the spaces before we believe it. */
const HEARD_RATIO = 1.3;

interface ToneBins {
  from: number;
  to: number;
  spaces: Uint16Array;
}

/** Picks our hiss out of a room and says how loud it is. */
export class HissMeter {
  readonly windowSize: number;
  private readonly shape: Float32Array;
  private readonly windowed: Float32Array;
  private readonly spectrum: PowerSpectrum;
  private readonly bins: ToneBins[];
  private readonly scale: number;

  constructor(sampleRate: number) {
    this.windowSize = Math.round(sampleRate * WINDOW_S);
    this.shape = Float32Array.from(
      { length: this.windowSize },
      (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / this.windowSize),
    );
    this.windowed = new Float32Array(this.windowSize);
    this.spectrum = new PowerSpectrum(2 ** Math.ceil(Math.log2(this.windowSize * 2)));
    this.bins = layOutBins(sampleRate, this.spectrum.size);
    const shapePower = this.shape.reduce((sum, v) => sum + v * v, 0);
    this.scale = (2 * tones().length) / (this.spectrum.size * shapePower);
  }

  /** Reads the newest stretch of sound. Give it at least `windowSize` samples. */
  read(samples: Float32Array): Reading {
    const { windowSize, windowed, shape } = this;
    const start = samples.length - windowSize;
    let peak = 0;
    for (let i = 0; i < windowSize; i++) {
      const v = samples[start + i] ?? 0;
      peak = Math.max(peak, Math.abs(v));
      windowed[i] = v * shape[i];
    }
    const power = this.spectrum.run(windowed);

    const atTones = this.bins.map(({ from, to }) => {
      let sum = 0;
      for (let k = from; k <= to; k++) sum += power[k];
      return sum;
    });
    const outlier = OUTLIER * middle(atTones);
    let ours = 0;
    let room = 0;
    let counted = 0;
    this.bins.forEach(({ from, to, spaces }, i) => {
      if (atTones[i] > outlier) return;
      ours += atTones[i];
      room += typicalPower(power, spaces) * (to - from + 1);
      counted++;
    });
    const ratio = room > 0 ? ours / room : 0;
    const bands = this.inBands(power, atTones);
    return {
      level: this.decibels((ours - room) / counted),
      noise: this.decibels(room / counted),
      heard: ratio > HEARD_RATIO,
      clarity: Math.min(1, Math.max(0, (ratio - 1) / 4)),
      peak,
      ...(bands ? { bands } : {}),
    };
  }

  private inBands(power: Float64Array, atTones: number[]): { ours: number[]; room: number[] } | undefined {
    const each = tones().length / BANDS;
    if (atTones.length !== tones().length) return undefined;
    const ours: number[] = [];
    const room: number[] = [];
    for (let b = 0; b < BANDS; b++) {
      const all = Array.from({ length: each }, (_, k) => b * each + k);
      // One tone far above its neighbours is an alarm or a kettle, not us.
      const limit = OUTLIER * middle(all.map((i) => atTones[i]));
      const kept = all.filter((i) => atTones[i] <= limit);
      const noise = kept.map((i) => typicalPower(power, this.bins[i].spaces) * (this.bins[i].to - this.bins[i].from + 1));
      const sum = (v: number[]) => (v.reduce((a, x) => a + x, 0) * this.scale) / kept.length;
      room.push(sum(noise));
      ours.push(sum(kept.map((i) => atTones[i])) - room[b]);
    }
    return { ours, room };
  }

  private decibels(power: number): number {
    return power > 0 ? Math.max(QUIETEST_DB, 10 * Math.log10(power * this.scale)) : QUIETEST_DB;
  }
}

function layOutBins(sampleRate: number, size: number): ToneBins[] {
  const binHz = sampleRate / size;
  const reachable = tones().filter((t) => t.hz < sampleRate * 0.45);
  const isSpace = (hz: number) =>
    hz > BAND_LOW_HZ - 100 && hz < BAND_HIGH_HZ + 100 && reachable.every((t) => Math.abs(t.hz - hz) >= SPACE_FROM_TONE_HZ);
  const spaces: number[] = [];
  for (let k = 0; k <= size / 2; k++) if (isSpace(k * binHz)) spaces.push(k);
  return reachable.map(({ hz }) => ({
    from: Math.ceil((hz - TONE_HALF_WIDTH_HZ) / binHz),
    to: Math.floor((hz + TONE_HALF_WIDTH_HZ) / binHz),
    spaces: Uint16Array.from(spaces.filter((k) => Math.abs(k * binHz - hz) <= NEIGHBOURHOOD_HZ)),
  }));
}

/** Middle value, turned into the average it implies for noise. One loud whistle can't drag it up. */
function typicalPower(power: Float64Array, at: Uint16Array): number {
  return at.length ? middle(Array.from(at, (k) => power[k])) / Math.LN2 : 0;
}

function middle(values: number[]): number {
  return Float64Array.from(values).sort()[values.length >> 1];
}
