/**
 * How the phone moves: a small weight on a rubber seal, pulled along by a hand.
 *
 * The hand is a spring, so the phone never jumps to it. It has to get going, it leans into the pull, it drags
 * on the rubber, and when you let go it carries on for a bit. Distances are in drawing units, time in seconds.
 */
export interface Glide {
  /** How far round the door. */
  at: number;
  speed: number;
  /** Degrees the top of the phone is ahead of its foot, and how fast that is changing. */
  lean: number;
  leaning: number;
  /** How far the phone has been pulled off the seam. */
  lift: number;
  lifting: number;
}

/** What the hand is doing: how far ahead of the phone it is, how fast it moves, and how far it pulls away from the door. */
export interface Hand {
  ahead: number;
  speed: number;
  away: number;
}

const PULL = 300;
const GRIP = 24;
/** A hand is only so strong, so a leap across the fridge becomes a run round it. */
const STRONGEST = 11_000;
const FASTEST = 1250;
/** Rubber: a steady drag, and one that grows with speed. */
const RUBBER = 420;
const RUBBER_HELD = 4;
const RUBBER_LOOSE = 2.4;
const CREEP = 14;
/** The lip of a gap catches a phone that is nearly still. */
const CATCH = 34;
const CATCH_WITHIN = 16;
const CATCH_BELOW = 170;
const LEAN_MOST = 12;
const LEAN_FOR_SPEED = 0.017;
const LIFT_GIVE = 17;
const PRESS_GIVE = 3;
const STEP_S = 1 / 240;

export const still = (at: number): Glide => ({ at, speed: 0, lean: 0, leaning: 0, lift: 0, lifting: 0 });
export const isStill = (g: Glide): boolean => Math.abs(g.speed) < 1.5 && Math.abs(g.lean) < 0.15 && Math.abs(g.leaning) < 2 && Math.abs(g.lift) < 0.1;

/** Follows with growing resistance, and never gets further than `give`. */
export const rubberBand = (over: number, give: number): number => give * (1 - 1 / ((Math.max(0, over) * 0.55) / give + 1));

/** Moves the phone on by `seconds`. `gaps` are the leaks it could catch on: how far ahead each one is. */
export function glide(now: Glide, hand: Hand | null, seconds: number, gaps: number[] = []): Glide {
  let { at, speed, lean, leaning, lift, lifting } = now;
  let left = Math.min(seconds, 0.1);
  let moved = 0;
  let handMoved = 0;
  while (left > 0) {
    const dt = Math.min(STEP_S, left);
    left -= dt;
    let force = 0;
    if (hand) {
      handMoved += hand.speed * dt;
      const ahead = hand.ahead + handMoved - moved;
      force = Math.max(-STRONGEST, Math.min(STRONGEST, PULL * ahead + GRIP * (hand.speed - speed)));
    } else if (Math.abs(speed) < CATCH_BELOW) {
      for (const gap of gaps) {
        const off = gap - moved;
        if (Math.abs(off) < CATCH_WITHIN) force += CATCH * off;
      }
    }
    // Friction can stop the phone but never push it backwards.
    const drag = RUBBER * Math.tanh(speed / CREEP) + (hand ? RUBBER_HELD : RUBBER_LOOSE) * speed;
    speed = Math.max(-FASTEST, Math.min(FASTEST, speed + (force - drag) * dt));
    at += speed * dt;
    moved += speed * dt;

    const wanted = LEAN_MOST * Math.tanh((speed * LEAN_FOR_SPEED) / LEAN_MOST);
    leaning += (420 * (wanted - lean) - 17 * leaning) * dt;
    lean += leaning * dt;
    const pulled = hand ? (hand.away > 0 ? rubberBand(hand.away, LIFT_GIVE) : -rubberBand(-hand.away, PRESS_GIVE)) : 0;
    lifting += (900 * (pulled - lift) - 36 * lifting) * dt;
    lift += lifting * dt;
  }
  return { at, speed, lean, leaning, lift, lifting };
}
