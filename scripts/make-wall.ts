// Every scan of the exam, squeezed small enough for the home page: what was there, and what Hiss said. Mistakes included.
// node scripts/make-wall.ts   Writes src/data/exam-wall.json
import { writeFileSync } from 'node:fs';
import { readScan } from '../src/scan/read.ts';
import { EDGES } from '../src/scan/types.ts';
import { asScan, ear, near, nothingThere, papersIn, realGaps } from './papers.ts';

const KINDS = ['door', 'window', 'fridge'];
const wall: unknown[] = [];
for await (const paper of papersIn('out/exam.jsonl')) {
  const { leaks } = readScan(asScan(paper), ear);
  const real = realGaps(paper);
  wall.push([
    KINDS.indexOf(paper.kind),
    Math.round(paper.w * 100),
    Math.round(paper.h * 100),
    // Edge, from, to, tenths of a millimetre, found or not.
    real.map((g) => [EDGES.indexOf(g.edge), Math.round(g.from), Math.round(g.to), Math.round(g.mm * 10), leaks.some((l) => near(l, g)) ? 1 : 0]),
    // Edge, from, to, narrowest and widest it could be in tenths, and 1 if there was nothing there.
    leaks.map((l) => [EDGES.indexOf(l.edge), l.fromCm, l.toCm, Math.round(l.widthMm![0] * 10), Math.round(l.widthMm![1] * 10), !real.some((g) => near(l, g)) && nothingThere(paper, l) ? 1 : 0]),
  ]);
}
writeFileSync('src/data/exam-wall.json', JSON.stringify(wall));
console.log(wall.length, 'scans', JSON.stringify(wall).length >> 10, 'KB');
