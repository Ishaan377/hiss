import type { Edge } from '../../scan/types.ts';
import { lapOf, spotAtLap, uprightAt, type Frame } from './geometry.ts';
import { picture } from './scene.ts';

export const PHONE = { width: 27, height: 56 };
const BARS = [0.35, 0.7, 1, 0.7, 0.35];

/** The listening phone. Its bottom edge, where the microphone is, stays on the gap. Give `along` to hold it square to one edge. */
export function Phone({ frame, lap, loud, along }: { frame: Frame; lap: number; loud: number; along?: Edge }) {
  const { x, y, outX, outY } = spotAtLap(frame, lap);
  return (
    <g className="phone" transform={`translate(${(x + outX * 2).toFixed(2)} ${(y + outY * 2).toFixed(2)}) rotate(${uprightAt(frame, along ? lapOf(frame, along, 0.5) : lap).toFixed(2)})`} aria-hidden="true">
      <PhoneBody loud={loud} />
    </g>
  );
}

/** Drawn standing up, with the middle of its bottom edge at 0, 0. */
export function PhoneBody({ loud = 0, still = false }: { loud?: number; still?: boolean }) {
  const { width: w, height: h } = PHONE;
  return (
    <>
      <image href={picture.phone} x={-w / 2} y={-h} width={w} height={h} preserveAspectRatio="none" />
      <rect x={-w / 2 + 1.1} y={-h + 1.1} width={w - 2.2} height={h - 2.2} rx={2.6} className="phone-lit" style={{ opacity: loud }} />
      {BARS.map((share, i) => {
        // Still ones are drawn full length and squeezed by whoever moves them.
        const long = still ? 28 : 3 + share * (3 + loud * 22);
        if (still) return <g key={i} transform={`translate(${(i - 2) * 4} ${-h / 2})`}><rect x={-1.1} y={-long / 2} width={2.2} height={long} rx={1.1} className="phone-bar" /></g>;
        return <rect key={i} x={(i - 2) * 4 - 1.1} y={-h / 2 - long / 2} width={2.2} height={long} rx={1.1} className="phone-bar" />;
      })}
    </>
  );
}
