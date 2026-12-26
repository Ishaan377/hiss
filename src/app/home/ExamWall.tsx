import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import accuracy from '../../data/simulated-accuracy.json';
import { LEAK_DB, STEP_CM, type Leak, type Profile } from '../../scan/profile.ts';
import { raysFor } from '../../scan/read.ts';
import { EDGES, edgeLength, USUAL_SIZE, type Edge, type Kind, type Shape } from '../../scan/types.ts';
import { whereIs } from '../../scan/words.ts';
import { spotOn, type Frame } from '../art/geometry.ts';
import { LeakMap } from '../art/LeakMap.tsx';
import { Hint } from './Hint.tsx';
import { tile, type Paper } from './paint.ts';
import { isSmall, prefersStill } from './still.ts';

const KINDS: Kind[] = ['door', 'window', 'fridge'];
const MARKING_MS = 2600;
const STARTS_ON = 611;
type Show = 'all' | 'wrong' | 'sealed';

const isWrong = ([, , , gaps, said]: Paper) => gaps.some((g) => !g[4]) || said.some((s) => s[5]);
const isSealed = ([, , , gaps]: Paper) => !gaps.length;
const allGaps = accuracy.gaps.reduce((sum, g) => sum + g.gaps, 0);
const allFound = accuracy.gaps.reduce((sum, g) => sum + g.found, 0);
const ones = (v: number) => (v / 10).toFixed(1);

