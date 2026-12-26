import { memo } from 'react';
import { LEAK_DB, type Profile } from '../../../scan/profile.ts';
import { EDGES } from '../../../scan/types.ts';
import { edgeUnits, lapOf, spotOn, type Frame } from '../../art/geometry.ts';

const EVERY = 3.4;
const LONGEST = 46;
const CLEAR_OF_SEAM = 3;

/** The leaks of one thing, all drawn but hidden. Each piece knows its place, and is switched on when the phone passes. */
export const Spray = memo(function Spray({ frame, profile }: { frame: Frame; profile: Profile }) {
  return (
    <g className="spray">
      {EDGES.flatMap((edge) => {
        const count = Math.round(edgeUnits(frame, edge) / EVERY);
        const steps = profile[edge];
        return Array.from({ length: count }, (_, i) => {
          const t = (i + 0.5) / count;
          const db = Math.max(...steps.slice(Math.floor((i / count) * steps.length), Math.max(Math.floor((i / count) * steps.length) + 1, Math.ceil(((i + 1) / count) * steps.length))).map((v) => v ?? 0));
          const { x, y, outX, outY, alongX, alongY } = spotOn(frame, edge, t);
          const leaking = db >= LEAK_DB;
          const uneven = 0.62 + 0.38 * Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1);
          const long = Math.min(1, 0.16 + (db - LEAK_DB) / 17) * uneven;
          const [bx, by] = [x + outX * CLEAR_OF_SEAM, y + outY * CLEAR_OF_SEAM];
          return (
            <g key={`${edge}${i}`} data-lap={lapOf(frame, edge, t).toFixed(4)}>
              <path d={`M${x - (alongX * EVERY) / 2} ${y - (alongY * EVERY) / 2}l${alongX * EVERY} ${alongY * EVERY}`} className={leaking ? 'seam-hot' : 'seam-shut'} />
              {leaking && (
                <path
                  d={`M${bx} ${by}l${outX * LONGEST + alongX * (uneven - 0.8) * 14} ${outY * LONGEST + alongY * (uneven - 0.8) * 14}`}
                  className="ray"
                  style={{ '--long': long.toFixed(3), transformOrigin: `${bx}px ${by}px` } as React.CSSProperties}
                />
              )}
            </g>
          );
        });
      })}
    </g>
  );
});
