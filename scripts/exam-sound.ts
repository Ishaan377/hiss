// The app from ear to map: real sound of scans it never met goes into the meter, and the map that comes out is marked.
// First: cd research && python sound.py 60 <speech.wav>   Then: node scripts/exam-sound.ts   Adds to src/data/simulated-accuracy.json
import { readFileSync, writeFileSync } from 'node:fs';
import type { TimedReading } from '../src/audio/microphone.ts';
import { scanFrom, slideFrom, solidFrom } from '../src/scan/build.ts';
import { Ear } from '../src/scan/ear.ts';
import { readScan } from '../src/scan/read.ts';
import type { Edge, Kind } from '../src/scan/types.ts';
import { HissMeter, WINDOW_S } from '../src/sound/meter.ts';

interface Told { k: number; kind: Kind; w: number; h: number; middle: number; talk: boolean; edges: { edge: Edge; cm: number; samples: number; w: number[] }[] }
const RATE = 48_000;
const ear = new Ear(JSON.parse(readFileSync('src/data/ear.json', 'utf8')));
const meter = new HissMeter(RATE);
const size = Math.round(RATE * WINDOW_S);
const listen = (sound: Float32Array): TimedReading[] =>
  Array.from({ length: Math.floor((sound.length - size) / 3840) + 1 }, (_, i) => ({ ...meter.read(sound.subarray(i * 3840, i * 3840 + size)), time: ((i * 3840 + size / 2) / RATE) * 1000 }));
const total = { gaps: [0, 0, 0], net: [0, 0, 0], old: [0, 0, 0], sealed: 0, netWrong: 0, oldWrong: 0, netInvented: 0, oldInvented: 0 };
const widths: number[] = [];
for (const line of readFileSync('out/sound/list.jsonl', 'utf8').trim().split('\n')) {
  const t = JSON.parse(line) as Told;
  const raw = readFileSync(`out/sound/${t.k}.pcm`);
  const pcm = Float32Array.from(new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), (v) => v / 32768);
  let at = t.middle;
  const solid = solidFrom(listen(pcm.subarray(0, at)));
  const slides = t.edges.flatMap((e) => {
    const sound = pcm.subarray(at, (at += e.samples));
    return slideFrom(e.edge, listen(sound), 0, (e.samples / RATE) * 1000, e.cm, solid) ?? [];
  });
  const scan = scanFrom({ kind: t.kind, name: '', widthCm: t.w * 100, heightCm: t.h * 100 }, solid, slides, new Date(0));
  const net = readScan(scan, ear).leaks;
  const old = readScan(scan).leaks;
  const real = t.edges.flatMap((e) => {
    const out: { edge: Edge; from: number; to: number; mm: number }[] = [];
    for (let i = 0; i < e.w.length; i++) {
      if (e.w[i] < 0.3) continue;
      let end = i;
      while (e.w[end + 1] >= 0.3) end++;
      if (end - i >= 7) out.push({ edge: e.edge, from: i / 2, to: (end + 1) / 2, mm: e.w.slice(i, end + 1).reduce((s, v) => s + v, 0) / (end - i + 1) });
      i = end;
    }
    return out;
  });
  const near = (l: { edge: Edge; fromCm: number; toCm: number }, g: { edge: Edge; from: number; to: number }) => l.edge === g.edge && l.fromCm < g.to + 6 && l.toCm > g.from - 6;
  for (const g of real) {
    const b = g.mm < 1 ? 0 : g.mm < 2 ? 1 : 2;
    total.gaps[b]++;
    const hit = net.find((l) => near(l, g));
    if (hit) {
      total.net[b]++;
      if (hit.widthMm) widths.push(Math.abs(Math.log(Math.sqrt(hit.widthMm[0] * hit.widthMm[1]) / g.mm)));
    }
    if (old.some((l) => near(l, g))) total.old[b]++;
  }
  const invented = (ls: typeof net) => ls.filter((l) => !t.edges.some((e) => e.edge === l.edge && e.w.slice(Math.max(0, l.fromCm * 2 - 12), l.toCm * 2 + 12).some((w) => w >= 0.2))).length;
  total.netInvented += invented(net);
  total.oldInvented += invented(old);
  if (t.edges.every((e) => e.w.every((w) => w < 0.2))) {
    total.sealed++;
    if (net.length) total.netWrong++;
    if (old.length) total.oldWrong++;
  }
}
widths.sort((a, b) => a - b);
console.log(total, `width within x${Math.exp(widths[widths.length >> 1]).toFixed(2)}, 9 in 10 x${Math.exp(widths[Math.floor(widths.length * 0.9)]).toFixed(2)}`);
const file = 'src/data/simulated-accuracy.json';
const [thin] = total.gaps;
const sound = { scans: readFileSync('out/sound/list.jsonl', 'utf8').trim().split('\n').length, thin, thinFound: total.net[0], thinBefore: total.old[0], wider: total.gaps[1] + total.gaps[2], widerFound: total.net[1] + total.net[2] };
writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), sound }, null, 2) + '\n');
