import type { Reading } from '../sound/meter.ts';
import { BANDS } from '../sound/meter.ts';
import { STEP_CM } from './profile.ts';
import type { Edge, Kind } from './types.ts';

/** How loud each twelfth of the hiss is through the solid part. Everything is measured against it. */
export interface SolidBands {
  base: number[];
  /** How far it stood above the room, in dB. */
  margin: number[];
}
/** Every 2 cm of an edge: each band of hiss, and of room, compared with the solid part. */
export type Rows = { ours: number[]; room: number[] }[];

/** What the network makes of one edge, for every 2 cm. */
export interface Heard {
  chance: number[];
  widthMm: number[];
  /** Two answers in three are within this factor. */
  within: number[];
  /** Cubic metres of air an hour in a light wind, through a metre of a gap like this. */
  air: number[];
}

type Banded = Pick<Reading, 'bands'>;

const typical = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const half = s.length >> 1;
  return s.length % 2 ? s[half] : (s[half - 1] + s[half]) / 2;
};
const short = (v: number) => Number(v.toPrecision(3));
const db = (v: number) => 10 * Math.log10(v);
const clip = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** Undefined when the microphone can't hear the whole hiss, as on a Bluetooth headset. */
export function solidBands(readings: Banded[]): SolidBands | undefined {
  const all = readings.flatMap((r) => (r.bands ? [r.bands] : []));
  if (!all.length || all.length < readings.length) return undefined;
  const each = Array.from({ length: BANDS }, (_, b) => ({ ours: typical(all.map((r) => r.ours[b])), room: typical(all.map((r) => r.room[b])) }));
  return {
    base: each.map(({ ours, room }) => Math.max(ours, 0.25 * room, 1e-30)),
    margin: each.map(({ ours, room }) => Math.round(clip(db(Math.max(ours, 0.05 * room) / Math.max(room, 1e-30)), -10, 30) * 10) / 10),
  };
}

export function rowsFrom(readings: (Banded & { time: number })[], began: number, ended: number, lengthCm: number, solid: SolidBands): Rows | undefined {
  const all = readings.flatMap((r) => (r.bands ? [{ ...r.bands, at: (r.time - began) / (ended - began) }] : []));
  if (!all.length || all.length < readings.length) return undefined;
  const steps = Math.max(1, Math.round(lengthCm / STEP_CM));
  return Array.from({ length: steps }, (_, i) => {
    const here = all.filter((r) => Math.floor(r.at * steps) === i);
    const used = here.length ? here : [all.reduce((a, b) => (Math.abs(b.at * steps - i - 0.5) < Math.abs(a.at * steps - i - 0.5) ? b : a))];
    const mean = (pick: (r: (typeof all)[number]) => number[]) => solid.base.map((base, b) => short(used.reduce((sum, r) => sum + pick(r)[b], 0) / used.length / base));
    return { ours: mean((r) => r.ours), room: mean((r) => r.room) };
  });
}

interface Packed {
  parts: Record<string, { shape: number[]; scale: number[]; data: string }>;
}
interface Filter {
  weight: Float32Array;
  bias: Float32Array;
  width: number;
}

const WIDE = 48;
const CHANNELS = 41;
const KINDS: Kind[] = ['door', 'window', 'fridge'];

/** A small network that has slid along forty thousand simulated edges. Made by research/train.py. */
export class Ear {
  private readonly filters: Record<string, Filter>;

  constructor({ parts }: Packed) {
    const unpack = ({ scale, data }: Packed['parts'][string]) => {
      const bytes = Int8Array.from(atob(data), (c) => (c.charCodeAt(0) << 24) >> 24);
      const row = bytes.length / scale.length;
      return Float32Array.from(bytes, (v, i) => v * scale[Math.floor(i / row)]);
    };
    this.filters = Object.fromEntries(
      Object.keys(parts)
        .filter((k) => k.endsWith('.weight'))
        .map((k) => [k.slice(0, -7), { weight: unpack(parts[k]), bias: unpack(parts[k.replace('weight', 'bias')]), width: parts[k].shape[2] }]),
    );
  }

  hear(rows: Rows, margin: number[], kind: Kind, edge: Edge): Heard {
    const n = rows.length;
    const input = new Float32Array(CHANNELS * n);
    rows.forEach(({ ours, room }, i) => {
      for (let b = 0; b < BANDS; b++) {
        input[b * n + i] = clip(db(Math.max(ours[b], 0.05)), -13, 40) / 20;
        input[(BANDS + b) * n + i] = clip(db(Math.max(room[b], 1e-3)), -30, 40) / 20;
        input[(2 * BANDS + b) * n + i] = margin[b] / 20;
      }
      input[(36 + KINDS.indexOf(kind)) * n + i] = 1;
      input[39 * n + i] = kind === 'door' && edge === 'bottom' ? 1 : 0;
      input[40 * n + i] = 1;
    });
    const out = this.run(input, n);
    return {
      chance: Array.from({ length: n }, (_, i) => 1 / (1 + Math.exp(-out[i]))),
      widthMm: Array.from({ length: n }, (_, i) => 10 ** out[n + i]),
      within: Array.from({ length: n }, (_, i) => 10 ** Math.exp(clip(out[2 * n + i], -4, 1.5))),
      air: Array.from({ length: n }, (_, i) => 10 ** out[3 * n + i]),
    };
  }

  /** The network itself: five numbers for every place. */
  run(input: Float32Array, n: number): Float32Array {
    let h = bent(this.filter('first', input, n, CHANNELS, 1));
    for (const [k, reach] of [1, 2, 4].entries()) {
      const more = this.filter(`b.${k}`, bent(this.filter(`a.${k}`, h, n, WIDE, reach)), n, WIDE, 1);
      h = h.map((v, i) => v + more[i]);
    }
    return this.filter('last', bent(h), n, WIDE, 1);
  }

  private filter(name: string, input: Float32Array, n: number, from: number, reach: number): Float32Array {
    const { weight, bias, width } = this.filters[name];
    const half = width >> 1;
    const out = new Float32Array(bias.length * n);
    for (let c = 0; c < bias.length; c++) {
      for (let i = 0; i < n; i++) out[c * n + i] = bias[c];
      for (let f = 0; f < from; f++) {
        for (let k = 0; k < width; k++) {
          const w = weight[(c * from + f) * width + k];
          const shift = (k - half) * reach;
          const last = Math.min(n, n - shift);
          for (let i = Math.max(0, -shift); i < last; i++) out[c * n + i] += w * input[f * n + i + shift];
        }
      }
    }
    return out;
  }
}

const bent = (v: Float32Array) => v.map((x) => Math.max(0, x));

let ready: Promise<Ear> | undefined;
/** Fetched once, when someone first needs it. */
export const loadEar = (): Promise<Ear> => (ready ??= import('../data/ear.json').then((m) => new Ear((m as unknown as { default: Packed }).default)));
