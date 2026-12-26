import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { goSolo, leaveSolo } from '../../audio/solo.ts';
import tuning from '../../data/organ.json';
import { loadEar, type Ear } from '../../scan/ear.ts';
import { edgeWithGap, verdict } from '../../sim/edge.ts';
import { airflow } from '../../sim/gap.ts';
import { heardThrough } from '../../sim/slit.ts';
import { tones } from '../../sound/code.ts';
import { ORGAN, picture } from '../art/scene.ts';
import { Hint } from './Hint.tsx';
import { BEAT_MS, ODE, OrganSound } from './organ.ts';

const KEYS = 'asdfghjk';
/** Doors about this thick. */
const LIKE: Record<number, string> = { 0: 'a church door', 5: 'a front door', 7: 'a bedroom door' };
const WIDTHS = Array.from({ length: 41 }, (_, i) => 0.2 * 25 ** (i / 40));
const MARKS = [0.2, 0.5, 1, 2, 5];
const along = (mm: number) => Math.log(mm / 0.2) / Math.log(25);
const LOW_DB = -20;
const HIGH_DB = 18;
const tall = (db: number) => Math.min(1, Math.max(0.02, (db - LOW_DB) / (HIGH_DB - LOW_DB)));
const mm = (v: number) => (v < 0.95 ? v.toFixed(1) : v < 1.95 ? (Math.round(v * 5) / 5).toFixed(1) : (Math.round(v * 2) / 2).toString());
const RAYS = [-26, -15, -5, 5, 15, 26];

/** Eight real gaps you can play, then one you can open wider while the network listens. */
export function Organ() {
  const sound = useRef<OrganSound | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const lit = useRef<(HTMLDivElement | null)[]>([]);
  const held = useRef(new Set<number>());
  const finger = useRef<number | null>(null);
  const tune = useRef(0);
  const [note, setNote] = useState(5);
  const [touched, setTouched] = useState(false);
  const [playing, setPlaying] = useState(false);

  const light = (n: number, on: boolean) => {
    const el = lit.current[n];
    if (el) el.dataset.on = String(on);
  };
  const press = (n: number) => {
    if (held.current.has(n)) return;
    sound.current ??= new OrganSound();
    goSolo(stop);
    held.current.add(n);
    sound.current.press(n);
    light(n, true);
    setNote(n);
  };
  const lift = (n: number) => {
    if (!held.current.delete(n)) return;
    sound.current?.lift(n);
    light(n, false);
  };
  const stop = useRef(() => {
    window.clearTimeout(tune.current);
    tune.current = 0;
    setPlaying(false);
    for (const n of [...held.current]) lift(n);
  }).current;

  const perform = () => {
    setTouched(true);
    if (playing) {
      stop();
      leaveSolo(stop);
      return;
    }
    sound.current ??= new OrganSound();
    sound.current.start();
    goSolo(stop);
    setPlaying(true);
    const step = (i: number) => {
      if (i === ODE.length) return stop();
      const [n, beats] = ODE[i];
      press(n);
      window.setTimeout(() => lift(n), beats * BEAT_MS * 0.86);
      tune.current = window.setTimeout(() => step(i + 1), beats * BEAT_MS);
    };
    step(0);
  };

  useEffect(() => {
    let visible = false;
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) stop();
    });
    watcher.observe(box.current!);
    const which = (event: KeyboardEvent) => (event.metaKey || event.ctrlKey || event.altKey || event.target instanceof HTMLInputElement ? -1 : KEYS.indexOf(event.key.toLowerCase()));
    const down = (event: KeyboardEvent) => {
      const n = visible && !event.repeat && event.key.length === 1 ? which(event) : -1;
      if (n >= 0) press(n);
    };
    const up = (event: KeyboardEvent) => {
      const n = event.key.length === 1 ? which(event) : -1;
      if (n >= 0) lift(n);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      watcher.disconnect();
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      stop();
      sound.current?.close();
      sound.current = null;
    };
    // Everything it uses lives in refs.
  }, []);

  /** Which gap is under a finger, so you can run along them like a xylophone. */
  const under = (event: PointerEvent) => {
    const room = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - room.left) / room.width;
    return ORGAN.slits.reduce((best, s, i) => (Math.abs(s - x) < Math.abs(ORGAN.slits[best] - x) ? i : best), 0);
  };
  const slideTo = (n: number | null) => {
    if (n === finger.current) return;
    if (finger.current !== null) lift(finger.current);
    finger.current = n;
    if (n !== null) press(n);
  };

  return (
    <div className="organ" ref={box}>
      <div
        className="organ-room"
        onPointerDown={(event) => {
          if (event.button) return;
          setTouched(true);
          if (tune.current) stop();
          event.currentTarget.setPointerCapture(event.pointerId);
          slideTo(under(event));
        }}
        onPointerMove={(event) => finger.current !== null && slideTo(under(event))}
        onPointerUp={() => slideTo(null)}
        onPointerCancel={() => slideTo(null)}
      >
        <img src={picture.organ} alt="Eight pairs of blue enamel blocks in a row, tallest on the left. Each pair has one thin gap between them." loading="lazy" draggable={false} />
        {ORGAN.notes.map(([x, , w], i) => (
          <div
            key={x}
            ref={(el) => void (lit.current[i] = el)}
            className="organ-lit"
            style={{ left: `${x * 100}%`, width: `${w * 100}%`, backgroundImage: `url(${picture.organLit})`, backgroundSize: `${100 / w}% 100%`, backgroundPosition: `${(x / (1 - w)) * 100}% 0` }}
          >
            <svg viewBox="-40 -60 80 60" style={{ top: `${ORGAN.notes[i][1] * 100}%` }} aria-hidden="true">
              {RAYS.map((lean, k) => (
                <path key={lean} d="M0 -5V-46" transform={`rotate(${lean}) scale(1 ${0.62 + 0.38 * Math.abs(Math.sin(k * 7.3 + i))})`} />
              ))}
            </svg>
          </div>
        ))}
        {ORGAN.notes.map(([x, y, w, h], i) => (
          <button
            key={x}
            type="button"
            className="organ-key"
            style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}
            aria-label={`Play ${tuning.names[i]}, a gap ${Math.round(tuning.deepMm[i])} millimetres deep`}
            onKeyDown={(event) => {
              if (event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return;
              event.preventDefault();
              setTouched(true);
              press(i);
            }}
            onKeyUp={() => lift(i)}
            onBlur={() => lift(i)}
          >
            <span>{Math.round(tuning.deepMm[i])}</span>
          </button>
        ))}
        <Hint gone={touched} className="organ-hint">
          Play a gap
        </Hint>
      </div>
      <div className="organ-under">
        <p>
          <b>{Math.round(tuning.deepMm[note])} mm deep</b>
          {LIKE[note] ? `, like ${LIKE[note]}. ` : '. '}
          It sings {(tuning.hz[note] / 1000).toFixed(1)} kHz.
        </p>
        <button type="button" className="button" aria-pressed={playing} onClick={perform}>
          {playing ? 'Stop the music' : 'Play me something'}
        </button>
      </div>
      <Wider deep={tuning.deepMm[note]} />
    </div>
  );
}

