import '@fontsource-variable/archivo/wght.css';
import '@fontsource-variable/besley/wght.css';
import '@fontsource/yellowtail/latin-400.css';
import '../src/styles/base.css';
import '../src/styles/art.css';
import './film.css';
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import marks from '../out/film/app/marks.json';
import organ from '../out/film/organ.json';
import words from '../out/film/words.json';
import wallData from '../src/data/exam-wall.json';
import tuning from '../src/data/organ.json';
import accuracy from '../src/data/simulated-accuracy.json';
import slits from '../research/measured_slits.json';
import { frameFor, MARGIN, spotOn } from '../src/app/art/geometry.ts';
import { PHONE, PhoneBody } from '../src/app/art/Phone.tsx';
import { ORGAN, PICTURE_SHAPE, PLACE, SWING_CROP } from '../src/app/art/scene.ts';
import { paintTank, tile, type Paper } from '../src/app/home/paint.ts';
import { TelevisionTest, type Column } from '../src/app/home/television.ts';
import { EDGES, USUAL_SIZE } from '../src/scan/types.ts';
import { thirdOctave } from '../src/sim/slit.ts';
import { Tank } from '../src/sim/tank.ts';

const FPS = 30;
const BEAT = 0.5;
const file = (path: string) => `/out/${path}`;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const between = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const ease = (v: number) => { const x = clamp(v); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; };
const out = (v: number) => 1 - (1 - clamp(v)) ** 4;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Jumps up a little past the end and settles, like something with weight. */
const land = (v: number) => { const x = clamp(v); return 1 - Math.exp(-6.5 * x) * Math.cos(9.5 * x) * (1 - x); };
const pulse = (t: number, k = 5) => Math.exp(-k * ((t / BEAT) % 1));
/** When each scene starts. All of them on a bar of the music. */
const AT = { app: 28, telly: 36, organ: 46, tank: 58, labs: 62.5, learn: 66, exam: 74, foam: 84, alive: 92, end: 98, stop: 108 };
type Line = keyof typeof words;

/* Words */

/** What is being said, one word at a time. */
function Caption({ id, t, x = 110, y = 74, wide = 1050, big = 44, until = Infinity, plate = false }: { id: Line; t: number; x?: number; y?: number; wide?: number; big?: number; until?: number; plate?: boolean }) {
  const { start, end, words: said } = words[id] as { start: number; end: number; words: [string, number][] };
  if (t < start - 0.1 || t > end + 0.75) return null;
  const leave = Math.min(1 - between(t, end + 0.45, end + 0.75), Number.isFinite(until) ? 1 - between(t, until - 0.2, until) : 1);
  return (
    <p className={plate ? 'caption plate' : 'caption'} style={{ left: x, bottom: y, maxWidth: wide, fontSize: big, opacity: leave }}>
      {said.map(([word, at], i) => {
        const k = out(between(t, at - 0.06, at + 0.2));
        return <span key={i} style={{ opacity: k, translate: `0 ${(1 - k) * 16}px` }}>{word}{' '}</span>;
      })}
    </p>
  );
}
const when = (id: Line, word: string) => ((words[id].words as [string, number][]).find(([w]) => w.toLowerCase().startsWith(word)) ?? [word, words[id].start])[1] as number;
const Shade = ({ strong = 0.8 }: { strong?: number }) => <div className="shade" style={{ opacity: strong }} />;

/** A canvas that is drawn again for every picture. */
function Sheet({ w, h, draw, style, className }: { w: number; h: number; draw: (brush: CanvasRenderingContext2D) => void; style?: CSSProperties; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const brush = ref.current!.getContext('2d')!;
    brush.setTransform(1, 0, 0, 1, 0, 0);
    brush.clearRect(0, 0, w, h);
    draw(brush);
  });
  return <canvas ref={ref} width={w} height={h} style={style} className={className} />;
}

/* 0:00 The fridge, the gap, the name */

