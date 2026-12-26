import { useEffect, useRef, useState } from 'react';
import { airflow } from '../../sim/gap.ts';
import { HOLE_FRAMES, HOLE_FROM_MM, HOLE_TO_MM, picture } from '../art/scene.ts';
import { FrameStrip } from './stage/frames.ts';
import { prefersStill } from './still.ts';

/** All the way round a front door 90 cm wide and 205 high. */
const ROUND_M = 5.9;
const DOOR_MM = 44;
const SMALL_BEDROOM_M3 = 30;
const FLAKES = 34;

interface Flake {
  x: number;
  y: number;
  far: number;
  drift: number;
  fall: number;
}

/** Every thin gap round a front door, added up and cut out of the middle of it. */
export function Hole() {
  const [at, setAt] = useState(8);
  const canvas = useRef<HTMLCanvasElement>(null);
  const snow = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const strip = useRef<FrameStrip | null>(null);
  const size = useRef(at);
  size.current = at;

  useEffect(() => {
    const frames = new FrameStrip(canvas.current!, picture.hole, HOLE_FRAMES, HOLE_FRAMES);
    strip.current = frames;
    let raf = 0;
    let last = 0;
    const flakes: Flake[] = Array.from({ length: FLAKES }, () => fresh(Math.random()));
    const blow = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const brush = snow.current?.getContext('2d');
      if (brush) {
        const side = 400;
        if (brush.canvas.width !== side) brush.canvas.width = brush.canvas.height = side;
        brush.clearRect(0, 0, side, side);
        const half = 0.024 + (size.current / (HOLE_FRAMES - 1)) * 0.047;
        // A bigger hole lets in more snow.
        const busy = Math.round(FLAKES * (0.25 + (0.75 * size.current) / (HOLE_FRAMES - 1)));
        flakes.forEach((f, i) => {
          f.far += dt * 0.34;
          if (f.far > 1) Object.assign(f, fresh(0));
          if (i >= busy) return;
          const spread = half + f.far * 0.34;
          const x = 0.499 + f.x * spread + f.drift * f.far * 0.12;
          const y = 0.479 + f.y * spread * 0.8 + f.fall * f.far ** 1.8 * 0.42;
          brush.globalAlpha = Math.min(1, f.far * 8) * (1 - f.far) ** 0.7;
          brush.beginPath();
          brush.arc(x * side, y * side, 0.8 + f.far * 2.6, 0, 7);
          brush.fillStyle = '#fff';
          brush.fill();
        });
      }
      raf = requestAnimationFrame(blow);
    };
    const watcher = new IntersectionObserver(
      ([entry]) => {
        cancelAnimationFrame(raf);
        if (!entry.isIntersecting) return;
        frames.load();
        frames.show(size.current);
        last = performance.now();
        if (!prefersStill()) raf = requestAnimationFrame(blow);
      },
      { rootMargin: '40% 0px' },
    );
    watcher.observe(box.current!);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(raf);
      frames.close();
    };
  }, []);

  const mm = HOLE_FROM_MM + ((HOLE_TO_MM - HOLE_FROM_MM) * at) / (HOLE_FRAMES - 1);
  const side = Math.sqrt(ROUND_M * 100 * (mm / 10));
  const air = airflow(mm, DOOR_MM) * ROUND_M;
  const minutes = (60 * SMALL_BEDROOM_M3) / air;
  return (
    <div className="hole" ref={box}>
      <div className="hole-door">
        <img src={picture.hole(at)} alt={`A blue front door with a square hole cut through it, ${Math.round(side)} centimetres across. Snow and pine trees outside.`} loading="lazy" />
        <canvas ref={canvas} aria-hidden="true" />
        <canvas ref={snow} className="hole-snow" aria-hidden="true" />
      </div>
      <div className="hole-words">
        <h2>
          A gap as thin as a coin is a <em>hole this big.</em>
        </h2>
        <label className="hole-slider">
          <span>
            Gap all the way round the door <output>{mm.toFixed(1)} mm</output>
          </span>
          <input
            type="range"
            min={0}
            max={HOLE_FRAMES - 1}
            value={at}
            aria-valuetext={`${mm.toFixed(1)} millimetres`}
            onChange={(e) => {
              const next = Number(e.target.value);
              strip.current?.show(next);
              setAt(next);
            }}
          />
        </label>
        <p className="hole-says">
          <b>
            {Math.round(side)} by {Math.round(side)} cm
          </b>
          {air < 4
            ? 'Hardly any air yet. The walls of a gap this thin hold it back.'
            : `In a light wind that changes all the air in a small bedroom ${minutes > 100 ? `every ${Math.round(minutes / 60)} hours` : `every ${Math.round(minutes / 5) * 5} minutes`}.`}
        </p>
      </div>
    </div>
  );
}

const fresh = (far: number): Flake => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, far, drift: Math.random() * 1.6 - 0.5, fall: 0.5 + Math.random() * 0.9 });
