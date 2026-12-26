import { useRef, useState } from 'react';
import type { Microphone, TimedReading } from '../../audio/microphone.ts';
import { solidFrom, type Solid } from '../../scan/build.ts';
import type { Shape } from '../../scan/types.ts';
import { frameFor, MARGIN } from '../art/geometry.ts';
import { PhoneBody } from '../art/Phone.tsx';
import { Room } from '../art/Room.tsx';
import { useReadings } from './useMicrophone.ts';

const NEEDED = 34;

/** Learns how much hiss comes through the solid part, so gaps can be compared with it. */
export function HoldMiddle({ mic, shape, done }: { mic: { current: Microphone | null }; shape: Shape; done: (solid: Solid) => void }) {
  const readings = useRef<TimedReading[] | null>(null);
  const [progress, setProgress] = useState(0);
  const running = progress > 0;
  const frame = frameFor(shape);
  // Two halves of a window meet in the middle, and that join can leak too, so use the glass.
  const x = MARGIN + frame.width * (shape.kind === 'window' ? 0.27 : 0.5);
  const y = MARGIN + frame.height * 0.56;

  useReadings(mic, (reading) => {
    if (!readings.current) return;
    readings.current.push(reading);
    if (readings.current.length < NEEDED) setProgress(readings.current.length / NEEDED);
    else {
      const solid = solidFrom(readings.current);
      readings.current = null;
      done(solid);
    }
  });

  return (
    <>
      <main className="flow-body">
        <h1 tabIndex={-1}>Hold it to the middle.</h1>
        <p>
          Rest the bottom of this phone flat against {shape.kind === 'window' ? 'the glass, in the middle of a pane' : `the middle of the ${shape.kind}`},
          away from any edge. Keep still for three seconds.
        </p>
        <svg viewBox={`${MARGIN - 20} ${MARGIN - 12} ${frame.width + 40} ${frame.height + 30}`} className="middle" aria-hidden="true">
          <Room kind={shape.kind} frame={frame} />
          <g transform={`translate(${x} ${y})`}>
            <PhoneBody loud={progress * 0.5} />
          </g>
        </svg>
      </main>
      <footer className="flow-foot">
        <button
          type="button"
          className="button wide filling"
          style={{ '--filled': progress } as React.CSSProperties}
          onClick={() => {
            if (running) return;
            readings.current = [];
            setProgress(0.01);
          }}
        >
          <span>{running ? 'Keep still' : 'It’s in place'}</span>
        </button>
      </footer>
    </>
  );
}