function World({ t }: { t: number }) {
  const n = Math.min(840, Math.floor(t * FPS + 0.001) + 1);
  const name = t - 20;
  const go = ease(between(t, 23.7, 26.4));
  return (
    <div className="scene">
      <img className="fill" src={file(`film/world/jpg/a${String(n).padStart(4, '0')}.jpg`)} />
      {name >= 0 && t < 27 && (
        <p className="wordmark" style={{ left: 120 - go * 1900, top: 250, opacity: between(name, 0, 0.05), scale: String(mix(1.5, 1, out(name / 0.42)) * (1 + 0.012 * pulse(t))), rotate: `${mix(-7, 0, out(name / 0.5))}deg` }}>
          Hiss
        </p>
      )}
      <Shade strong={t > 6 && t < 20 ? 0.55 : 0.75} />
      {(['fridge', 'shut', 'quiet', 'round', 'there', 'name'] as const).map((id) => <Caption key={id} id={id} t={t} wide={id === 'name' ? 1150 : 1000} />)}
      <div className="flash" style={{ opacity: name >= 0 ? 0.55 * Math.exp(-name * 9) : 0 }} />
    </div>
  );
}

/* 0:28 The app */

function Handset({ children, x, y, turn, tall = 960 }: { children: ReactNode; x: number; y: number; turn: string; tall?: number }) {
  return (
    <div className="handset" style={{ left: x, top: y, height: tall, width: tall * 0.48, transform: turn }}>
      <div>{children}</div>
    </div>
  );
}
/** The first line of the result, big enough to read across a room. Its words come from the app's own screen. */
function FirstLeak({ t }: { t: number }) {
  const [worst, wide, fix] = [when('map', 'worst'), when('map', 'wide'), when('map', 'what')];
  if (t < worst - 0.05) return null;
  const line = (at: number) => { const k = out(between(t, at - 0.05, at + 0.3)); return { opacity: k, translate: `0 ${(1 - k) * 26}px` }; };
  return (
    <div className="first-leak" style={{ opacity: between(t, worst - 0.05, worst + 0.08), scale: String(mix(0.72, 1, land(between(t, worst - 0.05, worst + 0.65)))) }}>
      <b>1</b>
      <h2>Right side, 0 to 50 cm up</h2>
      <p className="how-wide" style={line(wide)}><i />Big gap, roughly 2 to 5 mm wide</p>
      <p style={line(fix)}>Stick a foam strip where the window meets its frame.</p>
    </div>
  );
}
function App({ t }: { t: number }) {
  const s = t - AT.app;
  const beat = Math.floor((t % BEAT) * FPS + 0.001) + 1;
  const come = land(s / 1.1);
  const mapAt = when('map', 'get') - AT.app;
  const slide = marks.filter((m) => m.edge === 'right');
  const step = slide[Math.min(slide.length - 1, Math.floor(between(s, 0.2, mapAt) * slide.length))];
  const scroll = ease(between(t, when('map', 'worst') - 0.2, when('map', 'worst') + 0.7)) * 236;
  const w = 960 * 0.48 - 28;
  return (
    <div className="scene">
      <img className="fill" src={file(`film/world/jpg/c${String(beat).padStart(4, '0')}.jpg`)} style={{ scale: String(1.04 + s * 0.006), transformOrigin: '52% 50%' }} />
      <Handset x={1330} y={mix(1180, 66, come)} turn={`perspective(2400px) rotateY(${mix(-46, -13, out(s / 1.6))}deg) rotateX(${mix(18, 3, out(s / 1.4))}deg) rotateZ(${mix(9, 1.5, out(s / 1.5))}deg)`}>
        {s < mapAt ? <img src={file(`film/app/${step.name}.jpg`)} style={{ width: w }} /> : <img src={file('film/app/result.jpg')} style={{ width: w, top: -scroll }} />}
      </Handset>
      <FirstLeak t={t} />
      <Shade />
      <Caption id="map" t={t} />
    </div>
  );
}

/* 0:36 The television */

