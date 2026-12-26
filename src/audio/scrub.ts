import { renderHiss } from '../sound/code.ts';
import { claimAudio } from './awake.ts';

/** Volume of the hiss through the solid door. Leaks are louder by exactly as much as the map says. */
const SOLID_VOLUME = 0.022;
const LOUDEST = 0.42;
/** With the door wide open. */
const OPEN_VOLUME = 0.2;

const RATE = 48_000;
let ready: Float32Array<ArrayBuffer> | undefined;
/** Works the hiss out ahead of time, so the first tap isn't kept waiting. The browser matches the rate itself. */
export const prepareHiss = (): Float32Array<ArrayBuffer> => (ready ??= renderHiss(RATE));

/** Lets you hear a map: the hiss swells as you slide over a leak. */
export class ScrubSound {
  private context?: AudioContext;
  private volume?: GainNode;
  private rub?: { volume: GainNode; tone: BiquadFilterNode };

  /** Call from a tap or a drag, or the browser will refuse. */
  start(): void {
    // On a phone the first touch may not count as permission. The next one does.
    if (this.context) return void this.context.resume();
    claimAudio('playback');
    const context = new AudioContext();
    void context.resume();
    const loop = prepareHiss();
    const buffer = context.createBuffer(1, loop.length, RATE);
    buffer.copyToChannel(loop, 0);
    this.volume = new GainNode(context, { gain: 0 });
    const source = new AudioBufferSourceNode(context, { buffer, loop: true });
    source.connect(this.volume).connect(context.destination);
    source.start();
    // Plastic sliding on rubber: soft noise that gets louder and brighter with speed.
    const grit = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = grit.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const rubbing = new AudioBufferSourceNode(context, { buffer: grit, loop: true });
    const tone = new BiquadFilterNode(context, { type: 'bandpass', frequency: 500, Q: 0.8 });
    const volume = new GainNode(context, { gain: 0 });
    rubbing.connect(tone).connect(volume).connect(context.destination);
    rubbing.start();
    this.rub = { volume, tone };
    this.context = context;
  }

  /** The phone sliding along the seal. `speed` is 0 to 1. */
  slide(speed: number): void {
    if (!this.context || !this.rub) return;
    const now = this.context.currentTime;
    this.rub.volume.gain.setTargetAtTime(0.05 * Math.min(1, speed) ** 1.3, now, 0.03);
    this.rub.tone.frequency.setTargetAtTime(320 + 900 * Math.min(1, speed), now, 0.04);
  }

  hear(db: number): void {
    if (!this.context || !this.volume) return;
    const volume = Math.min(LOUDEST, SOLID_VOLUME * 10 ** (db / 20));
    this.volume.gain.setTargetAtTime(volume, this.context.currentTime, 0.04);
  }

  /** The door swinging shut: 1 is wide open, 0 is closed. */
  through(open: number): void {
    if (!this.context || !this.volume) return;
    const volume = SOLID_VOLUME + (OPEN_VOLUME - SOLID_VOLUME) * open;
    this.volume.gain.setTargetAtTime(volume, this.context.currentTime, 0.03);
  }

  /** The door landing on its rubber seal: a low knock and a puff of air. */
  thunk(hard = 1): void {
    const { context } = this;
    if (!context) return;
    const now = context.currentTime;
    const loud = 0.35 + 0.65 * Math.min(1, hard);
    const knock = new OscillatorNode(context, { frequency: 118 });
    knock.frequency.exponentialRampToValueAtTime(46, now + 0.14);
    const body = new GainNode(context, { gain: 0.5 * loud });
    body.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    knock.connect(body).connect(context.destination);
    knock.start(now);
    knock.stop(now + 0.25);

    const puff = context.createBuffer(1, Math.round(context.sampleRate * 0.12), context.sampleRate);
    const data = puff.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
    const source = new AudioBufferSourceNode(context, { buffer: puff });
    source.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: 620 })).connect(new GainNode(context, { gain: 0.4 * loud })).connect(context.destination);
    source.start(now);
  }

  hush(): void {
    if (!this.context) return;
    this.volume?.gain.setTargetAtTime(0, this.context.currentTime, 0.12);
    this.rub?.volume.gain.setTargetAtTime(0, this.context.currentTime, 0.05);
  }

  stop(): void {
    void this.context?.close();
    this.context = undefined;
    this.volume = undefined;
  }
}
