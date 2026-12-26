import { describe, expect, it } from 'vitest';
import { frameFor, spotAtLap } from '../src/app/art/geometry.ts';
import { glide, isStill, rubberBand, still, type Glide } from '../src/app/home/stage/glide.ts';
import { angleAt, edgeAt, fallsShut, swing, WIDE_OPEN } from '../src/app/home/stage/swing.ts';
import { Track } from '../src/app/home/stage/track.ts';
import { USUAL_SIZE } from '../src/scan/types.ts';

const frame = frameFor(USUAL_SIZE.fridge);
const track = new Track(frame);
const FRAME_S = 1 / 60;

describe('the way round the door', () => {
  it('is the same path the leaks are drawn on', () => {
    for (const lap of [0, 0.1, 0.33, 0.5, 0.77, 0.99]) {
      const there = spotAtLap(frame, lap);
      const here = track.at(track.distanceOf(lap));
      expect(Math.hypot(here.x - there.x, here.y - there.y)).toBeLessThan(1.4);
    }
  });

  it('turns the phone smoothly, corners and all', () => {
    const steps = 2000;
    let most = 0;
    for (let i = 0; i < steps; i++) most = Math.max(most, Math.abs(track.at(((i + 1) / steps) * track.length - 1e-6).turn - track.at((i / steps) * track.length).turn));
    // Spread evenly it would be 360 / 2000 = 0.18 a step. A corner is allowed ten times that, a snap is not.
    expect(most).toBeLessThan(1.9);
    expect(track.at(track.length - 1e-6).turn - track.at(0).turn).toBeCloseTo(360, 1);
  });

  it('stays on its side of the fridge until the hand is clearly across', () => {
    const right = track.distanceOf(0.33);
    const middle = frame.viewWidth / 2;
    const y = track.at(right).handY;
    expect(Math.abs(track.nearest(middle - 4, y, right).by)).toBeLessThan(60);
    expect(Math.abs(track.nearest(middle - 60, y, right).by)).toBeGreaterThan(200);
  });
});

describe('dragging the phone', () => {
  const follow = (from: Glide, to: number, seconds: number) => {
    let g = from;
    const path = [g];
    for (let t = 0; t < seconds; t += FRAME_S) {
      g = glide(g, { ahead: to - g.at, speed: 0, away: 0 }, FRAME_S);
      path.push(g);
    }
    return path;
  };

  it('never jumps, even when the hand leaps to the other side', () => {
    const path = follow(still(0), 460, 1.6);
    const jumps = path.slice(1).map((g, i) => Math.abs(g.at - path[i].at));
    expect(Math.max(...jumps)).toBeLessThan(22);
    // It gets going, rather than starting at full speed.
    expect(jumps[0]).toBeLessThan(3.2);
    expect(Math.abs(path.at(-1)!.at - 460)).toBeLessThan(3);
  });

  it('keeps up with a steady hand', () => {
    let g = still(0);
    let hand = 0;
    for (let i = 0; i < 90; i++) {
      hand += 300 * FRAME_S;
      g = glide(g, { ahead: hand - g.at, speed: 300, away: 0 }, FRAME_S);
    }
    expect(Math.abs(hand - g.at)).toBeLessThan(14);
    expect(g.lean).toBeGreaterThan(3);
  });

  it('carries on after a flick, slows down, and stops', () => {
    let g: Glide = { ...still(0), speed: 900 };
    let last = g.speed;
    let seconds = 0;
    while (!isStill(g) && seconds < 5) {
      g = glide(g, null, FRAME_S);
      expect(g.speed).toBeLessThanOrEqual(last + 1e-6);
      last = g.speed;
      seconds += FRAME_S;
    }
    expect(g.at).toBeGreaterThan(120);
    expect(g.at).toBeLessThan(420);
    expect(seconds).toBeLessThan(2.5);
  });

  it('settles on a gap it nearly reached', () => {
    let g: Glide = { ...still(0), speed: 90 };
    const gap = 15;
    for (let i = 0; i < 240; i++) g = glide(g, null, FRAME_S, [gap - g.at]);
    expect(Math.abs(g.at - gap)).toBeLessThan(13);
    expect(g.speed).toBeCloseTo(0, 0);
  });

  it('resists being pulled off the seam, more and more', () => {
    expect(rubberBand(10, 17)).toBeGreaterThan(3);
    expect(rubberBand(1000, 17)).toBeLessThan(17);
    expect(rubberBand(20, 17) - rubberBand(10, 17)).toBeLessThan(rubberBand(10, 17));
  });

  it('moves the same however often the screen refreshes', () => {
    const at = (hz: number) => {
      let g = still(0);
      for (let i = 0; i < hz / 2; i++) g = glide(g, { ahead: 200 - g.at, speed: 0, away: 0 }, 1 / hz);
      return g.at;
    };
    expect(Math.abs(at(120) - at(30))).toBeLessThan(6);
  });
});

describe('the fridge door', () => {
  it('follows the hand along the picture', () => {
    for (const a of [0.2, 1, 1.9]) expect(angleAt(edgeAt(a))).toBeCloseTo(a, 6);
  });

  it('falls shut from nearly shut, and lands once', () => {
    let door = { angle: 1, speed: 0 };
    expect(fallsShut(door)).toBe(true);
    let landed: number | null = null;
    let seconds = 0;
    while (landed === null && seconds < 3) {
      const next = swing(door, null, true, FRAME_S);
      door = next;
      landed = next.landed;
      seconds += FRAME_S;
    }
    expect(landed).toBeGreaterThan(1);
    expect(seconds).toBeLessThan(1.2);
  });

  it('swings back open when it was barely pushed', () => {
    let door = { angle: 1.8, speed: 0 };
    expect(fallsShut(door)).toBe(false);
    for (let i = 0; i < 240; i++) door = swing(door, null, false, FRAME_S);
    expect(door.angle).toBeCloseTo(WIDE_OPEN, 1);
  });
});
