// What a simulated scan looks like on disk, and how to hand it to the app. Used by the exam and by the wall of doors on the home page.
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import type { TimedReading } from '../src/audio/microphone.ts';
import { scanFrom, slideFrom, solidFrom } from '../src/scan/build.ts';
import { Ear } from '../src/scan/ear.ts';
import type { Leak } from '../src/scan/profile.ts';
import type { Edge, Kind, Scan } from '../src/scan/types.ts';
import { airflow } from '../src/sim/gap.ts';

export interface Told { g: number[][]; v: number[][]; o: number[]; n: number[]; h: boolean[] }
export interface Paper { kind: Kind; w: number; h: number; agc: number; middle: Told; edges: (Told & { edge: Edge; cm: number; ms: number; t: number[]; w: number[]; path: [number, number][] })[] }
export const ear = new Ear(JSON.parse(readFileSync('src/data/ear.json', 'utf8')));
const READ_MS = 80;
const db = (v: number) => (v > 0 ? 10 * Math.log10(v) : -140);
const readings = (t: Told & { t?: number[] }): TimedReading[] => t.o.map((o, i) => ({ time: t.t?.[i] ?? (i + 0.5) * READ_MS, level: db(o), noise: db(t.n[i]), heard: t.h[i], clarity: 0, peak: 0, bands: { ours: t.g[i], room: t.v[i] } }));

/** The real gaps: at least 0.3 mm wide for at least 4 cm. */
export function gapsIn(w: number[]) {
  const out: { from: number; to: number; mm: number }[] = [];
  for (let i = 0; i < w.length; i++) {
    if (w[i] < 0.3) continue;
    let end = i;
    while (w[end + 1] >= 0.3) end++;
    if (end - i >= 7) out.push({ from: i / 2, to: (end + 1) / 2, mm: w.slice(i, end + 1).reduce((s, v) => s + v, 0) / (end - i + 1) });
    i = end;
  }
  return out;
}
export const airOf = (w: number[], path: [number, number][]) => w.reduce((s, v) => s + airflow(Math.max(v, 0.003), path.reduce((d, [, x]) => d + x * 1000, 0), path.length - 1) * 0.005, 0);
/** A gap and a leak are the same thing if they are on the same edge and within 6 cm of each other. */
export const near = (l: Leak, g: { edge: Edge; from: number; to: number }) => l.edge === g.edge && l.fromCm < g.to + 6 && l.toCm > g.from - 6;
/** Something narrower than our 0.3 mm line is still a real gap, so finding it is not inventing it. */
export const nothingThere = (paper: Paper, l: Leak) => !paper.edges.some((e) => e.edge === l.edge && e.w.slice(Math.max(0, l.fromCm * 2 - 12), l.toCm * 2 + 12).some((w) => w >= 0.2));
export const isSealed = (paper: Paper) => paper.edges.every((e) => e.w.every((w) => w < 0.2));
export const realGaps = (paper: Paper) => paper.edges.flatMap((e) => gapsIn(e.w).map((g) => ({ ...g, edge: e.edge, air: airOf(e.w.slice(g.from * 2, g.to * 2), e.path) })));

export function asScan(paper: Paper): Scan {
  const solid = solidFrom(readings(paper.middle));
  const slides = paper.edges.map((e) => slideFrom(e.edge, readings(e), 0, e.ms, e.cm, solid)).filter((s) => s !== null);
  return scanFrom({ kind: paper.kind, name: '', widthCm: paper.w * 100, heightCm: paper.h * 100 }, solid, slides, new Date(0));
}

export async function* papersIn(file: string): AsyncGenerator<Paper> {
  for await (const line of createInterface({ input: createReadStream(file) })) yield JSON.parse(line) as Paper;
}
