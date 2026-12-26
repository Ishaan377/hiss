import { useEffect, useRef, useState } from 'react';
import cracks from '../../../research/measured_cracks.json';
import slits from '../../../research/measured_slits.json';
import { airflow } from '../../sim/gap.ts';
import { thirdOctave } from '../../sim/slit.ts';

const BANDS_HZ = [1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000];
const LABS = [
  ['2x50 Trompette 2009', 'Trompette, 2009'],
  ['2x50 Gomperts and Kihlman 1967', 'Gomperts and Kihlman, 1967'],
  ['2x50 Kim and An 2009', 'Kim and An, 2009'],
] as const;
const WIDE = 640;
const HIGH = 360;
const LEFT = 58;
const BOTTOM = 44;
const px = (share: number) => LEFT + share * (WIDE - LEFT - 14);
const py = (share: number) => HIGH - BOTTOM - share * (HIGH - BOTTOM - 14);

const toneX = (hz: number) => px(Math.log(hz / 950) / Math.log(5250 / 950));
/** Up means more sound gets through. */
const toneY = (blockedDb: number) => py((11.6 - blockedDb) / 20);
const LINE = Array.from({ length: 60 }, (_, i) => 1000 * 5 ** (i / 59));

const AIR = cracks.map(({ widthMm, depthMm, A, B }) => ({
  widthMm,
  depthMm,
  // They measured half a metre of crack and fitted pressure = A x flow + B x flow squared.
  lab: (2 * 3600 * (-A + Math.sqrt(A * A + 4 * B * 4))) / (2 * B),
  ours: airflow(widthMm, depthMm),
}));
const airAt = (v: number) => (Math.log10(v) + 0.7) / 3;

/** Our sums beside other people's measurements. Nothing was adjusted to fit. */
export function Labs() {
  const [show, setShow] = useState<'sound' | 'air'>('sound');
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setSeen(true);
        watcher.disconnect();
      },
      { threshold: 0.35 },
    );
    watcher.observe(box.current!);
    return () => watcher.disconnect();
  }, []);
  const line = LINE.map((hz, i) => `${i ? 'L' : 'M'}${toneX(hz).toFixed(1)} ${toneY(thirdOctave(hz, 2, 50)).toFixed(1)}`).join('');
  return (
    <div className="labs" ref={box} data-seen={seen}>
      <div className="labs-words">
        <h3>Then we checked it against real laboratories.</h3>
        <div className="switch" data-at={show} role="group" aria-label="What to compare">
          <button type="button" aria-pressed={show === 'sound'} onClick={() => setShow('sound')}>
            Sound
          </button>
          <button type="button" aria-pressed={show === 'air'} onClick={() => setShow('air')}>
            Air
          </button>
        </div>
        {show === 'sound' ? (
          <p>
            Three laboratories measured <a href="https://sp.insul.co.nz/media/32516/ICSV25-Accuracy-of-prediction-methods-for-sound-reduction-of-circular-and-slit-shaped-apertures-Griffin-.pdf">the same 2 mm gap</a>. They’re 5
            to 8 dB apart. Our line is within 3 to 5 of each, and it never saw their numbers.
          </p>
        ) : (
          <p>
            Fifteen <a href="https://www.aivc.org/sites/default/files/airbase_2851.pdf">real cracks, measured in 1987</a>. On the line, we agree exactly. We’re typically 4% off. The thinnest is our worst, 50% out.
          </p>
        )}
      </div>
      <figure key={show}>
        {show === 'sound' ? (
          <svg viewBox={`0 0 ${WIDE} ${HIGH}`} role="img" aria-label="How much sound gets through a gap 2 millimetres wide and 50 deep, from 1 to 5 kilohertz. Our line runs in among the dots of three laboratories.">
            <Axes x={[[1000, '1 kHz'], [2000, '2'], [3150, '3'], [5000, '5 kHz']].map(([hz, name]) => [toneX(hz as number), name as string])} up="More gets through" />
            <path className="labs-line" d={line} pathLength={1} />
            {LABS.map(([key], lab) =>
              BANDS_HZ.map((hz, i) => {
                const v = (slits as Record<string, Record<string, number>>)[key][hz];
                return v === undefined ? null : <Dot key={key + hz} x={toneX(hz)} y={toneY(v)} kind={lab} late={i * 60 + lab * 90} />;
              }),
            )}
          </svg>
        ) : (
          <svg viewBox={`0 0 ${WIDE} ${HIGH}`} role="img" aria-label="Air through fifteen cracks, ours against the laboratory's. All but the thinnest lie on the line.">
            <Axes x={[1, 10, 100].map((v) => [px(airAt(v)), `${v}`])} y={[1, 10, 100].map((v) => [py(airAt(v)), `${v}`])} up="We say, m³ an hour" along="They measured" />
            <path className="labs-line" d={`M${px(airAt(0.25))} ${py(airAt(0.25))}L${px(airAt(170))} ${py(airAt(170))}`} pathLength={1} />
            {AIR.map(({ lab, ours, widthMm, depthMm }, i) => (
              <Dot key={`${widthMm}-${depthMm}`} x={px(airAt(lab))} y={py(airAt(ours))} kind={0} late={i * 50} />
            ))}
          </svg>
        )}
        {show === 'sound' && (
          <figcaption>
            <span data-kind="ours">Our physics</span>
            {LABS.map(([key, name], i) => (
              <span key={key} data-kind={i}>
                {name}
              </span>
            ))}
          </figcaption>
        )}
      </figure>
    </div>
  );
}

function Dot({ x, y, kind, late }: { x: number; y: number; kind: number; late: number }) {
  return (
    <g className="labs-dot" data-kind={kind} style={{ transitionDelay: `${late}ms`, transformOrigin: `${x}px ${y}px` }}>
      {kind === 0 ? <circle cx={x} cy={y} r="7" /> : kind === 1 ? <rect x={x - 6} y={y - 6} width="12" height="12" /> : <path d={`M${x} ${y - 8}l8 14h-16z`} />}
    </g>
  );
}

function Axes({ x, y = [], up, along }: { x: [number, string][]; y?: [number, string][]; up: string; along?: string }) {
  return (
    <g className="labs-axes">
      <path d={`M${LEFT} 10V${HIGH - BOTTOM}H${WIDE - 8}`} />
      {x.map(([at, name]) => (
        <text key={name} x={at} y={HIGH - BOTTOM + 25} textAnchor="middle">
          {name}
        </text>
      ))}
      {y.map(([at, name]) => (
        <text key={name} x={LEFT - 10} y={at + 5} textAnchor="end">
          {name}
        </text>
      ))}
      <text transform={`translate(${y.length ? 14 : LEFT - 16} ${(HIGH - BOTTOM) / 2}) rotate(-90)`} textAnchor="middle">
        {up}
      </text>
      {along && (
        <text x={WIDE - 12} y={HIGH - BOTTOM - 12} textAnchor="end">
          {along}
        </text>
      )}
    </g>
  );
}
