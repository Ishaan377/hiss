import { claimAudio } from '../../audio/awake.ts';
import tuning from '../../data/organ.json';
import { insulation } from '../../sim/slit.ts';

/** How quickly a note speaks and dies away, in seconds. */
const SPEAKS = 0.02;
const DIES = 0.16;
const OVERTONES = 3;

interface Voice {
  volume: GainNode;
  parts: AudioScheduledSourceNode[];
}

/** Eight gaps blown like pipes. The pitch and the strength of each overtone come from the physics of the gap. */
export class OrganSound {
  private context?: AudioContext;
  private out?: GainNode;
  private breath?: AudioBuffer;
  private readonly voices = new Map<number, Voice>();

  start(): void {
    if (this.context) return void this.context.resume();
    claimAudio('playback');
    const context = new AudioContext();
    void context.resume();
    const out = new GainNode(context, { gain: 0.5 });
    // A tiled kitchen, made of noise that fades.
    const long = Math.round(context.sampleRate * 1.3);
    const hall = context.createBuffer(2, long, context.sampleRate);
    for (const side of [0, 1]) {
      const data = hall.getChannelData(side);
      let soft = 0;
      for (let i = 0; i < long; i++) {
        soft += (Math.random() * 2 - 1 - soft) * 0.45;
        data[i] = soft * Math.exp((-5.2 * i) / long);
      }
    }
    const echo = new ConvolverNode(context, { buffer: hall });
    out.connect(context.destination);
    out.connect(echo).connect(new GainNode(context, { gain: 0.34 })).connect(context.destination);
    const breath = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = breath.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    [this.context, this.out, this.breath] = [context, out, breath];
  }

  press(note: number, hard = 1): void {
    this.start();
    this.lift(note);
    const { context, out, breath } = this;
    if (!context || !out || !breath) return;
    const now = context.currentTime;
    const hz = tuning.hz[note];
    const deep = tuning.deepMm[note];
    const volume = new GainNode(context, { gain: 0 });
    // Low pipes need more breath to sound as loud.
    volume.gain.setTargetAtTime(hard * (0.95 - note * 0.055), now, SPEAKS);
    volume.connect(out);
    const parts: AudioScheduledSourceNode[] = [];
    const air = new AudioBufferSourceNode(context, { buffer: breath, loop: true });
    for (let n = 1; n <= OVERTONES; n++) {
      if (hz * n > context.sampleRate * 0.45) break;
      const share = 10 ** ((insulation(hz, tuning.widthMm, deep) - insulation(hz * n, tuning.widthMm, deep)) / 20) * 0.42 ** (n - 1);
      const pipe = new BiquadFilterNode(context, { type: 'bandpass', frequency: hz * n, Q: 46 });
      air.connect(pipe).connect(new GainNode(context, { gain: 2.3 * share })).connect(volume);
      const core = new OscillatorNode(context, { frequency: hz * n });
      core.connect(new GainNode(context, { gain: 0.085 * share })).connect(volume);
      core.start(now);
      parts.push(core);
    }
    air.start(now, Math.random());
    parts.push(air);
    this.voices.set(note, { volume, parts });
  }

  lift(note: number): void {
    const voice = this.voices.get(note);
    if (!voice || !this.context) return;
    this.voices.delete(note);
    const now = this.context.currentTime;
    voice.volume.gain.cancelScheduledValues(now);
    voice.volume.gain.setTargetAtTime(0, now, DIES / 3);
    for (const part of voice.parts) part.stop(now + DIES * 2.4);
  }

  hush(): void {
    for (const note of [...this.voices.keys()]) this.lift(note);
  }
  close(): void {
    this.hush();
    void this.context?.close();
    this.context = undefined;
  }
}

/** Beethoven, 1824. Which gap, and for how many beats. */
export const ODE: [number, number][] = [
  [2, 1], [2, 1], [3, 1], [4, 1], [4, 1], [3, 1], [2, 1], [1, 1], [0, 1], [0, 1], [1, 1], [2, 1], [2, 1.5], [1, 0.5], [1, 2],
  [2, 1], [2, 1], [3, 1], [4, 1], [4, 1], [3, 1], [2, 1], [1, 1], [0, 1], [0, 1], [1, 1], [2, 1], [1, 1.5], [0, 0.5], [0, 2],
];
export const BEAT_MS = 400;
