import type { Edge } from '../scan/types.ts';
import { claimAudio } from './awake.ts';

const REACH_S = 0.12;
const FADE_S = 0.05;
const SHORTEST_GAP_S = 0.06;

/** Plays the sound of a real scan back at whatever place the phone is, by looping a sliver of it. */
export class RecordedSound {
  private readonly files: Partial<Record<Edge, string>>;
  private readonly buffers = new Map<Edge, AudioBuffer>();
  private context?: AudioContext;
  private playing?: { source: AudioBufferSourceNode; volume: GainNode; since: number };
  private later = 0;

  constructor(files: Partial<Record<Edge, string>>) {
    this.files = files;
  }

  /** Call from a tap or a drag, or the browser will refuse. */
  start(): void {
    if (this.context) return;
    claimAudio('playback');
    const context = new AudioContext();
    this.context = context;
    void context.resume();
    for (const [edge, file] of Object.entries(this.files) as [Edge, string][]) {
      void fetch(file)
        .then((r) => r.arrayBuffer())
        .then((data) => context.decodeAudioData(data))
        .then((buffer) => this.buffers.set(edge, buffer))
        .catch(() => undefined);
    }
  }

  hear(edge: Edge, t: number): void {
    const { context } = this;
    const buffer = this.buffers.get(edge);
    if (!context || !buffer) return;
    const now = context.currentTime;
    window.clearTimeout(this.later);
    if (this.playing && now - this.playing.since < SHORTEST_GAP_S) {
      // Moving fast. Come back for the last place, or the sound would be left behind.
      this.later = window.setTimeout(() => this.hear(edge, t), SHORTEST_GAP_S * 1000);
      return;
    }
    const middle = Math.min(buffer.duration - REACH_S, Math.max(REACH_S, t * buffer.duration));
    const volume = new GainNode(context, { gain: 0 });
    volume.gain.linearRampToValueAtTime(1, now + FADE_S);
    const source = new AudioBufferSourceNode(context, { buffer, loop: true, loopStart: middle - REACH_S, loopEnd: middle + REACH_S });
    source.connect(volume).connect(context.destination);
    source.start(now, middle - REACH_S);
    this.fadeOut();
    this.playing = { source, volume, since: now };
  }

  hush(): void {
    window.clearTimeout(this.later);
    this.fadeOut();
  }

  stop(): void {
    window.clearTimeout(this.later);
    void this.context?.close();
    this.context = undefined;
    this.playing = undefined;
    this.buffers.clear();
  }

  private fadeOut(): void {
    if (!this.context || !this.playing) return;
    const { source, volume } = this.playing;
    const now = this.context.currentTime;
    volume.gain.cancelScheduledValues(now);
    volume.gain.setTargetAtTime(0, now, FADE_S / 2);
    source.stop(now + FADE_S * 4);
    this.playing = undefined;
  }
}
