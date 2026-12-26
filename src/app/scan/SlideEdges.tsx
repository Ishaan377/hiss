import { useEffect, useMemo, useRef, useState } from 'react';
import type { Microphone, TimedReading } from '../../audio/microphone.ts';
import { lostTheHiss, slideFrom, type Slide, type Solid } from '../../scan/build.ts';
import { buildProfile, sizeOf } from '../../scan/profile.ts';
import { EDGES, edgeLength, type Edge, type Scan, type Shape } from '../../scan/types.ts';
import { lapOf, spotOn, type Frame } from '../art/geometry.ts';
import { LeakMap } from '../art/LeakMap.tsx';
import { Phone } from '../art/Phone.tsx';
import { toBase64, type KeptSound } from '../lab/kept.ts';
import { useReadings } from './useMicrophone.ts';

const CORNERS: Record<Edge, [string, string]> = {
  top: ['top left', 'top right'],
  right: ['top right', 'bottom right'],
  bottom: ['bottom right', 'bottom left'],
  left: ['bottom left', 'top left'],
};
const WAY: Record<Edge, string> = {
  top: 'Along the top.',
  right: 'Down the right side.',
  bottom: 'Along the bottom.',
  left: 'Up the left side.',
};
const TURN: Record<Edge, number> = { top: 0, right: 90, bottom: 180, left: 270 };
const USUAL_SPEED = 13;

interface Props {
  mic: { current: Microphone | null };
  shape: Shape;
  solid: Solid;
  /** Lab scans keep the sound of each edge as well as the readings. */
  recording: boolean;
  done: (slides: Slide[], sound: KeptSound) => void;
}

