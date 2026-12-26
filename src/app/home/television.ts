import { BAND_HIGH_HZ, BAND_LOW_HZ, renderHiss, tones } from '../../sound/code.ts';
import { PowerSpectrum } from '../../sound/fft.ts';
import { HissMeter, WINDOW_S, type Reading } from '../../sound/meter.ts';

const RATE = 48_000;
const LOOP_S = 4;
/** The part of the band that is drawn: wide enough to see a pattern, narrow enough to see each tone. */
const FROM_HZ = 4000;
const TO_HZ = 5000;
const FLOOR_DB = -72;
const TOP_DB = -36;
const HISS_VOLUME = 0.05;

export interface Column {
  height: number;
  ours: boolean;
}

/** The real listening code, fed with our hiss and a pretend television instead of a microphone. */
export class TelevisionTest {
  readonly columns: Column[];
  readonly hiss: Float32Array<ArrayBuffer>;
  readonly television: Float32Array<ArrayBuffer>;
  readonly rate = RATE;
  private readonly meter = new HissMeter(RATE);
  private readonly spectrum: PowerSpectrum;
  private readonly heard: Float32Array;
  private readonly shape: Float32Array;
  private readonly hz: number[];
  private at = 0;

  constructor(columns = 96) {
    this.hiss = levelled(renderHiss(RATE));
    this.television = levelled(babble(RATE * LOOP_S));
    this.heard = new Float32Array(Math.round(RATE * WINDOW_S));
    this.shape = Float32Array.from(this.heard, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / this.heard.length));
    this.spectrum = new PowerSpectrum(2 ** Math.ceil(Math.log2(this.heard.length)));
    this.hz = Array.from({ length: columns }, (_, i) => FROM_HZ + ((i + 0.5) * (TO_HZ - FROM_HZ)) / columns);
    this.columns = this.hz.map((hz) => ({ height: 0, ours: tones().some((t) => Math.abs(t.hz - hz) <= (TO_HZ - FROM_HZ) / columns) }));
  }

  /** The next stretch of sound. `loud` is the television's power, as a multiple of the hiss. */
  next(loud: number, hissing: boolean): Reading {
    const { heard, hiss, television, shape, spectrum } = this;
    this.at = (this.at + Math.round(RATE * 0.0831)) % hiss.length;
    const theirs = Math.sqrt(loud);
    const ours = hissing ? 1 : 0;
    for (let i = 0; i < heard.length; i++) {
      const k = (this.at + i) % hiss.length;
      // A whisper of steady noise, because no microphone is silent.
      heard[i] = hiss[k] * ours + television[(k * 3 + 7919) % television.length] * 0.012 + television[k] * theirs;
    }
    const reading = this.meter.read(heard);
    const power = spectrum.run(heard.map((v, i) => v * shape[i]));
    const binHz = RATE / spectrum.size;
    this.hz.forEach((hz, i) => {
      const k = Math.round(hz / binHz);
      const db = 10 * Math.log10(((power[k - 1] + power[k] + power[k + 1]) * 8) / heard.length ** 2 + 1e-12);
      this.columns[i].height = Math.min(1, Math.max(0.02, (db - FLOOR_DB) / (TOP_DB - FLOOR_DB)));
    });
    return reading;
  }
}

/** Same typical loudness for both, so "8 times as powerful" means what it says. */
function levelled(sound: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  const typical = Math.sqrt(sound.reduce((sum, v) => sum + v * v, 0) / sound.length);
  return sound.map((v) => (v / typical) * HISS_VOLUME);
}

/** Noise that comes and goes like people talking over an audience. All of it in the hiss's own band, the worst case. */
function babble(count: number): Float32Array<ArrayBuffer> {
  let state = 7;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const noise = Float32Array.from({ length: count }, () => random() * 2 - 1);
  for (const [kind, hz] of [['high', BAND_LOW_HZ], ['high', BAND_LOW_HZ], ['high', BAND_LOW_HZ], ['low', BAND_HIGH_HZ], ['low', BAND_HIGH_HZ], ['low', BAND_HIGH_HZ]] as const) {
    filter(noise, kind, hz);
  }
  const beat = (n: number, i: number) => Math.sin((2 * Math.PI * n * i) / count);
  return noise.map((v, i) => v * (1 + 0.45 * beat(13, i) + 0.25 * beat(29, i)));
}

/** Standard second-order filter, applied in place. */
function filter(sound: Float32Array, kind: 'low' | 'high', hz: number): void {
  const w = (2 * Math.PI * hz) / RATE;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / Math.SQRT2;
  const edge = kind === 'low' ? 1 - cos : 1 + cos;
  const [b0, b1, b2] = [edge / 2, kind === 'low' ? edge : -edge, edge / 2];
  const [a0, a1, a2] = [1 + alpha, -2 * cos, 1 - alpha];
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < sound.length; i++) {
    const x = sound[i];
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    [x2, x1, y2, y1] = [x1, x, y1, y];
    sound[i] = y;
  }
}