/** Every scan of the exam. Red was found, white was missed or made up. Any of them can be opened. */
export function ExamWall() {
  const [papers, setPapers] = useState<Paper[] | null>(null);
  const [picked, setPicked] = useState(STARTS_ON);
  const [show, setShow] = useState<Show>('all');
  const [touched, setTouched] = useState(false);
  const [counted, setCounted] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const view = useRef({ picked, show, papers });
  view.current = { picked, show, papers };
  const wall = useRef({ across: 40, cell: 20, marked: 0, redraw: () => {} });

  useEffect(() => {
    let raf = 0;
    let began = 0;
    const draw = () => {
      const el = canvas.current;
      const { papers: all, picked: on, show: only } = view.current;
      const brush = el?.getContext('2d');
      if (!el || !brush || !all) return;
      const sharp = Math.min(2, window.devicePixelRatio || 1);
      const width = el.clientWidth;
      const across = width < 520 ? 30 : 40;
      const cell = width / across;
      const down = Math.ceil(all.length / across);
      Object.assign(wall.current, { across, cell });
      if (el.width !== Math.round(width * sharp)) {
        el.width = Math.round(width * sharp);
        el.height = Math.round(down * cell * sharp);
      }
      brush.setTransform(sharp, 0, 0, sharp, 0, 0);
      brush.clearRect(0, 0, width, down * cell);
      const front = wall.current.marked * (across + 9);
      all.forEach((paper, i) => {
        const [x, y] = [i % across, Math.floor(i / across)];
        const fits = only === 'all' || (only === 'wrong' ? isWrong(paper) : isSealed(paper));
        brush.globalAlpha = fits ? 1 : 0.13;
        tile(brush, paper, x * cell, y * cell, cell, Math.min(1, Math.max(0, (front - x - (y % 3)) / 6)));
      });
      if (wall.current.marked >= 1) {
        // The one in your hand, held up closer.
        const size = cell * (across === 30 ? 3.4 : 2.9);
        const [cx, cy] = [((on % across) + 0.5) * cell, (Math.floor(on / across) + 0.5) * cell];
        const [x, y] = [Math.min(width - size - 1, Math.max(1, cx - size / 2)), Math.min(down * cell - size - 1, Math.max(1, cy - size / 2))];
        brush.globalAlpha = 1;
        brush.fillStyle = '#041a49';
        brush.strokeStyle = '#f1f4f8';
        brush.lineWidth = 1.5;
        brush.beginPath();
        brush.roundRect(x, y, size, size, 4);
        brush.fill();
        brush.stroke();
        tile(brush, all[on], x + size * 0.1, y + size * 0.1, size * 0.8, 1);
      }
    };
    wall.current.redraw = draw;
    const mark = (now: number) => {
      began ||= now;
      const t = Math.min(1, (now - began) / MARKING_MS);
      wall.current.marked = t;
      setCounted(t);
      draw();
      if (t < 1) raf = requestAnimationFrame(mark);
    };
    const coming = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        coming.disconnect();
        void import('../../data/exam-wall.json').then((m) => setPapers(m.default as unknown as Paper[]));
      },
      { rootMargin: '120% 0px' },
    );
    const here = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || !view.current.papers) return;
        here.disconnect();
        if (prefersStill()) {
          wall.current.marked = 1;
          setCounted(1);
          draw();
        } else raf = requestAnimationFrame(mark);
      },
      { threshold: isSmall() ? 0.12 : 0.3 },
    );
    coming.observe(box.current!);
    here.observe(box.current!);
    const again = window.setInterval(() => {
      // The data can arrive after the wall is already on screen.
      if (!view.current.papers || wall.current.marked) return;
      draw();
      here.unobserve(box.current!);
      here.observe(box.current!);
    }, 300);
    window.addEventListener('resize', draw);
    return () => {
      coming.disconnect();
      here.disconnect();
      window.clearInterval(again);
      window.removeEventListener('resize', draw);
      cancelAnimationFrame(raf);
    };
  }, []);
  useEffect(() => wall.current.redraw(), [picked, show, papers]);

  const pick = (event: PointerEvent<HTMLCanvasElement>) => {
    const at = event.currentTarget.getBoundingClientRect();
    const { across, cell } = wall.current;
    const i = Math.floor((event.clientY - at.top) / cell) * across + Math.min(across - 1, Math.max(0, Math.floor((event.clientX - at.left) / cell)));
    if (!papers || i < 0 || i >= papers.length || i === picked) return;
    setPicked(i);
  };
  const counts = useMemo(() => ({ wrong: papers?.filter(isWrong).length ?? 0, sealed: papers?.filter(isSealed).length ?? 0 }), [papers]);
  const choose = (next: Show) => {
    setTouched(true);
    setShow(next);
    if (!papers || next === 'all') return;
    const first = papers.findIndex((p, i) => i >= picked && (next === 'wrong' ? isWrong(p) : isSealed(p)));
    if (first >= 0) setPicked(first);
  };

  return (
    <div className="exam" ref={box}>
      <div className="exam-words">
        <h3>Then came the exam.</h3>
        <p className="exam-score">
          <b>{Math.round(allFound * counted).toLocaleString('en')}</b> of {allGaps.toLocaleString('en')} gaps found, on {accuracy.doors.toLocaleString('en')} simulated doors, windows and fridges it had never met. Every one of them is here,
          mistakes too.
        </p>
      </div>
      <div className="exam-wall">
        <div className="switch" role="group" aria-label="Which scans to show" data-at={show}>
          <button type="button" aria-pressed={show === 'all'} onClick={() => choose('all')}>
            All of them
          </button>
          <button type="button" aria-pressed={show === 'wrong'} onClick={() => choose('wrong')}>
            Mistakes
          </button>
          <button type="button" aria-pressed={show === 'sealed'} onClick={() => choose('sealed')}>
            No gaps
          </button>
        </div>
        <div className="exam-canvas">
          <canvas
            ref={canvas}
            role="img"
            aria-label={`A wall of ${accuracy.doors} tiny doors, windows and fridges. Red marks are gaps that were found, white ones were missed.`}
            onPointerDown={(event) => {
              setTouched(true);
              event.currentTarget.setPointerCapture(event.pointerId);
              pick(event);
            }}
            onPointerMove={(event) => {
              if (event.pointerType === 'mouse' || event.buttons) pick(event);
              if (event.pointerType === 'mouse') setTouched(true);
            }}
          />
          <Hint gone={touched || counted < 1} className="exam-hint">
            Open any door
          </Hint>
        </div>
        <p className="exam-key">
          <span data-kind="found">Found</span>
          <span data-kind="missed">Missed, or made up</span>
          <span className="exam-count">{show === 'wrong' ? `${counts.wrong} scans with a mistake` : show === 'sealed' ? `${counts.sealed} with nothing to find` : ''}</span>
        </p>
      </div>
      {papers && <Opened key={picked} number={picked} paper={papers[picked]} pick={(i) => setPicked((i + papers.length) % papers.length)} />}
    </div>
  );
}