const LOUD_FROM = 38.2;
const LOUD_TO = 39.65;
const loudAt = (t: number) => 8 * ease(between(t, LOUD_FROM, LOUD_TO)) * (t > 45.5 ? 0 : 1);
interface Heard { columns: Column[]; off: number }
let television: Heard[] | null = null;
const STEP_S = 0.08;
function listenedTo(t: number): Heard {
  if (!television) {
    const test = new TelevisionTest();
    let quiet = 0;
    for (let i = 0; i < 20; i++) quiet += test.next(0, true).level / 20;
    let smooth = quiet;
    let shown: number[] = [];
    television = Array.from({ length: Math.ceil((AT.organ - AT.telly) / STEP_S) + 2 }, (_, i) => {
      const r = test.next(loudAt(AT.telly + i * STEP_S), true);
      if (r.heard) smooth += (r.level - smooth) * 0.16;
      shown = test.columns.map((c, k) => (shown[k] ?? c.height) + (c.height - (shown[k] ?? c.height)) * 0.3);
      return { columns: test.columns.map((c, k) => ({ ours: c.ours, height: shown[k] })), off: smooth - quiet };
    });
  }
  const at = Math.max(0, (t - AT.telly) / STEP_S);
  const [a, b] = [television[Math.floor(at)], television[Math.min(television.length - 1, Math.floor(at) + 1)]];
  const k = at % 1;
  return { off: mix(a.off, b.off, k), columns: a.columns.map((c, i) => ({ ours: c.ours, height: mix(c.height, b.columns[i].height, k) })) };
}
const NEEDLE = (at: number) => -44 + 88 * at;
function Dial({ x, y, name, at, ours, come }: { x: number; y: number; name: string; at: number; ours?: boolean; come: number }) {
  return (
    <div className="dial" style={{ left: x, top: y, opacity: come, translate: `0 ${(1 - come) * 60}px` }}>
      <svg viewBox="0 0 200 118">
        <defs><clipPath id={`d${name.length}`}><rect x="1.5" y="1.5" width="197" height="115" rx="8" /></clipPath></defs>
        <rect x="1.5" y="1.5" width="197" height="115" rx="8" fill="#e9eef5" stroke="#fff" strokeWidth="3" />
        <g clipPath={`url(#d${name.length})`}>
          <path d={`M${[0.74, 1].map((v) => `${100 + 90 * Math.sin((NEEDLE(v) * Math.PI) / 180)} ${122 - 90 * Math.cos((NEEDLE(v) * Math.PI) / 180)}`).join('A90 90 0 0 1 ')}`} fill="none" stroke="#041a49" strokeWidth="5" />
          {Array.from({ length: 21 }, (_, i) => { const a = (NEEDLE(i / 20) * Math.PI) / 180; const r = 90 - (i % 5 ? 7 : 13); return <path key={i} d={`M${100 + 90 * Math.sin(a)} ${122 - 90 * Math.cos(a)}L${100 + r * Math.sin(a)} ${122 - r * Math.cos(a)}`} stroke="#041a49" strokeWidth="1.6" />; })}
          <path d="M100 122V26" stroke={ours ? '#e8401f' : '#041a49'} strokeWidth="2.8" strokeLinecap="round" transform={`rotate(${NEEDLE(at)} 100 122)`} />
          <circle cx="100" cy="124" r="15" fill="#041a49" />
        </g>
      </svg>
      <p>{name}</p>
    </div>
  );
}
function Telly({ t }: { t: number }) {
  const s = t - AT.telly;
  const heard = listenedTo(t);
  const loud = loudAt(t);
  const shake = Math.max(0, loud - 2) / 6;
  const jitter = (k: number) => Math.sin(t * 171 + k) * Math.sin(t * 97 + k * 3);
  const wide = 2592 * (1 + s * 0.008);
  const high = (wide * 1700) / 2600;
  const [x, y] = [690 - wide * 0.5 + jitter(1) * 5 * shake, 600 - high * 0.565 + jitter(2) * 3 * shake];
  const knob = Math.round((loud / 8) * 27);
  const room = 0.265 + (10 * Math.log10(1 + loud)) / 24 + jitter(5) * 0.022 * shake;
  const place = (p: { x: number; y: number; w: number; h: number }): CSSProperties => ({ position: 'absolute', left: x + p.x * wide, top: y + p.y * high, width: p.w * wide, height: p.h * high });
  return (
    <div className="scene" style={{ background: 'var(--blue)' }}>
      <img src={file('sets/television.png')} style={{ position: 'absolute', left: x, top: y, width: wide, height: high }} />
      <div className="tube" style={place({ x: 0.35892, y: 0.43108, w: 0.21057, h: 0.26665 })}>
        <Sheet w={960} h={760} style={{ position: 'absolute', inset: '7% 6% 6%', width: '88%', height: '87%' }} draw={(brush) => {
          const each = 960 / heard.columns.length;
          for (const mine of [false, true]) { brush.fillStyle = mine ? '#ff5232' : '#8fb0ea'; heard.columns.forEach((c, i) => c.ours === mine && brush.fillRect(i * each + 1.2, 760 * (1 - c.height), each - 2.4, 760 * c.height)); }
        }} />
      </div>
      <img src={file(`sets/knob/${String(knob).padStart(3, '0')}.png`)} style={place({ x: 0.58497, y: 0.42079, w: 0.06591, h: 0.10044 })} />
      <Dial x={1235} y={330} name="Everything in the room" at={room} come={out(between(s, 0.5, 1))} />
      <Dial x={1555} y={330} name="What Hiss hears" at={0.64 + heard.off / 24} ours come={out(between(s, 1, 1.5))} />
      <p className="reading" style={{ left: 1235, top: 590, opacity: between(t, LOUD_TO, LOUD_TO + 0.3) }}>Off by {Math.abs(heard.off).toFixed(1)} dB.</p>
      <Shade />
      <Caption id="telly" t={t} /><Caption id="cancels" t={t} wide={1000} />
    </div>
  );
}

