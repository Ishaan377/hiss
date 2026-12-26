import { HissMeter, WINDOW_S, type Reading } from '../sound/meter.ts';
import { claimAudio } from './awake.ts';

export type MicProblem = 'refused' | 'missing' | 'insecure' | 'busy';

export class MicError extends Error {
  readonly problem: MicProblem;
  constructor(problem: MicProblem) {
    super(`Microphone ${problem}`);
    this.problem = problem;
  }
}

export interface TimedReading extends Reading {
  /** Middle of the stretch of sound this came from, on the `performance.now()` clock. */
  time: number;
}

const READING_EVERY_MS = 80;
const LARGEST_WINDOW = 32768;

/** Listens for the hiss. Nothing is recorded, and no sound leaves the device. */
export class Microphone {
  private readonly stream: MediaStream;
  private readonly context: AudioContext;
  private readonly listeners = new Set<(reading: TimedReading) => void>();
  private readonly timer: ReturnType<typeof setInterval>;

  private constructor(stream: MediaStream, context: AudioContext, analyser: AnalyserNode) {
    this.stream = stream;
    this.context = context;
    const meter = new HissMeter(context.sampleRate);
    const samples = new Float32Array(analyser.fftSize);
    this.timer = setInterval(() => {
      if (!this.listeners.size) return;
      analyser.getFloatTimeDomainData(samples);
      const reading = { ...meter.read(samples), time: performance.now() - WINDOW_S * 500 };
      for (const tell of this.listeners) tell(reading);
    }, READING_EVERY_MS);
  }

  /** Call from a tap. Rejects with a `MicError` that says what went wrong. */
  static async open(): Promise<Microphone> {
    if (!navigator.mediaDevices?.getUserMedia) throw new MicError(window.isSecureContext ? 'missing' : 'insecure');
    claimAudio('play-and-record');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        // Phones normally tidy up speech, which would scrub our hiss away.
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
      });
    } catch (error) {
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'NotAllowedError' || name === 'SecurityError') throw new MicError('refused');
      throw new MicError(name === 'NotReadableError' || name === 'AbortError' ? 'busy' : 'missing');
    }
    const { context, source } = connect(stream);
    await context.resume();
    const needed = context.sampleRate * WINDOW_S;
    const analyser = new AnalyserNode(context, {
      fftSize: Math.min(LARGEST_WINDOW, 2 ** Math.ceil(Math.log2(needed))),
      smoothingTimeConstant: 0,
    });
    source.connect(analyser);
    return new Microphone(stream, context, analyser);
  }

  /** What the phone still does to the sound, whatever we asked. Saved with lab scans, to explain odd ones. */
  get about(): Record<string, unknown> {
    const s = this.stream.getAudioTracks()[0]?.getSettings() ?? {};
    return {
      sampleRate: this.context.sampleRate,
      echoCancellation: s.echoCancellation,
      noiseSuppression: s.noiseSuppression,
      autoGainControl: s.autoGainControl,
      browser: navigator.userAgent,
    };
  }

  onReading(tell: (reading: TimedReading) => void): () => void {
    this.listeners.add(tell);
    return () => this.listeners.delete(tell);
  }

  /** Keeps the sound from now until the returned function is called. Only used for our own tests. */
  record(): () => Promise<Blob> {
    const recorder = new MediaRecorder(this.stream, { audioBitsPerSecond: 160_000 });
    const parts: Blob[] = [];
    recorder.addEventListener('dataavailable', (event) => parts.push(event.data));
    const finished = new Promise<Blob>((resolve) => {
      recorder.addEventListener('stop', () => resolve(new Blob(parts, { type: recorder.mimeType })));
    });
    recorder.start();
    return () => {
      recorder.stop();
      return finished;
    };
  }

  /** Called if the phone takes the microphone away, for instance when a call comes in. */
  onLost(tell: () => void): void {
    this.stream.getAudioTracks()[0]?.addEventListener('ended', tell);
  }

  close(): void {
    clearInterval(this.timer);
    this.listeners.clear();
    for (const track of this.stream.getTracks()) track.stop();
    void this.context.close();
  }
}

function connect(stream: MediaStream): { context: AudioContext; source: MediaStreamAudioSourceNode } {
  const context = new AudioContext();
  try {
    return { context, source: context.createMediaStreamSource(stream) };
  } catch {
    // Firefox wants the context to run at the microphone's own rate.
    void context.close();
    const matched = new AudioContext({ sampleRate: stream.getAudioTracks()[0]?.getSettings().sampleRate });
    return { context: matched, source: matched.createMediaStreamSource(stream) };
  }
}
