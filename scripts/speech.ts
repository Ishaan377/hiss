// Reads the hiss through a spoken news bulletin. Give it a 48 kHz, 16-bit, one-channel WAV of speech: node scripts/speech.ts <file.wav>
import { readFileSync } from 'node:fs';
import { renderHiss } from '../src/sound/code.ts';
import { HissMeter, WINDOW_S } from '../src/sound/meter.ts';
const wav = readFileSync(process.argv[2]); const d = new Int16Array(wav.buffer.slice(wav.byteOffset + 46, wav.byteOffset + 46 + ((wav.length - 46) & ~1))); const speech = Float32Array.from(d, (v) => v / 32768);
const rate = 48000, size = Math.round(rate * WINDOW_S), hiss = renderHiss(rate), meter = new HissMeter(rate);
const rms = (s: Float32Array) => Math.sqrt(s.reduce((a, v) => a + v * v, 0) / s.length); const S = rms(speech), H = rms(hiss);
for (const db of [0, 10, 20, 30]) for (const on of [1, 0]) { const g = 10 ** (db / 20) * (H / S); const lv: number[] = []; let heard = 0, n = 0;
  for (let at = 0; at + size < speech.length; at += 3840) { const w = new Float32Array(size); for (let i = 0; i < size; i++) w[i] = 0.02 * (on * hiss[(at + i) % hiss.length] + g * speech[at + i]) ; const r = meter.read(w); n++; if (r.heard) { heard++; lv.push(r.level); } }
  const m = lv.sort((a, b) => a - b); console.log(`speech ${db} dB louder, hiss ${on ? 'on ' : 'off'}: heard ${heard}/${n}` + (m.length ? `, level middle ${m[m.length >> 1].toFixed(1)}, 5% ${m[Math.floor(m.length * .05)].toFixed(1)}, 95% ${m[Math.floor(m.length * .95)].toFixed(1)}` : '')); }