/* 0:46 The gap organ */

const ALONE_UNTIL = 54;
function Organ({ t }: { t: number }) {
  const s = t - AT.organ;
  const back = ease(between(s, 1.2, 5.6));
  const wide = mix(3500, 2330, back);
  const high = (wide * 1240) / 2800;
  const x = mix(-330, (1920 - wide) / 2 + 2, back);
  const y = mix(-250, -4, back);
  const at = Math.round((t - organ.from) * organ.fps);
  const deep = when('note', 'deep');
  const shallow = when('note', 'shallow');
  /** While "deep" and "shallow" are being said, only those two gaps sound. */
  const told = (i: number) => {
    if (t < deep - 0.12 || t > ALONE_UNTIL) return null;
    const from = i === 0 ? deep : i === 7 ? shallow : Infinity;
    const long = i === 0 ? 1.05 : 1.15;
    return t < from ? 0 : Math.min(1, (t - from) / 0.06) * (t < from + long ? 1 : Math.exp(-(t - from - long) * 9));
  };
  const show = (i: number) => (i === 0 ? out(between(t, deep, deep + 0.3)) : i === 7 ? out(between(t, shallow, shallow + 0.3)) : out(between(t, 52 + i * 0.06, 52.4 + i * 0.06)));
  return (
    <div className="scene" style={{ background: 'var(--blue)' }}>
      <div style={{ position: 'absolute', left: x, top: y, width: wide, height: high }}>
        <img src={file('sets/organ.png')} style={{ position: 'absolute', width: '100%', height: '100%' }} />
        {ORGAN.notes.map(([nx, ny, nw, nh], i) => {
          const loud = told(i) ?? clamp((organ.notes[i][at] ?? 0) * 1.25);
          return (
            <div key={i} style={{ position: 'absolute', left: `${nx * 100}%`, width: `${nw * 100}%`, top: 0, height: '100%' }}>
              <div className="lit" style={{ opacity: loud, backgroundImage: `url(${file('sets/organ-lit.png')})`, backgroundSize: `${100 / nw}% 100%`, backgroundPosition: `${(nx / (1 - nw)) * 100}% 0` }} />
              <svg viewBox="-50 -80 100 80" style={{ position: 'absolute', left: '-20%', width: '140%', top: `${ny * 100}%`, translate: '0 -100%', overflow: 'visible' }}>
                {[-30, -20, -11, -3.5, 3.5, 11, 20, 30].map((lean, k) => <path key={k} d="M0 -6V-62" stroke="#ff5232" strokeWidth="2" strokeLinecap="round" transform={`rotate(${lean})`} style={{ scale: `1 ${loud * (0.62 + 0.38 * Math.abs(Math.sin(k * 7.3 + i + Math.floor(t * 15))))}`, transformOrigin: '0 0', opacity: loud > 0.05 ? 1 : 0 }} />)}
              </svg>
              <span className="deep" style={{ top: `${(ny + nh * 0.8) * 100}%`, opacity: show(i) }}>{Math.round(tuning.deepMm[i])}{i === 0 || i === 7 ? ' mm' : ''}</span>
            </div>
          );
        })}
      </div>
      <Shade strong={0.9} />
      <Caption id="note" t={t} wide={1500} />
    </div>
  );
}

/* 0:58 The physics */

