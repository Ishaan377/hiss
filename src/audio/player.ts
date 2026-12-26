import { renderHiss } from '../sound/code.ts';
import { claimAudio, keepAwake } from './awake.ts';

/** Turns this device into the hissing one. Call `start` from a tap, or the browser will refuse. */
export class HissPlayer {
  private context?: AudioContext;
  private letSleep?: () => void;

  get playing(): boolean {
    return this.context !== undefined;
  }

  async start(): Promise<void> {
    if (this.context) return;
    claimAudio('playback');
    const context = new AudioContext();
    this.context = context;
    this.letSleep = keepAwake();
    await context.resume();
    const loop = renderHiss(context.sampleRate);
    const buffer = context.createBuffer(1, loop.length, context.sampleRate);
    buffer.copyToChannel(loop, 0);
    const source = new AudioBufferSourceNode(context, { buffer, loop: true });
    const volume = new GainNode(context, { gain: 0 });
    volume.gain.linearRampToValueAtTime(1, context.currentTime + 0.4);
    source.connect(volume).connect(context.destination);
    source.start();
  }

  stop(): void {
    this.letSleep?.();
    void this.context?.close();
    this.context = undefined;
  }
}
