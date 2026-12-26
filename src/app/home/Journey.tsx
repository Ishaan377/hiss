import { useEffect, useRef, useState } from 'react';
import track from '../../data/journey.json';
import { picture } from '../art/scene.ts';
import { paths } from '../router.ts';
import { FrameStrip } from './stage/frames.ts';
import { isSmall, prefersStill } from './still.ts';

/** `at` is the moment of the camera's trip, 0 to 1, that belongs to each step. */
const STEPS = [
  {
    at: 0.03,
    title: 'Shut one phone inside',
    text: 'The fridge, or behind a closed door or window. It plays a soft hiss made of 96 notes that only Hiss knows to listen for.',
  },
  {
    at: 0.525,
    title: 'Run the other along the seam',
    text: 'Press at one corner, slide, let go at the next. Sound slips through a gap the way air does, so the hiss swells wherever there is one.',
  },
  {
    at: 0.7,
    title: 'Get a map of the gaps',
    text: 'The worst one comes first, measured from the corner, with what to do about it. If you rent, there’s a note ready for your landlord.',
  },
  {
    at: 0.965,
    title: 'Seal it and go round again',
    text: 'Foam strip costs a few dollars and sticks on in minutes. The second map tells you whether it did anything.',
  },
];
/** Names that hang in the picture while the whole fridge is in view. */
const LABELS = [
  { on: 'corner', rank: '1', says: 'Big gap' },
  { on: 'left', rank: '2', says: 'Small gap' },
] as const;
const LABELS_FROM = 0.675;
const LABELS_TO = 0.735;
/** How quickly the camera catches up with the page. Higher is tighter. */
const FOLLOWS = 11;

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** One long camera move through the kitchen. The page's scroll is the hand on the camera. */
export function Journey() {
  const box = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const steps = useRef<(HTMLLIElement | null)[]>([]);
  const labels = useRef<(HTMLSpanElement | null)[]>([]);
  const [at, setAt] = useState(-1);

  useEffect(() => {
    const tall = isSmall();
    const marks = tall ? track.tall : track.wide;
    const count = marks.length;
    const strip = new FrameStrip(canvas.current!, (i) => picture.journey(i, tall), count, tall ? 26 : 44);
    let shown = 0;
    let wanted = 0;
    let raf = 0;
    let last = 0;
    let near = false;

    /** Which moment of the trip the words in the middle of the screen belong to. */
    const measure = () => {
      // Leaving the page scrolls it to the top, and that can arrive after this section has gone.
      if (steps.current.some((li) => !li)) return;
      const middle = window.innerHeight / 2;
      const centres = steps.current.map((li) => {
        // On a phone the words stay put at the bottom, so it is their part of the page that counts.
        const part = (tall ? li! : (li!.lastElementChild as HTMLElement)).getBoundingClientRect();
        return part.top + part.height / 2 - middle;
      });
      const next = centres.findIndex((c) => c > 0);
      if (next === 0) wanted = STEPS[0].at * clamp(1 - centres[0] / window.innerHeight);
      else if (next < 0) wanted = STEPS[3].at + (1 - STEPS[3].at) * clamp(-centres[3] / (window.innerHeight * 0.4));
      else {
        const share = centres[next - 1] / (centres[next - 1] - centres[next]);
        // The camera rests a little at each step, and does its travelling in between.
        const eased = share + 0.09 * Math.sin(2 * Math.PI * share) * -1;
        wanted = STEPS[next - 1].at + (STEPS[next].at - STEPS[next - 1].at) * clamp(eased);
      }
      const now = next < 0 ? 3 : next === 0 ? 0 : centres[next] < -centres[next - 1] ? next : next - 1;
      // On a phone the words wait until the picture is in place behind them.
      setAt(tall && next === 0 && centres[0] > window.innerHeight * 0.3 ? -1 : now);
    };
    const draw = () => {
      if (!canvas.current) return;
      strip.show(shown * (count - 1));
      const here = marks[Math.round(shown * (count - 1))];
      const { clientWidth: w, clientHeight: h } = canvas.current;
      const [fw, fh] = tall ? [600, 1299] : [900, 972];
      const scale = Math.max(w / fw, h / fh);
      LABELS.forEach(({ on }, i) => {
        const label = labels.current[i];
        if (!label) return;
        const [x, y] = here[on];
        label.style.translate = `${(x * fw * scale - (fw * scale - w) / 2).toFixed(1)}px ${(y * fh * scale - (fh * scale - h) / 2).toFixed(1)}px`;
        label.dataset.on = String(shown > LABELS_FROM + i * 0.012 && shown < LABELS_TO);
      });
    };
    const tick = (now: number) => {
      // The first frame can carry a time from just before the scroll.
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      shown += (wanted - shown) * (prefersStill() ? 1 : 1 - Math.exp(-dt * FOLLOWS));
      if (Math.abs(wanted - shown) < 0.0004) shown = wanted;
      draw();
      raf = shown === wanted ? 0 : requestAnimationFrame(tick);
    };
    const wake = () => {
      if (!near) return;
      measure();
      if (raf || shown === wanted) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    // The pictures are only fetched once someone is on their way here.
    const watcher = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        if (!near) return;
        strip.load();
        measure();
        shown = wanted;
        draw();
      },
      { rootMargin: '90% 0px' },
    );
    watcher.observe(box.current!);
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('resize', wake);
    return () => {
      watcher.disconnect();
      window.removeEventListener('scroll', wake);
      window.removeEventListener('resize', wake);
      cancelAnimationFrame(raf);
      strip.close();
    };
  }, []);

  return (
    <section className="journey" id="how" ref={box}>
      <div className="journey-words">
        <h2>One phone hisses. The other listens.</h2>
        <ol>
          {STEPS.map((step, i) => (
            <li key={step.title} ref={(el) => void (steps.current[i] = el)} data-on={i === at}>
              <div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
                {i === 2 && (
                  <a className="quiet" href={paths.result('example')}>
                    See a finished map
                  </a>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="journey-film" aria-hidden="true">
        <picture>
          <source media="(max-width: 860px)" srcSet={picture.journey(4, true)} />
          <img src={picture.journey(5, false)} alt="" loading="lazy" />
        </picture>
        <canvas ref={canvas} />
        <div className="journey-labels">
          {LABELS.map((label, i) => (
            <span key={label.on} data-side={label.on} ref={(el) => void (labels.current[i] = el)}>
              <b>{label.rank}</b>
              {label.says}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
