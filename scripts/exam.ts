// The exam: scans of doors, windows and fridges the network never met, read by the app's own code, the old way and the new.
// First: python research/make_scans.py 16000 1200 500   Then: node scripts/exam.ts   Writes src/data/simulated-accuracy.json
import { readFileSync, writeFileSync } from 'node:fs';
import type { Leak } from '../src/scan/profile.ts';
import { readScan } from '../src/scan/read.ts';
import { airOf, asScan, ear, isSealed, near, nothingThere, papersIn, realGaps, type Paper } from './papers.ts';

const share = (v: number[], p: number) => [...v].sort((a, b) => a - b)[Math.floor(v.length * p)] ?? NaN;
const bands = [{ label: 'under 1 mm', from: 0, to: 1 }, { label: '1 to 2 mm', from: 1, to: 2 }, { label: 'over 2 mm', from: 2, to: 99 }];
class Marks {
  gaps = [0, 0, 0]; found = [0, 0, 0]; invented = 0; sealed = 0; sealedWrong = 0; offBy: number[] = []; widthOff: number[] = []; airOff: number[] = []; first = 0; firstRight = 0;
  mark(paper: Paper, leaks: Leak[], air?: number) {
    const real = realGaps(paper);
    const used = new Set<Leak>();
    for (const g of real) {
      const b = bands.findIndex((x) => g.mm < x.to);
      const hits = leaks.filter((l) => near(l, g));
      this.gaps[b]++;
      if (!hits.length) continue;
      this.found[b]++;
      hits.forEach((l) => used.add(l));
      const best = hits.reduce((a, c) => (c.toCm - c.fromCm > a.toCm - a.fromCm ? c : a));
      this.offBy.push(Math.abs((best.fromCm + best.toCm) / 2 - (g.from + g.to) / 2));
      if (best.widthMm) this.widthOff.push(Math.abs(Math.log(Math.sqrt(best.widthMm[0] * best.widthMm[1]) / g.mm)));
    }
    this.invented += leaks.filter((l) => !used.has(l) && nothingThere(paper, l)).length;
    if (isSealed(paper)) { this.sealed++; if (leaks.length) this.sealedWrong++; }
    if (real.length > 1 && leaks.length) { const worst = real.reduce((a, c) => (c.air > a.air ? c : a)); this.first++; if (near(leaks[0], worst)) this.firstRight++; }
    const true_ = paper.edges.reduce((s, e) => s + airOf(e.w, e.path), 0);
    if (air && true_ > 1) this.airOff.push(Math.abs(Math.log(air / true_)));
  }
  say(name: string) {
    const p = (a: number, b: number) => Math.floor((100 * a) / b);
    console.log(`${name}: found ${this.found.map((f, i) => `${p(f, this.gaps[i])}% of ${this.gaps[i]} ${bands[i].label}`).join(', ')}; wrong on ${this.sealedWrong} of ${this.sealed} sealed ones, ${this.invented} leaks invented in all; middle off by ${share(this.offBy, 0.5).toFixed(1)} cm, 9 in 10 within ${share(this.offBy, 0.9).toFixed(0)}; worst leak put first ${p(this.firstRight, this.first)}% of ${this.first}`);
    if (this.widthOff.length) console.log(`   width within x${Math.exp(share(this.widthOff, 0.5)).toFixed(2)} typically, x${Math.exp(share(this.widthOff, 0.9)).toFixed(2)} for 9 in 10; air within x${Math.exp(share(this.airOff, 0.5)).toFixed(2)} typically, x${Math.exp(share(this.airOff, 0.9)).toFixed(2)} for 9 in 10 of ${this.airOff.length}`);
  }
}

async function sit(file: string) {
  const [old, now] = [new Marks(), new Marks()];
  let papers = 0;
  for await (const paper of papersIn(file)) {
    const scan = asScan(paper);
    old.mark(paper, readScan(scan).leaks);
    const { leaks } = readScan(scan, ear);
    now.mark(paper, leaks, leaks.reduce((s, l) => s + l.amount, 0));
    papers++;
  }
  console.log(`${file}: ${papers} scans`);
  old.say('  by loudness');
  now.say('  the network');
  const factor = (v: number[], p: number) => Math.round(Math.exp(share(v, p)) * 10) / 10;
  return {
    doors: papers,
    gaps: bands.map(({ label }, i) => ({ label, gaps: now.gaps[i], found: now.found[i], percent: Math.floor((100 * now.found[i]) / now.gaps[i]), before: Math.floor((100 * old.found[i]) / old.gaps[i]) })),
    inventedLeaks: now.invented,
    inventedBefore: old.invented,
    sealedDoors: now.sealed,
    sealedDoorsWithInventedLeak: now.sealedWrong,
    sealedWrongBefore: old.sealedWrong,
    typicalOffsetCm: Math.round(share(now.offBy, 0.5) * 10) / 10,
    worstFirst: Math.floor((100 * now.firstRight) / now.first),
    widthWithin: factor(now.widthOff, 0.5),
    widthWithin90: factor(now.widthOff, 0.9),
    airWithin: factor(now.airOff, 0.5),
    airWithin90: factor(now.airOff, 0.9),
  };
}
if (process.argv[2]) await sit(process.argv[2]);
else {
  const exam = await sit('out/exam.jsonl');
  const harsh = await sit('out/hard.jsonl');
  const file = 'src/data/simulated-accuracy.json';
  // The third exam has its own script, and keeps its marks.
  const { sound } = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, JSON.stringify({ simulated: true, learnedFrom: 16_000, ...exam, harsh, sound }, null, 2) + '\n');
}