const TANK = { wide: 640, high: 360, cellMm: 1 };
let tank: { sim: Tank; steps: number } | null = null;
const tankSet = (s: number) => ({ gap: s < 2.2 ? 0 : 3, hz: mix(2900, 3750, ease(between(s, 2.6, 4))) });
function Waves({ t }: { t: number }) {
  const s = t - AT.tank + 1.2;
  const set = tankSet(s);
  return (
    <div className="scene" style={{ background: '#0d3886' }}>
      <div style={{ position: 'absolute', inset: 0, scale: String(1 + ease((s - 1) / 8) * 0.22), transformOrigin: '50% 50%' }}>
        <Sheet w={640} h={360} className="fill" draw={(brush) => {
          const steps = Math.floor(s * 210);
          if (!tank || steps < tank.steps) tank = { sim: new Tank(TANK, 0.43), steps: 0 };
          while (tank.steps < steps) {
            const now = tankSet(tank.steps / 210);
            if (tank.steps % 7 === 0) { tank.sim.set(40, now.gap); tank.sim.tune(now.hz); }
            tank.sim.run(1);
            tank.steps++;
          }
          paintTank(brush, tank.sim, false, 9);
        }} />
        {(['top', 'bottom'] as const).map((side) => <i key={side} className="slab" style={{ left: '43%', width: `${(40 / 640) * 100}%`, [side]: 0, height: `${50 - (set.gap / 360) * 50}%` }} />)}
        <svg className="tank-phone" viewBox={`${-PHONE.width / 2 - 1} ${-PHONE.height - 1} ${PHONE.width + 2} ${PHONE.height + 2}`} style={{ left: '8%', top: '37%', height: '26%' }}><PhoneBody loud={0.8 + 0.2 * pulse(t)} /></svg>
      </div>
      <p className="sings" style={{ scale: String(land(between(s, 4.3, 4.9))), opacity: between(s, 4.3, 4.4) }}>That’s its note.</p>
      <Shade />
      <Caption id="physics" t={t} wide={1250} plate />
    </div>
  );
}

const LABS = ['2x50 Trompette 2009', '2x50 Gomperts and Kihlman 1967', '2x50 Kim and An 2009'];
const HZ = [1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000];
function Labs({ t }: { t: number }) {
  const s = t - AT.labs;
  const px = (hz: number) => 210 + (Math.log(hz / 950) / Math.log(5250 / 950)) * 1500;
  const py = (r: number) => 800 - ((11.6 - r) / 20) * 660;
  const line = Array.from({ length: 80 }, (_, i) => 1000 * 5 ** (i / 79)).map((hz, i) => `${i ? 'L' : 'M'}${px(hz).toFixed(1)} ${py(thirdOctave(hz, 2, 50)).toFixed(1)}`).join('');
  return (
    <div className="scene" style={{ background: 'var(--navy)' }}>
      <svg viewBox="0 0 1920 1080" className="fill">
        <path d="M200 110V810H1760" fill="none" stroke="#b9cef3" strokeOpacity=".5" strokeWidth="3" />
        {LABS.map((lab, k) => HZ.map((hz, i) => {
          const r = (slits as Record<string, Record<string, number>>)[lab][hz];
          if (r === undefined) return null;
          const grow = land(between(s, 0.05 + i * 0.05 + k * 0.08, 0.6 + i * 0.05 + k * 0.08));
          const [x, y] = [px(hz), py(r)];
          return <g key={lab + hz} style={{ transform: `scale(${grow})`, transformOrigin: `${x}px ${y}px` }}>{k === 0 ? <circle cx={x} cy={y} r="17" fill="#f1f4f8" /> : k === 1 ? <rect x={x - 15} y={y - 15} width="30" height="30" fill="#8fb0ea" /> : <path d={`M${x} ${y - 20}l20 35h-40z`} fill="none" stroke="#f1f4f8" strokeWidth="5" />}</g>;
        }))}
        <path d={line} fill="none" stroke="#ff5232" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - ease(between(s, 0.5, 1.7))} />
      </svg>
      <svg viewBox="0 0 1920 1080" className="fill axes" style={{ opacity: between(s, 0.1, 0.4) }}>
        <text x="200" y="856">1 kHz</text>
        <text x="1700" y="856" textAnchor="end">5 kHz</text>
        <text x="950" y="856" textAnchor="middle">Pitch</text>
        <text transform="translate(168 460) rotate(-90)" textAnchor="middle">More sound gets through</text>
        <path d="M250 150h62" stroke="#ff5232" strokeWidth="13" strokeLinecap="round" />
        <text x="340" y="161" className="ours">Our physics</text>
        <circle cx="281" cy="210" r="15" fill="#f1f4f8" />
        <text x="340" y="221">Trompette, 2009</text>
        <rect x="267" y="256" width="28" height="28" fill="#8fb0ea" />
        <text x="340" y="281">Gomperts and Kihlman, 1967</text>
        <path d="M281 311l19 33h-38z" fill="none" stroke="#f1f4f8" strokeWidth="5" />
        <text x="340" y="341">Kim and An, 2009</text>
      </svg>
      <Caption id="physics" t={t} wide={1250} y={50} big={40} plate />
    </div>
  );
}

