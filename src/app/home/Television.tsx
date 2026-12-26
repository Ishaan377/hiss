import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { claimAudio } from '../../audio/awake.ts';
import { goSolo, leaveSolo } from '../../audio/solo.ts';
import { picture, TELEVISION } from '../art/scene.ts';
import { Dial, type DialHandle } from './Dial.tsx';
import { Hint } from './Hint.tsx';
import { prefersStill } from './still.ts';
import { TelevisionTest } from './television.ts';

const EVERY_MS = 80;
/** Loudest setting: the television has this many times the power of the hiss. Past here the reading starts to wander. */
const LOUDEST = 8;
const KNOB_FRAMES = 28;
const KNOB_ACROSS = 7;
const KNOB_SWEEP = 270;
/** What the needles show, end to end: 24 dB, with the hiss in a quiet room two thirds of the way up. */
const NEEDLE_DB = 24;
const HISS_AT = 0.64;

const share = (v: number) => `${(v * 100).toFixed(3)}%`;
const at = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }): CSSProperties => ({ left: share(x), top: share(y), width: share(w), height: share(h) });

/** Proof you can poke at: a television you turn up, and the app's own listening code trying not to notice. */
export function Television() {
  const [loud, setLoud] = useState(0);
  const [hissing, setHissing] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [touched, setTouched] = useState(false);
  const [off, setOff] = useState<number | null>(0);
  const settings = useRef({ loud, hissing });
  settings.current = { loud, hissing };
  const box = useRef<HTMLDivElement>(null);
  const set = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLCanvasElement>(null);
  const room = useRef<DialHandle>(null);
  const ours = useRef<DialHandle>(null);
  const turning = useRef<{ x: number; y: number; last: number; at: number } | null>(null);
  const test = useRef<TelevisionTest | null>(null);
  const audio = useRef<{ context: AudioContext; ours: GainNode; theirs: GainNode } | null>(null);

  useEffect(() => {
    let timer = 0;
    let raf = 0;
    let quiet = 0;
    let smooth = 0;
    let missed = 0;
    let shown: number[] = [];
    let needles: [number, number] = [0, 0];
    const tick = () => {
      test.current ??= new TelevisionTest();
      const t = test.current;
      if (!quiet) {
        for (let i = 0; i < 20; i++) quiet += t.next(0, true).level / 20;
        smooth = quiet;
      }
      const now = settings.current;
      const reading = t.next(now.loud, now.hissing);
      missed = reading.heard ? 0 : missed + 1;
      if (reading.heard) smooth += (reading.level - smooth) * 0.16;
      const none = missed > (now.hissing ? 14 : 4);
      setOff(none ? null : Math.round((smooth - quiet) * 10) / 10);
      const everything = 10 * Math.log10((now.hissing ? 1 : 0) + now.loud + 0.004);
      needles = [HISS_AT - 0.375 + everything / NEEDLE_DB + (now.loud ? (Math.random() - 0.5) * 0.05 * Math.min(1, now.loud) : 0), none ? -0.02 : HISS_AT + (smooth - quiet) / NEEDLE_DB];
      shown = t.columns.map((c, i) => (shown[i] ?? c.height) + (c.height - (shown[i] ?? c.height)) * 0.16);
      draw(screen.current, shown, t.columns.map((c) => c.ours));
    };
    const move = () => {
      room.current?.point(needles[0]);
      ours.current?.point(needles[1]);
      // A loud television shakes a little on its legs.
      const shake = prefersStill() ? 0 : Math.max(0, settings.current.loud - 2.5) / (LOUDEST - 2.5);
      if (set.current) set.current.style.translate = shake ? `${((Math.random() - 0.5) * 2.4 * shake).toFixed(2)}px ${((Math.random() - 0.5) * 1.5 * shake).toFixed(2)}px` : '';
      raf = requestAnimationFrame(move);
    };
    const watcher = new IntersectionObserver(([entry]) => {
      window.clearInterval(timer);
      cancelAnimationFrame(raf);
      if (entry.isIntersecting) {
        timer = window.setInterval(tick, prefersStill() ? 600 : EVERY_MS);
        raf = requestAnimationFrame(move);
      } else setPlaying(false);
    });
    watcher.observe(box.current!);
    return () => {
      watcher.disconnect();
      window.clearInterval(timer);
      cancelAnimationFrame(raf);
      void audio.current?.context.close();
      audio.current = null;
    };
  }, []);

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const now = a.context.currentTime;
    // Turned down together, so the loudest setting is still kind to ears.
    const all = playing ? 0.9 / Math.sqrt(1 + loud) : 0;
    a.ours.gain.setTargetAtTime(hissing ? all : 0, now, 0.05);
    a.theirs.gain.setTargetAtTime(all * Math.sqrt(loud), now, 0.05);
  }, [loud, hissing, playing]);

  const mute = useRef(() => setPlaying(false)).current;
  const play = () => {
    if (!audio.current) {
      test.current ??= new TelevisionTest();
      const { hiss, television, rate } = test.current;
      claimAudio('playback');
      const context = new AudioContext();
      void context.resume();
      const voice = (sound: Float32Array<ArrayBuffer>) => {
        const buffer = context.createBuffer(1, sound.length, rate);
        buffer.copyToChannel(sound, 0);
        const volume = new GainNode(context, { gain: 0 });
        const source = new AudioBufferSourceNode(context, { buffer, loop: true });
        source.connect(volume).connect(context.destination);
        source.start();
        return volume;
      };
      audio.current = { context, ours: voice(hiss), theirs: voice(television) };
    }
    if (playing) leaveSolo(mute);
    else goSolo(mute);
    setPlaying(!playing);
  };

  const turnTo = (value: number) => {
    setTouched(true);
    setLoud(Math.min(LOUDEST, Math.max(0, value)));
  };
  const bearing = (event: PointerEvent) => {
    const t = turning.current!;
    return (Math.atan2(event.clientX - t.x, t.y - event.clientY) * 180) / Math.PI;
  };
  const says = loud === 0 ? 'Off' : loud < 0.9 ? 'Quieter than the hiss' : loud < 1.5 ? 'As loud as the hiss' : `${Math.round(loud)} times the power of the hiss`;
  const frame = Math.round((loud / LOUDEST) * (KNOB_FRAMES - 1));

  return (
    <div className="telly" ref={box}>
      <div className="telly-set" ref={set}>
        <img src={picture.television} alt="A small blue television on brass legs, with a big round volume knob." loading="lazy" />
        <div className="telly-screen" style={at(TELEVISION.screen)}>
          <canvas ref={screen} role="img" aria-label="The sound between 4 and 5 kilohertz. The hiss is a row of tall red spikes. The television fills the spaces between them." />
        </div>
        <label className="telly-knob" style={at(TELEVISION.knob)}>
          <span className="visually-hidden">Television volume</span>
          <input type="range" min={0} max={LOUDEST} step={0.25} value={loud} aria-valuetext={says} onChange={(e) => turnTo(Number(e.target.value))} />
          <i
            style={{ backgroundImage: `url(${picture.knob})`, backgroundSize: `${KNOB_ACROSS * 100}% ${(KNOB_FRAMES / KNOB_ACROSS) * 100}%`, backgroundPosition: `${((frame % KNOB_ACROSS) / (KNOB_ACROSS - 1)) * 100}% ${(Math.floor(frame / KNOB_ACROSS) / (KNOB_FRAMES / KNOB_ACROSS - 1)) * 100}%` }}
            onPointerDown={(event) => {
              event.preventDefault();
              const knob = event.currentTarget.getBoundingClientRect();
              event.currentTarget.setPointerCapture(event.pointerId);
              turning.current = { x: knob.left + knob.width / 2, y: knob.top + knob.height / 2, last: 0, at: loud };
              turning.current.last = bearing(event);
              setTouched(true);
            }}
            onPointerMove={(event) => {
              const t = turning.current;
              if (!t) return;
              const to = bearing(event);
              // The short way round, so passing underneath doesn't spin it back.
              const by = ((to - t.last + 540) % 360) - 180;
              t.last = to;
              t.at = Math.min(LOUDEST, Math.max(0, t.at + (by / KNOB_SWEEP) * LOUDEST));
              turnTo(Math.round(t.at * 4) / 4);
            }}
            onPointerUp={() => (turning.current = null)}
            onPointerCancel={() => (turning.current = null)}
          />
        </label>
        <Hint gone={touched} className="telly-hint">
          Turn it up
        </Hint>
      </div>
      <div className="telly-side">
        <div className="telly-dials">
          <Dial name="Everything in the room" tone="theirs" ref={room} />
          <Dial name="What Hiss hears" tone="ours" ref={ours} />
        </div>
        <p className="telly-says" aria-live="off">
          {off === null ? (
            <>
              <b>No hiss.</b> It won’t claim to hear what isn’t there.
            </>
          ) : (
            <>
              <b>Off by {Math.abs(off).toFixed(1)} dB.</b> {loud === 0 ? 'The room is silent. Now turn the television up.' : `Television: ${says.charAt(0).toLowerCase()}${says.slice(1)}.`}
            </>
          )}
        </p>
        <div className="actions">
          <button type="button" className="button" aria-pressed={playing} onClick={play}>
            {playing ? 'Mute' : 'Let me hear it'}
          </button>
          <button type="button" className="quiet" aria-pressed={!hissing} onClick={() => setHissing(!hissing)}>
            {hissing ? 'Stop the hiss' : 'Start the hiss'}
          </button>
        </div>
      </div>
    </div>
  );
}

function draw(canvas: HTMLCanvasElement | null, heights: number[], ours: boolean[]) {
  const brush = canvas?.getContext('2d');
  if (!canvas || !brush) return;
  const sharp = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.round(canvas.clientWidth * sharp);
  const height = Math.round(canvas.clientHeight * sharp);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  brush.clearRect(0, 0, width, height);
  const each = width / heights.length;
  for (const mine of [false, true]) {
    brush.fillStyle = mine ? '#ff5232' : '#8fb0ea';
    heights.forEach((tall, i) => {
      if (ours[i] === mine) brush.fillRect(i * each + each * 0.12, height * (1 - tall), each * 0.76, height * tall);
    });
  }
}
