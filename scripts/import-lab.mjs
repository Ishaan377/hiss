// Puts a real, recorded scan on the home page. Needs ffmpeg.
// node scripts/import-lab.mjs <file saved from a lab scan with "Save the readings and sound">
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [file] = process.argv.slice(2);
if (!file) throw new Error('Give me the saved file: node scripts/import-lab.mjs hiss-fridge-xyz.json');
const { scan, sound } = JSON.parse(readFileSync(file, 'utf8'));
if (!sound || !Object.keys(sound).length) throw new Error('That file has no sound in it. Turn on "Keep the sound" in the Lab first.');

function ffmpeg(...args) {
  const { status, stderr } = spawnSync('ffmpeg', ['-hide_banner', '-y', ...args], { encoding: 'utf8' });
  if (status !== 0) throw new Error(stderr);
  return stderr;
}

// Only the hiss matters. Cutting everything below 2.5 kHz also makes any voices in the room unintelligible.
const clean = 'highpass=f=2500,highpass=f=2500';
const work = mkdtempSync(join(tmpdir(), 'hiss-'));
const raw = Object.entries(sound).map(([edge, { base64 }]) => {
  const path = join(work, edge);
  writeFileSync(path, Buffer.from(base64, 'base64'));
  const peak = Number(/max_volume: (-?[\d.]+) dB/.exec(ffmpeg('-i', path, '-af', `${clean},volumedetect`, '-f', 'null', '-'))[1]);
  return { edge, path, peak };
});

// One volume change for all four edges, so loud and quiet places keep their true difference.
const raise = (-3 - Math.max(...raw.map((r) => r.peak))).toFixed(1);
mkdirSync('public/real', { recursive: true });
const files = {};
for (const { edge, path } of raw) {
  files[edge] = `./real/${scan.shape.kind}-${edge}.m4a`;
  ffmpeg('-i', path, '-af', `${clean},volume=${raise}dB`, '-ac', '1', '-ar', '44100', '-c:a', 'aac', '-b:a', '128k', join('public', files[edge]));
}
rmSync(work, { recursive: true, force: true });
writeFileSync('src/data/real.json', `${JSON.stringify({ hero: { scan, sound: files } })}\n`);
console.log(`Home page now uses a real ${scan.shape.kind}, raised by ${raise} dB:`, files);