/* 1:08 Learning, and the exam */

const wall = wallData as unknown as Paper[];
function Learn({ t }: { t: number }) {
  const s = t - AT.learn;
  const count = Math.round(16000 * ease(between(s, 0, when('learn', 'later') - AT.learn)));
  const small = when('learn', 'tiny') - AT.learn;
  const k = ease(between(s, small - 0.2, small + 0.7));
  return (
    <div className="scene" style={{ background: 'var(--navy)' }}>
      <div style={{ position: 'absolute', left: -400, top: -260, width: 2720, height: 1700, transform: `perspective(1300px) rotateX(${mix(46, 30, k)}deg) scale(${mix(1, 0.86, k)})`, opacity: mix(0.95, 0.4, k) }}>
        <Sheet w={2720} h={1700} draw={(brush) => {
          const size = 85;
          const drift = s * 520 + (s * s) * 70;
          for (let y = -1; y < 21; y++) for (let x = 0; x < 32; x++) {
            const row = y - Math.floor(drift / size);
            const i = (((row * 32 + x) % wall.length) + wall.length) % wall.length;
            tile(brush, wall[i], x * size, y * size + (drift % size), size, 1);
          }
        }} />
      </div>
      <div className="veil" />
      <p className="count" style={{ left: 110, top: 150, opacity: 1 }}>{count.toLocaleString('en')}<small>simulated scans to learn from</small></p>
      <p className="count" style={{ left: 1130, top: 150, opacity: k, translate: `0 ${(1 - k) * 70}px` }}>90 KB<small>the whole network. It fits on a phone</small></p>
    </div>
  );
}
const STAR = 164;
/** Two more marks, a second and a half each, on the beat. The good and the bad. */
const MARKS: [string, string][] = [
  [`${accuracy.gaps[0].percent}%`, 'of the thinner ones'],
  [`${accuracy.sealedDoorsWithInventedLeak} in ${accuracy.sealedDoors}`, 'sealed ones got a false alarm'],
];
const MARKS_FROM = 81;
const MARK_S = 1.5;
const BIG_AT = 78;
function Exam({ t }: { t: number }) {
  const s = t - AT.exam;
  const found = when('exam', 'found') - AT.exam;
  const zoom = Math.exp(mix(Math.log(17), 0, ease(between(s, 0.1, found - 0.3))));
  const [cx, cy] = [((STAR % 48) + 0.5) * 40, (Math.floor(STAR / 48) + 0.5) * 43.2];
  const k = (zoom - 1) / 16;
  const [ox, oy] = [mix(0, 1180 - cx * 17, k), mix(0, 520 - cy * 17, k)];
  const beats = Math.floor((s - 1) / 0.25) + 1;
  const total = accuracy.gaps.reduce((a, g) => a + g.found, 0);
  const lit = between(s, 0.4, found - 0.2);
  const big = out(between(t, BIG_AT - 0.06, BIG_AT + 0.3));
  const card = t < MARKS_FROM ? -1 : Math.min(MARKS.length - 1, Math.floor((t - MARKS_FROM) / MARK_S + 0.001));
  const hit = card < 0 ? 1 : out((t - MARKS_FROM - card * MARK_S) / 0.28);
  return (
    <div className="scene" style={{ background: 'var(--navy)' }}>
      <Sheet w={1920} h={1080} className="fill" draw={(brush) => {
        const grow = mix(ox, 0, 1 - k);
        wall.forEach((paper, i) => {
          const [x, y] = [(i % 48) * 40 * zoom + (zoom === 1 ? 0 : grow), Math.floor(i / 48) * 43.2 * zoom + (zoom === 1 ? 0 : mix(oy, 0, 1 - k))];
          const size = 40 * zoom;
          if (x < -size || y < -size || x > 1920 || y > 1080) return;
          const late = ((i * 7919) % 97) / 97;
          tile(brush, paper, x, y + 1.6 * zoom, size, i === STAR ? 1 : clamp((lit * 1.25 - late) * 6 + (beats % 2) * 0));
        });
      }} />
      <div className="veil flat" style={{ opacity: big * (0.86 - 0.1 * pulse(t)) }} />
      {card < 0 ? (
        <p className="count huge" style={{ left: 110, top: 130, opacity: big, scale: String(mix(1.18, 1, big) * (1 + 0.012 * pulse(t))) }}>99%<small>of gaps 1 mm or wider</small></p>
      ) : (
        <p className="count huge short" key={card} style={{ left: 110, top: 170, opacity: clamp(hit * 3), scale: String(mix(1.12, 1, hit)), translate: `${mix(90, 0, hit)}px 0` }}>{MARKS[card][0]}<small>{MARKS[card][1]}</small></p>
      )}
      <p className="tally" style={{ opacity: between(s, 1.2, 1.6) * (1 - big) }}>{Math.round(total * lit).toLocaleString('en')} gaps found</p>
      <Shade strong={0.9 * (1 - big)} />
      <Caption id="exam" t={t} wide={1250} until={BIG_AT} />
      <p className="simulated" style={{ opacity: between(s, 0.5, 0.8) }}>Simulated results</p>
    </div>
  );
}

