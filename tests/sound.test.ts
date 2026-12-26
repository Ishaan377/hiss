import { describe, expect, it } from 'vitest';
import { BAND_HIGH_HZ, BAND_LOW_HZ, LOOP_S, renderHiss, tones } from '../src/sound/code.ts';
import { PowerSpectrum } from '../src/sound/fft.ts';
import { HissMeter } from '../src/sound/meter.ts';
import { heardHiss, mix, roomNoise, seeded } from './helpers.ts';

describe('the hiss', () => {
  it('is 96 tones inside the band, never closer than 30 Hz', () => {
    const hz = tones().map((t) => t.hz);
    expect(hz).toHaveLength(96);
    expect(Math.min(...hz)).toBeGreaterThanOrEqual(BAND_LOW_HZ);
    expect(Math.max(...hz)).toBeLessThanOrEqual(BAND_HIGH_HZ);
    for (let i = 1; i < hz.length; i++) expect(hz[i] - hz[i - 1]).toBeGreaterThanOrEqual(30);
  });

  it('loops without a click and uses the speaker well', () => {
    for (const rate of [44100, 48000]) {
      const loop = renderHiss(rate);
      expect(loop).toHaveLength(rate * LOOP_S);
      let peak = 0;
      let power = 0;
      let biggestStep = 0;
      for (let i = 0; i < loop.length; i++) {
        peak = Math.max(peak, Math.abs(loop[i]));
        power += loop[i] ** 2;
        if (i) biggestStep = Math.max(biggestStep, Math.abs(loop[i] - loop[i - 1]));
      }
      expect(peak).toBeCloseTo(0.9, 2);
      expect(peak / Math.sqrt(power / loop.length)).toBeLessThan(2.8);
      expect(Math.abs(loop[0] - loop[loop.length - 1])).toBeLessThanOrEqual(biggestStep);
    }
  });
});

describe('the hiss as played', () => {
  it('still has silent spaces between its tones after the spikes are rounded off', () => {
    const meter = new HissMeter(48000);
    const { level, noise } = meter.read(renderHiss(48000).subarray(5000, 5000 + meter.windowSize));
    expect(level - noise).toBeGreaterThan(15);
  });
});

describe('the power spectrum', () => {
  it('matches a slow, obvious calculation', () => {
    const rand = seeded(5);
    const input = Float32Array.from({ length: 50 }, () => rand() - 0.5);
    const fast = new PowerSpectrum(64).run(input);
    for (let k = 0; k <= 32; k++) {
      let re = 0;
      let im = 0;
      input.forEach((v, n) => {
        re += v * Math.cos((2 * Math.PI * k * n) / 64);
        im -= v * Math.sin((2 * Math.PI * k * n) / 64);
      });
      expect(fast[k]).toBeCloseTo(re * re + im * im, 5);
    }
  });
});

/** Average reading over a few moments, in dB. */
function average(meter: HissMeter, make: (moment: number) => Float32Array, moments = 24): number {
  let sum = 0;
  for (let i = 0; i < moments; i++) sum += 10 ** (meter.read(make(i)).level / 10);
  return 10 * Math.log10(sum / moments);
}

describe('hearing the hiss', () => {
  it.each([44100, 48000])('follows the loudness of the hiss at %i Hz', (rate) => {
    const meter = new HissMeter(rate);
    const loud = average(meter, (i) => heardHiss(meter.windowSize, rate, i * 0.37, -30));
    const quiet = average(meter, (i) => heardHiss(meter.windowSize, rate, i * 0.37, -40));
    expect(loud - quiet).toBeCloseTo(10, 0);
    expect(Math.abs(loud - quiet - 10)).toBeLessThan(0.7);
  });

  it('reads the same level whatever the sample rate, delay or clock', () => {
    const reading = (rate: number, ppm: number) => {
      const meter = new HissMeter(rate);
      return average(meter, (i) => heardHiss(meter.windowSize, rate, 11.3 + i * 0.41, -35, ppm));
    };
    const usual = reading(48000, 0);
    expect(Math.abs(reading(44100, 0) - usual)).toBeLessThan(0.7);
    expect(Math.abs(reading(48000, 100) - usual)).toBeLessThan(0.7);
    expect(Math.abs(reading(44100, -100) - usual)).toBeLessThan(0.7);
  });

  it.each([false, true])('stays within 2.5 dB when the room is 15 dB louder (pink: %s)', (pink) => {
    const rand = seeded(9);
    const meter = new HissMeter(48000);
    const n = meter.windowSize;
    const clean = average(meter, (i) => heardHiss(n, 48000, i * 0.29, -45));
    const noisy = average(meter, (i) => mix(heardHiss(n, 48000, i * 0.29, -45), roomNoise(n, -30, rand, pink)));
    expect(Math.abs(noisy - clean)).toBeLessThan(2.5);
  });

  it('does not imagine a hiss in silence, noise or a sweep', () => {
    const rand = seeded(21);
    const meter = new HissMeter(48000);
    const n = meter.windowSize;
    const falseAlarms = (make: (i: number) => Float32Array) => {
      let count = 0;
      for (let i = 0; i < 200; i++) if (meter.read(make(i)).heard) count++;
      return count;
    };
    expect(falseAlarms(() => new Float32Array(n))).toBe(0);
    expect(falseAlarms(() => roomNoise(n, -30, rand))).toBeLessThanOrEqual(1);
    expect(falseAlarms(() => roomNoise(n, -30, rand, true))).toBeLessThanOrEqual(1);
    expect(
      falseAlarms((i) => {
        const from = 440 + i * 33;
        return Float32Array.from({ length: n }, (_, k) => 0.1 * Math.sin((2 * Math.PI * (from + (k / n) * 60) * k) / 48000));
      }),
    ).toBeLessThanOrEqual(1);
  });

  it('hears the hiss when it is there, even under louder noise', () => {
    const rand = seeded(33);
    const meter = new HissMeter(48000);
    const n = meter.windowSize;
    let heard = 0;
    for (let i = 0; i < 100; i++) {
      if (meter.read(mix(heardHiss(n, 48000, i * 0.31, -42), roomNoise(n, -30, rand))).heard) heard++;
    }
    expect(heard).toBeGreaterThanOrEqual(97);
  });

  it('shrugs off an alarm sitting exactly on one of our tones', () => {
    const meter = new HissMeter(48000);
    const n = meter.windowSize;
    const alarmHz = tones()[7].hz;
    const alarm = Float32Array.from({ length: n }, (_, k) => 10 ** (-20 / 20) * Math.SQRT2 * Math.sin((2 * Math.PI * alarmHz * k) / 48000));
    const without = average(meter, (i) => heardHiss(n, 48000, i * 0.23, -40));
    const during = average(meter, (i) => mix(heardHiss(n, 48000, i * 0.23, -40), alarm));
    expect(Math.abs(during - without)).toBeLessThan(1.5);
  });

  it('warns when the microphone is overloaded', () => {
    const meter = new HissMeter(48000);
    const loud = heardHiss(meter.windowSize, 48000, 0, 6).map((v) => Math.max(-1, Math.min(1, v)));
    expect(meter.read(loud).peak).toBeGreaterThan(0.98);
  });
});
