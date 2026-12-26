import { useEffect, useRef, useState } from 'react';
import { noteOf } from '../../sim/slit.ts';
import { Tank } from '../../sim/tank.ts';
import { PHONE, PhoneBody } from '../art/Phone.tsx';
import { Hint } from './Hint.tsx';
import { paintTank } from './paint.ts';
import { isSmall, prefersStill } from './still.ts';

const DOOR_MM = 40;
const CELL_MM = 1.25;
/** Steps of the simulation each second: slow enough to watch 4,000 waves a second go by. */
const STEPS_PER_S = 190;
const LOW_HZ = 2600;
const HIGH_HZ = 9000;
const GAPS_MM = [0, 1.25, 2.5, 3.75, 5, 6.25, 7.5, 10, 12.5, 15];
const NEAR_ITS_NOTE = 0.045;
/** Sound, seen: a slice through two rooms with a door between them. */
export function WaveTank() {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const phone = useRef<SVGGElement>(null);
  const settings = useRef({ gap: 2.5, hz: 3000 });
  const [gap, setGap] = useState(2);
  const [hz, setHz] = useState(3000);
  const [touched, setTouched] = useState(false);
  const [tall] = useState(isSmall);
  settings.current = { gap: GAPS_MM[gap], hz };

  useEffect(() => {
    // Sideways on a wide screen. Standing up on a phone, with the hiss coming from the top.
    const tank = new Tank(tall ? { wide: 344, high: 232, cellMm: CELL_MM } : { wide: 480, high: 232, cellMm: CELL_MM }, tall ? 0.4 : 0.43);
    const { wide, high } = tank;
    const brush = canvas.current!.getContext('2d')!;
    [brush.canvas.width, brush.canvas.height] = tall ? [high, wide] : [wide, high];
    const lit = phone.current!.querySelector<SVGElement>('.phone-lit')!;
    const bars = [...phone.current!.querySelectorAll<SVGElement>('.phone-bar')];
    let was = { gap: -1, hz: -1 };
    let owed = 0;
    let raf = 0;
    let last = 0;
    let loud = 0;
    const paint = () => paintTank(brush, tank, tall);
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const set = settings.current;
      if (set.gap !== was.gap) tank.set(DOOR_MM, set.gap);
      if (set.hz !== was.hz) tank.tune(set.hz);
      was = { ...set };
      owed += dt * STEPS_PER_S;
      const steps = Math.min(8, Math.floor(owed));
      owed -= Math.floor(owed);
      tank.run(steps);
      paint();
      loud += (Math.min(1, Math.sqrt(tank.through().outside) * 13) - loud) * 0.09;
      lit.style.opacity = loud.toFixed(2);
      bars.forEach((bar, i) => bar.setAttribute('transform', `scale(1 ${(0.12 + [0.35, 0.7, 1, 0.7, 0.35][i] * (0.12 + loud * 0.76)).toFixed(3)})`));
      raf = requestAnimationFrame(tick);
    };
    const watcher = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(raf);
      if (!entry.isIntersecting) return;
      if (prefersStill()) {
        tank.set(DOOR_MM, settings.current.gap);
        tank.tune(settings.current.hz);
        tank.run(900);
        paint();
        return;
      }
      last = performance.now();
      raf = requestAnimationFrame(tick);
    });
    watcher.observe(box.current!);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [tall]);

  const mm = GAPS_MM[gap];
  const note = mm ? noteOf(mm, DOOR_MM) : 0;
  const sings = mm > 0 && [1, 2].some((n) => Math.abs(hz / (note * n) - 1) < NEAR_ITS_NOTE);
  // The door is drawn over the grid, so its edges are sharp however few cells there are.
  const [from, to] = tall ? [0.4, 0.4 + DOOR_MM / CELL_MM / 344] : [0.43, 0.43 + DOOR_MM / CELL_MM / 480];
  const open = mm / CELL_MM / 232;
  const slab = (side: 'a' | 'b') => {
    const along = { [tall ? 'top' : 'left']: `${from * 100}%`, [tall ? 'height' : 'width']: `${(to - from) * 100}%` };
    const across = side === 'a' ? { [tall ? 'left' : 'top']: 0 } : { [tall ? 'right' : 'bottom']: 0 };
    return { ...along, ...across, [tall ? 'width' : 'height']: `${(50 - open * 50).toFixed(3)}%` };
  };
  return (
    <div className="tank" data-tall={tall} ref={box}>
      <div className="tank-glass">
        <canvas ref={canvas} role="img" aria-label="Waves of sound from a hissing phone meet a closed door. Where there is a gap, some of them squeeze through and spread out on the other side." />
        <i className="tank-door" style={slab('a')} />
        <i className="tank-door" style={slab('b')} />
        <span className="tank-side" data-side="in">
          Behind the door
        </span>
        <span className="tank-side" data-side="out">
          Your side
        </span>
        <svg className="tank-phone" data-side="in" viewBox={`${-PHONE.width / 2 - 1} ${-PHONE.height - 1} ${PHONE.width + 2} ${PHONE.height + 2}`} aria-hidden="true">
          <PhoneBody loud={1} />
        </svg>
        <svg className="tank-phone" data-side="out" viewBox={`${-PHONE.width / 2 - 1} ${-PHONE.height - 1} ${PHONE.width + 2} ${PHONE.height + 2}`} aria-hidden="true">
          <g ref={phone}>
            <PhoneBody still />
          </g>
        </svg>
        <p className="tank-sings" data-on={sings} aria-live="polite">
          {sings ? 'That’s its note.' : ''}
        </p>
      </div>
      <div className="tank-controls">
        <label>
          <span>
            Note <output>{(hz / 1000).toFixed(1)} kHz</output>
          </span>
          <input
            type="range"
            min={LOW_HZ}
            max={HIGH_HZ}
            step={50}
            value={hz}
            aria-valuetext={`${(hz / 1000).toFixed(1)} kilohertz`}
            onChange={(e) => {
              setTouched(true);
              setHz(Number(e.target.value));
            }}
          />
        </label>
        <label>
          <span>
            Gap <output>{mm ? `${mm} mm` : 'Sealed'}</output>
          </span>
          <input
            type="range"
            min={0}
            max={GAPS_MM.length - 1}
            value={gap}
            aria-valuetext={mm ? `${mm} millimetres` : 'Sealed'}
            onChange={(e) => {
              setTouched(true);
              setGap(Number(e.target.value));
            }}
          />
        </label>
        <Hint gone={touched} className="tank-hint">
          Slide the note until the gap sings
        </Hint>
      </div>
    </div>
  );
}