/* 1:24 The foam, the warning, and the way out */

function Foam({ t }: { t: number }) {
  const n = Math.min(240, Math.floor((t - AT.foam) * FPS + 0.001) + 1);
  return (
    <div className="scene">
      <img className="fill" src={file(`film/world/jpg/b${String(n).padStart(4, '0')}.jpg`)} />
      <Shade />
      <Caption id="foam" t={t} />
    </div>
  );
}
function Alive({ t }: { t: number }) {
  const s = t - AT.alive;
  return (
    <div className="scene" style={{ background: 'var(--blue)' }}>
      <img className="fill" src={file('sets/vent.png')} style={{ scale: String(1.06 - s * 0.006) }} />
      <Sheet w={1920} h={1080} className="fill" draw={(brush) => {
        // Fresh air, coming in where it should.
        brush.strokeStyle = '#e6eefc';
        brush.lineCap = 'round';
        for (let i = 0; i < 18; i++) {
          const y0 = 336 + (i % 6) * 65 - s * 3;
          const go = ((s * 0.21 + i * 0.6180) % 1) * 1.35 - 0.3;
          const path = (f: number) => [1125 - s * 6 - f * 1150, y0 + f * f * 190 + Math.sin(f * 4.2 + i * 1.7) * 26 * f] as const;
          // Thin at both ends, like something drawn with one breath.
          for (let k = 0; k < 40; k++) {
            const [a, b] = [go + (k / 40) * 0.3, go + ((k + 1) / 40) * 0.3];
            if (a < 0 || b > 1) continue;
            const body = Math.sin((Math.PI * (k + 0.5)) / 40);
            brush.globalAlpha = 0.62 * body * (1 - a) ** 0.8 * between(s, 0, 0.6);
            brush.lineWidth = 1 + 4 * body;
            brush.beginPath();
            brush.moveTo(...path(a));
            brush.lineTo(...path(b));
            brush.stroke();
          }
        }
      }} />
      <Shade />
      <Caption id="alive" t={t} wide={1100} />
    </div>
  );
}

