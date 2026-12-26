import { memo, type ReactNode, type Ref, type SVGProps } from 'react';
import { LEAK_DB, type Profile } from '../../scan/profile.ts';
import { EDGES, type Edge, type Shape } from '../../scan/types.ts';
import { edgeUnits, frameFor, spotOn, type Frame } from './geometry.ts';
import { Room } from './Room.tsx';

const SPIKE_EVERY = 3.4;
const LONGEST = 46;
/** Rays start just outside the seam. */
const CLEAR_OF_SEAM = 3;

interface Props extends Omit<SVGProps<SVGSVGElement>, 'children' | 'ref'> {
  shape: Shape;
  profile: Profile;
  /** Which steps to show, for painting the map while someone slides. Everything by default. */
  shows?: (edge: Edge, t: number) => boolean;
  label: string;
  /** Leaves the room out, for when a picture is already behind the map. */
  bare?: boolean;
  children?: (frame: Frame) => ReactNode;
  ref?: Ref<SVGSVGElement>;
}

/** The thing that was scanned, with red rays wherever sound gets past its edge. */
export function LeakMap({ shape, profile, shows, label, bare = false, children, ...rest }: Props) {
  const frame = frameFor(shape);
  return (
    <svg viewBox={`0 0 ${frame.viewWidth} ${frame.viewHeight}`} role="img" aria-label={label} {...rest}>
      {!bare && <Room kind={shape.kind} frame={frame} />}
      {EDGES.map((edge) => (
        <Spikes key={edge} edge={edge} frame={frame} steps={profile[edge]} shows={shows} />
      ))}
      {children?.(frame)}
    </svg>
  );
}

const Spikes = memo(function Spikes({ edge, frame, steps, shows }: { edge: Edge; frame: Frame; steps: (number | null)[]; shows?: Props['shows'] }) {
  const count = Math.max(1, Math.round(edgeUnits(frame, edge) / SPIKE_EVERY));
  return (
    <g className="rays">
      {Array.from({ length: count }, (_, i) => {
        const t = (i + 0.5) / count;
        const db = loudest(steps, i / count, (i + 1) / count);
        if (db === null) return null;
        const { x, y, outX, outY, alongX, alongY } = spotOn(frame, edge, t);
        const leaking = db >= LEAK_DB;
        const on = shows ? shows(edge, t) : true;
        // Uneven lengths, always the same for the same place, so it reads as spray and not as a comb.
        const uneven = 0.62 + 0.38 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1);
        const share = on && leaking ? Math.min(1, 0.16 + (db - LEAK_DB) / 17) : 0;
        const [bx, by] = [x + outX * CLEAR_OF_SEAM, y + outY * CLEAR_OF_SEAM];
        const from = `${bx}px ${by}px`;
        return (
          <g key={i}>
            <path
              d={`M${x - (alongX * SPIKE_EVERY) / 2} ${y - (alongY * SPIKE_EVERY) / 2}l${alongX * SPIKE_EVERY} ${alongY * SPIKE_EVERY}`}
              className={leaking ? 'seam-hot' : 'seam-shut'}
              style={{ opacity: on ? (leaking ? 1 : 0.5) : 0 }}
            />
            <path
              d={`M${bx} ${by}l${outX * LONGEST + alongX * (uneven - 0.8) * 14} ${outY * LONGEST + alongY * (uneven - 0.8) * 14}`}
              className="ray"
              style={{ transform: `scale(${(share * uneven).toFixed(3)})`, transformOrigin: from, opacity: share ? 1 : 0 }}
            />
          </g>
        );
      })}
    </g>
  );
});

function loudest(steps: (number | null)[], from: number, to: number): number | null {
  const a = Math.floor(from * steps.length);
  const b = Math.max(a + 1, Math.ceil(to * steps.length));
  let most: number | null = null;
  for (let i = a; i < b; i++) {
    const db = steps[i];
    if (db !== null && db !== undefined && (most === null || db > most)) most = db;
  }
  return most;
}

/** How loud the map is at one place. */
export function loudnessAt(profile: Profile, edge: Edge, t: number): number {
  const steps = profile[edge];
  return steps[Math.min(steps.length - 1, Math.max(0, Math.floor(t * steps.length)))] ?? 0;
}