/** The scan itself: press at a corner, slide, let go at the next. Four times. */
export function SlideEdges({ mic, shape, solid, recording, done }: Props) {
  const [at, setAt] = useState(0);
  const [slides, setSlides] = useState<Slide[]>([]);
  const [trouble, setTrouble] = useState<'quick' | 'lost' | null>(null);
  const [tapToStop, setTapToStop] = useState(false);
  const [live, setLive] = useState<{ along: number; level: number } | null>(null);
  const run = useRef<{ began: number; readings: TimedReading[] } | null>(null);
  const stopRecording = useRef<(() => Promise<Blob>) | null>(null);
  const sound = useRef<Promise<[Edge, Blob]>[]>([]);
  const speed = useRef(USUAL_SPEED);
  const heading = useRef<HTMLHeadingElement>(null);
  const edge = EDGES[at];
  const [from, to] = CORNERS[edge];
  const length = edgeLength(shape, edge);

  useReadings(mic, (reading) => {
    if (!run.current) return;
    run.current.readings.push(reading);
    const cm = ((reading.time - run.current.began) / 1000) * speed.current;
    setLive({ along: Math.min(1, Math.max(0, cm / length)), level: reading.heard ? reading.level - solid.db : 0 });
  });

  useEffect(() => heading.current?.focus({ preventScroll: true }), [at]);

  const begin = () => {
    if (run.current || trouble === 'lost') return;
    navigator.vibrate?.(12);
    run.current = { began: performance.now(), readings: [] };
    if (recording) stopRecording.current = mic.current?.record() ?? null;
    setTrouble(null);
    setLive({ along: 0, level: 0 });
  };

  const end = () => {
    const finished = run.current;
    if (!finished) return;
    run.current = null;
    navigator.vibrate?.(12);
    setLive(null);
    const blob = stopRecording.current?.();
    stopRecording.current = null;
    const slide = slideFrom(edge, finished.readings, finished.began, performance.now(), length, solid);
    if (!slide) {
      setTrouble('quick');
      return;
    }
    speed.current = length / slide.seconds;
    if (blob) sound.current.push(blob.then((b) => [edge, b]));
    const next = [...slides.filter((s) => s.edge !== edge), slide];
    setSlides(next);
    if (lostTheHiss(solid, slide)) setTrouble('lost');
    else move(next);
  };

  const move = (have: Slide[]) => {
    setTrouble(null);
    if (at + 1 < EDGES.length) setAt(at + 1);
    else void finish(have);
  };
  const finish = async (have: Slide[]) => {
    const kept: KeptSound = {};
    // A redone edge comes later in the list, so its sound replaces the first try.
    for (const [name, blob] of await Promise.all(sound.current)) kept[name] = { type: blob.type, base64: await toBase64(blob) };
    done(have, kept);
  };
  const skip = () => {
    const kept = slides.filter((s) => s.edge !== edge);
    setSlides(kept);
    move(kept);
  };

  const held = run.current;
  const profile = useMemo(() => {
    const now: Slide[] =
      held && live
        ? [{ edge, seconds: 1, heardShare: 1, samples: held.readings.map((r) => ({ at: Math.min(1, (((r.time - held.began) / 1000) * speed.current) / length), level: r.level, noise: r.noise })) }]
        : [];
    const scan = { shape, solidDb: solid.db, edges: [...slides.filter((s) => s.edge !== edge), ...(trouble === 'lost' ? [] : now)] } as unknown as Scan;
    return buildProfile(scan);
    // `live` changes with every reading, which is what should redraw the map.
  }, [held, live, slides, edge, shape, solid.db, length, trouble]);

  const size = live ? sizeOf(live.level) : null;
  const hold = tapToStop
    ? { onClick: () => (run.current ? end() : begin()) }
    : {
        onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          begin();
        },
        onPointerUp: end,
        onPointerCancel: end,
        onKeyDown: (e: React.KeyboardEvent) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
            e.preventDefault();
            begin();
          }
        },
        onKeyUp: (e: React.KeyboardEvent) => {
          if (e.key === ' ' || e.key === 'Enter') end();
        },
      };

  return (
    <>
      <main className="flow-body edges">
        <h1 tabIndex={-1} ref={heading}>
          {trouble === 'lost' ? 'The hiss went quiet.' : WAY[edge]}
        </h1>
        <p aria-live="polite">
          {trouble === 'lost'
            ? 'Is the other phone still hissing, with its screen on? Check it, then do this edge again.'
            : trouble === 'quick'
              ? 'That was too quick to hear anything. Press at the corner and slide about a hand’s width every second.'
              : `Put the bottom of the phone right up to the gap at the ${from} corner. Press, slide to the ${to}, let go.`}
        </p>
        <LeakMap
          shape={shape}
          profile={profile}
          className="edges-map"
          label={`The ${shape.kind}. ${slides.length} of 4 edges done.`}
          shows={(e, t) => e !== edge || !live || t <= live.along + 0.01}
        >
          {(frame) => (
            <>
              {!live && <Way frame={frame} edge={edge} />}
              <Phone along={edge} frame={frame} lap={lapOf(frame, edge, live?.along ?? 0)} loud={live ? Math.min(1, Math.max(0, (live.level - 4) / 14)) : 0} />
            </>
          )}
        </LeakMap>
      </main>
      <footer className="flow-foot">
        {trouble === 'lost' ? (
          <>
            <button key="again" type="button" className="button wide" onClick={() => setTrouble(null)}>
              Do this edge again
            </button>
            <button type="button" className="quiet" onClick={() => move(slides)}>
              Keep it as it is
            </button>
          </>
        ) : (
          <>
            {/* Its own key: otherwise lifting the thumb also presses whatever button takes its place. */}
            <button key="hold" type="button" className="button wide hold" data-size={live ? (size ?? 'none') : undefined} {...hold}>
              {live ? (size ? `${size[0].toUpperCase()}${size.slice(1)} gap here` : 'Listening') : tapToStop ? 'Tap to start' : 'Hold and slide'}
              {!live && (
                <svg viewBox="0 0 30 30" aria-hidden="true" style={{ rotate: `${TURN[edge]}deg` }}>
                  <path d="M4 15h21m-9-9l9 9-9 9" />
                </svg>
              )}
            </button>
            {/* Hidden but still taking up room, so the button never moves from under a thumb. */}
            <div className="flow-extras" style={{ visibility: live ? 'hidden' : 'visible' }}>
              <button type="button" className="quiet" onClick={skip}>
                I can’t reach this one
              </button>
              <button type="button" className="quiet" onClick={() => setTapToStop(!tapToStop)}>
                {tapToStop ? 'Hold instead of tapping' : 'Tap instead of holding'}
              </button>
            </div>
          </>
        )}
      </footer>
    </>
  );
}

/** Shows which edge comes next and which way to go. */
function Way({ frame, edge }: { frame: Frame; edge: Edge }) {
  const a = spotOn(frame, edge, 0.12);
  const b = spotOn(frame, edge, 0.94);
  const out = 30;
  const [ax, ay, bx, by] = [a.x + a.outX * out, a.y + a.outY * out, b.x + b.outX * out, b.y + b.outY * out];
  const back = 13;
  return (
    <g className="way">
      <path d={`M${ax} ${ay}L${bx} ${by}`} className="way-line" />
      <path
        d={`M${bx - b.alongX * back + b.outX * back} ${by - b.alongY * back + b.outY * back}L${bx} ${by}L${bx - b.alongX * back - b.outX * back} ${by - b.alongY * back - b.outY * back}`}
        className="way-head"
      />
    </g>
  );
}