/** One scan, opened: what Hiss drew, and what was really there. */
function Opened({ number, paper, pick }: { number: number; paper: Paper; pick: (i: number) => void }) {
  const [k, w, h, gaps, said] = paper;
  const kind = KINDS[k];
  const real: Shape = { kind, name: '', widthCm: w, heightCm: h };
  const usual = USUAL_SIZE[kind];
  const scale = (edge: Edge) => edgeLength(usual, edge) / edgeLength(real, edge);
  const profile = useMemo(() => {
    const drawn = Object.fromEntries(EDGES.map((e) => [e, Array<number>(Math.round(edgeLength(usual, e) / STEP_CM)).fill(0)])) as Profile;
    for (const [e, from, to, low, high] of said) {
      const edge = EDGES[e];
      const steps = drawn[edge];
      for (let i = Math.floor((from * scale(edge)) / STEP_CM); i < Math.min(steps.length, Math.ceil((to * scale(edge)) / STEP_CM)); i++) steps[i] = Math.max(LEAK_DB + 0.1, raysFor(Math.sqrt(low * high) / 10));
    }
    return drawn;
  }, [number]);
  const where = (e: number, fromCm: number, toCm: number) => whereIs({ edge: EDGES[e], fromCm, toCm } as Leak, real);
  const lines = [
    ...gaps.map((g) => {
      const match = g[4] ? said.find((s) => s[0] === g[0] && s[1] < g[2] + 6 && s[2] > g[1] - 6) : undefined;
      return { key: `g${g}`, ok: Boolean(g[4]), title: where(g[0], g[1], g[2]), text: match ? `Really ${ones(g[3])} mm. Hiss said ${ones(match[3])} to ${ones(match[4])}.` : `Missed. It was ${ones(g[3])} mm wide.` };
    }),
    ...said.filter((s) => s[5]).map((s) => ({ key: `s${s}`, ok: false, title: where(s[0], s[1], s[2]), text: 'Made up. There was nothing there.' })),
  ];
  return (
    <div className="paper">
      <LeakMap shape={usual} profile={profile} label={`Scan ${number + 1}: a ${kind} with ${gaps.length || 'no'} gaps.`}>
        {(frame) =>
          gaps.map((g) => <Truth key={String(g)} frame={frame} edge={EDGES[g[0]]} from={(g[1] * scale(EDGES[g[0]])) / edgeLength(usual, EDGES[g[0]])} to={(g[2] * scale(EDGES[g[0]])) / edgeLength(usual, EDGES[g[0]])} found={Boolean(g[4])} />)
        }
      </LeakMap>
      <div className="paper-words">
        <p className="paper-title">
          <button type="button" className="paper-step" aria-label="The scan before" onClick={() => pick(number - 1)}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M12.5 4l-6 6 6 6" />
            </svg>
          </button>
          <b>
            {kind.charAt(0).toUpperCase() + kind.slice(1)} {number + 1}
          </b>
          <button type="button" className="paper-step" aria-label="The next scan" onClick={() => pick(number + 1)}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M7.5 4l6 6-6 6" />
            </svg>
          </button>
        </p>
        {lines.length ? (
          <ul>
            {lines.slice(0, 4).map((l) => (
              <li key={l.key} data-ok={l.ok}>
                <b>{l.title}</b>
                {l.text}
              </li>
            ))}
          </ul>
        ) : (
          <p>No gaps, and Hiss didn’t invent any.</p>
        )}
      </div>
    </div>
  );
}

/** A thin white line just inside the edge: where the gap really was. */
function Truth({ frame, edge, from, to, found }: { frame: Frame; edge: Edge; from: number; to: number; found: boolean }) {
  const points = Array.from({ length: 13 }, (_, i) => {
    const s = spotOn(frame, edge, Math.min(1, Math.max(0, from + ((to - from) * i) / 12)));
    return `${(s.x - s.outX * 7).toFixed(1)} ${(s.y - s.outY * 7).toFixed(1)}`;
  });
  return <path className="truth" data-found={found} d={`M${points.join('L')}`} />;
}