const NOTHING: [string, number][] = [['No app.', 98.75], ['No account.', 99.5], ['No uploads.', 100.25]];
const shape = USUAL_SIZE.fridge;
const drawing = frameFor(shape);
function End({ t }: { t: number }) {
  const s = t - AT.end;
  const swing = between(t, 102.55, 104);
  const shut = 0.3 * swing + 0.7 * swing ** 2.4;
  const after = t - 104;
  const knock = after > 0 && after < 0.35 ? Math.sin(after * 60) * 6 * Math.exp(-after * 13) : 0;
  const high = 1080 * 1.62;
  const wide = high * PICTURE_SHAPE;
  const p = PLACE.fridge;
  const [x, y] = [1335 - (p.x + p.w / 2) * wide + knock, 505 - (p.y + p.h / 2) * high];
  const [x0, y0, x1, y1] = SWING_CROP;
  const card = out(between(after, 0.35, 0.9));
  const map = { left: `${(p.x - (MARGIN * p.w) / drawing.width) * 100}%`, top: `${(p.y - (MARGIN * p.h) / drawing.height) * 100}%`, width: `${((drawing.viewWidth * p.w) / drawing.width) * 100}%`, height: `${((drawing.viewHeight * p.h) / drawing.height) * 100}%` };
  const rays = Array.from({ length: 26 }, (_, i) => (i < 13 ? spotOn(drawing, 'right', 0.86 + (i / 13) * 0.14) : spotOn(drawing, 'bottom', ((i - 13) / 13) * 0.26)));
  const leak = between(after, 0.1, 0.5) * (0.35 + 0.65 * pulse(t, 4)) * (1 - between(after, 2.6, 3.4));
  return (
    <div className="scene" style={{ background: 'var(--blue)' }}>
      <div style={{ position: 'absolute', left: x, top: y, width: wide, height: high }}>
        <img className="whole" src={file('final/fridge.png')} />
        {swing < 1 && <img className="whole" src={file('final/fridge-open.png')} style={{ opacity: 1 - shut }} />}
        {swing > 0 && swing < 1 && <img className="moving" src={file(`sets/swing/${String(Math.round(shut * 39)).padStart(3, '0')}.png`)} style={{ left: `${x0 * 100}%`, top: `${y0 * 100}%`, width: `${(x1 - x0) * 100}%`, height: `${(y1 - y0) * 100}%` }} />}
        <svg viewBox={`0 0 ${drawing.viewWidth} ${drawing.viewHeight}`} style={{ position: 'absolute', overflow: 'visible', ...map }}>
          {rays.map((r, i) => { const long = 40 * leak * (0.6 + 0.4 * Math.abs(Math.sin(i * 12.9 + Math.floor(t * 8)))); return <path key={i} d={`M${r.x + r.outX * 3} ${r.y + r.outY * 3}l${r.outX * long} ${r.outY * long}`} stroke="#ff5232" strokeWidth="1.5" strokeLinecap="round" opacity={leak > 0.02 ? 1 : 0} />; })}
        </svg>
      </div>
      <div className="left-shade" />
      <h1 className="ask" style={{ opacity: between(t, words.goon.start - 0.05, words.goon.start + 0.25) * (1 - between(after, 0, 0.3)) }}>Put your phone in the fridge.</h1>
      <div className="card" style={{ opacity: card, translate: `0 ${(1 - card) * 40}px` }}>
        <p className="wordmark">Hiss</p>
        <p>hiss-leaks.vercel.app</p>
      </div>
      {NOTHING.map(([words_, at], i) => { const k = out(between(t, at - 0.04, at + 0.3)); return <p key={words_} className="nothing" style={{ top: 250 + i * 132, opacity: k * (1 - between(t, 101.45, 101.7)), translate: `${(1 - k) * -60}px 0` }}>{words_}</p>; })}
      <Caption id="install" t={t} />
      <div className="black" style={{ opacity: Math.max(1 - between(s, 0, 0.12), 0) * 0.0 + between(t, 107.1, 107.9) }} />
    </div>
  );
}

function Film({ t }: { t: number }) {
  if (t < AT.app) return <World t={t} />;
  if (t < AT.telly) return <App t={t} />;
  if (t < AT.organ) return <Telly t={t} />;
  if (t < AT.tank) return <Organ t={t} />;
  if (t < AT.labs) return <Waves t={t} />;
  if (t < AT.learn) return <Labs t={t} />;
  if (t < AT.exam) return <Learn t={t} />;
  if (t < AT.foam) return <Exam t={t} />;
  if (t < AT.alive) return <Foam t={t} />;
  if (t < AT.end) return <Alive t={t} />;
  return <End t={t} />;
}
void EDGES;

const root = createRoot(document.getElementById('film')!);
const decoded = new Set<string>();
/** Draws the film at one moment, and waits until every picture in it is ready. */
(window as unknown as Record<string, unknown>).seek = async (t: number) => {
  flushSync(() => root.render(<Film t={t} />));
  await Promise.all([...document.images].map((i) => i.decode().catch(() => undefined)));
  const behind = [...document.querySelectorAll<HTMLElement>('.lit')].map((e) => /url\("(.*)"\)/.exec(e.style.backgroundImage)?.[1]).filter((u): u is string => Boolean(u) && !decoded.has(u!));
  for (const u of new Set(behind)) { const i = new Image(); i.src = u; await i.decode().catch(() => undefined); decoded.add(u); }
};
(window as unknown as Record<string, unknown>).length_ = AT.stop;
void document.fonts.load('400 100px Yellowtail').then(() => Promise.all([document.fonts.load('640 100px "Besley Variable"'), document.fonts.load('560 40px "Archivo Variable"')])).then(() => { document.title = 'ready'; });
