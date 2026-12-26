import { useImperativeHandle, useRef, type Ref } from 'react';

export interface DialHandle {
  /** Where the needle should be, 0 to 1. It gets there the way a needle does. */
  point: (at: number) => void;
}
const SWEEP = 88;
const angle = (at: number) => -SWEEP / 2 + SWEEP * at;
const TICKS = 21;

/** A needle in a glass front, like on an old amplifier. */
export function Dial({ name, tone, ref }: { name: string; tone: 'ours' | 'theirs'; ref: Ref<DialHandle> }) {
  const needle = useRef<SVGGElement>(null);
  const now = useRef({ at: 0, speed: 0, time: 0 });
  useImperativeHandle(ref, () => ({
    point(at) {
      const n = now.current;
      const time = performance.now();
      const dt = Math.min(0.1, (time - n.time) / 1000);
      n.time = time;
      for (let left = dt; left > 1e-6; left -= 1 / 240) {
        const h = Math.min(1 / 240, left);
        n.speed += (190 * (Math.min(1.04, Math.max(-0.03, at)) - n.at) - 15 * n.speed) * h;
        n.at += n.speed * h;
      }
      needle.current?.setAttribute('transform', `rotate(${angle(n.at).toFixed(2)} 100 122)`);
    },
  }));
  return (
    <figure className="dial" data-tone={tone}>
      <svg viewBox="0 0 200 118" aria-hidden="true">
        <defs>
          <clipPath id={`glass-${tone}`}>
            <rect x="1.5" y="1.5" width="197" height="115" rx="9" />
          </clipPath>
        </defs>
        <rect x="1.5" y="1.5" width="197" height="115" rx="9" className="dial-face" />
        <g clipPath={`url(#glass-${tone})`}>
          <path className="dial-loud" d={arc(0.74, 1, 90)} />
          {Array.from({ length: TICKS }, (_, i) => {
            const a = (angle(i / (TICKS - 1)) * Math.PI) / 180;
            const long = i % 5 ? 7 : 13;
            return <path key={i} className="dial-tick" d={`M${100 + 90 * Math.sin(a)} ${122 - 90 * Math.cos(a)}L${100 + (90 - long) * Math.sin(a)} ${122 - (90 - long) * Math.cos(a)}`} />;
          })}
          <g ref={needle} transform={`rotate(${angle(0)} 100 122)`}>
            <path className="dial-needle" d="M100 122V26" />
          </g>
          <circle cx="100" cy="124" r="15" className="dial-hub" />
        </g>
      </svg>
      <figcaption>{name}</figcaption>
    </figure>
  );
}

function arc(from: number, to: number, r: number): string {
  const at = (v: number) => {
    const a = (angle(v) * Math.PI) / 180;
    return `${100 + r * Math.sin(a)} ${122 - r * Math.cos(a)}`;
  };
  return `M${at(from)}A${r} ${r} 0 0 1 ${at(to)}`;
}