/** You choose how wide the gap is. The network only gets the sound. */
function Wider({ deep }: { deep: number }) {
  const [at, setAt] = useState(18);
  const [ear, setEar] = useState<Ear | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const wide = WIDTHS[at];

  useEffect(() => {
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        watcher.disconnect();
        void loadEar().then(setEar);
      },
      { rootMargin: '60% 0px' },
    );
    watcher.observe(box.current!);
    return () => watcher.disconnect();
  }, []);

  const through = useMemo(() => tones().map(({ hz }) => heardThrough(hz, wide, deep)), [wide, deep]);
  const guess = useMemo(() => {
    if (!ear) return undefined;
    const { rows, margin } = edgeWithGap(wide, deep, 30, 70, 100);
    let took = Infinity;
    let heard = ear.hear(rows, margin, 'door', 'right');
    // Timed twice more, because the first run is also when the browser learns the code.
    for (let i = 0; i < 2; i++) {
      const began = performance.now();
      heard = ear.hear(rows, margin, 'door', 'right');
      took = Math.min(took, performance.now() - began);
    }
    return { range: verdict(heard), took };
  }, [ear, wide, deep]);
  const air = airflow(wide, deep);
  const range = guess?.range;
  return (
    <div className="wider" ref={box}>
      <figure className="wider-notes">
        <svg viewBox="0 0 960 300" role="img" aria-label={`How much of each of the 96 notes gets through a gap ${mm(wide)} millimetres wide and ${Math.round(deep)} deep.`} preserveAspectRatio="none">
          {through.map((db, i) => (
            <rect key={i} x={i * 10 + 1.5} width={7} y={0} height={300} style={{ transform: `scaleY(${tall(db).toFixed(3)})` }} />
          ))}
        </svg>
        <figcaption>
          <span>3 kHz</span>
          <span>What gets through, note by note</span>
          <span>9 kHz</span>
        </figcaption>
      </figure>
      <div className="wider-game">
        <h3>Now open it wider. The network only gets the sound.</h3>
        <label className="ruler">
          <span className="ruler-top">
            You set <output>{mm(wide)} mm</output>
          </span>
          <input type="range" min={0} max={WIDTHS.length - 1} value={at} aria-valuetext={`${mm(wide)} millimetres`} onChange={(e) => setAt(Number(e.target.value))} />
          <span className="ruler-says" aria-hidden="true">
            {range && <i style={{ left: `${Math.max(0, along(range[0])) * 100}%`, right: `${(1 - Math.min(1, along(range[1]))) * 100}%` }} />}
          </span>
          <span className="ruler-marks" aria-hidden="true">
            {MARKS.map((m) => (
              <span key={m} style={{ left: `${along(m) * 100}%` }}>
                {m}
              </span>
            ))}
          </span>
        </label>
        <p className="wider-says" aria-live="polite">
          <b>{!guess ? 'Listening' : range ? `Hiss says ${mm(range[0])} to ${mm(range[1])} mm` : 'Hiss says nothing it would bet on'}</b>
          {!guess
            ? 'Waking the network up.'
            : range
              ? `${air < 0.1 ? 'Hardly any air' : `About ${air < 10 ? air.toFixed(1) : Math.round(air)} m³ of air an hour`} through each metre, in a light wind.`
              : 'A hair’s width. It would rather miss one than make one up.'}
        </p>
        <p className="wider-small">The real network, running on this device: 66,000 weights{guess ? `, ${Math.max(1, Math.round(guess.took))} thousandths of a second` : ''}.</p>
      </div>
    </div>
  );
}
