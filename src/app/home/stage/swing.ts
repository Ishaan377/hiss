/** How the fridge door moves: heavy, hinged on the right, with a magnet in the seal. Angles in radians, 0 is shut. */
export interface Swing {
  angle: number;
  speed: number;
}

export const WIDE_OPEN = (118 * Math.PI) / 180;
/** From the hinge to the edge you hold, and where the hinge is, in shares of the picture's width. Measured off the model. */
const DOOR = 0.588 * (0.12955 / 0.6);
const HINGE = 0.5 + 0.288 * (0.12955 / 0.6);
/** Let go nearer shut than this, about square to the fridge, and it falls to. */
const FALLS_FROM = 1.6;
const STEP_S = 1 / 240;

/** Where the edge of the door is in the picture. */
export const edgeAt = (angle: number): number => HINGE - DOOR * Math.cos(angle);
/** The angle that puts the edge there. */
export const angleAt = (x: number): number => Math.min(WIDE_OPEN, Math.acos(Math.max(-1, Math.min(1, (HINGE - x) / DOOR))));

/** Moves the door on. `held` is the angle a hand is asking for, or null when nobody has hold of it. */
export function swing(now: Swing, held: number | null, closing: boolean, seconds: number): Swing & { landed: number | null } {
  let { angle, speed } = now;
  let left = Math.min(seconds, 0.1);
  while (left > 0) {
    const dt = Math.min(STEP_S, left);
    left -= dt;
    let turn: number;
    if (held !== null) turn = 420 * (held - angle) - 34 * speed;
    else if (closing) turn = -9 - (angle < 0.3 ? 46 * (1 - angle / 0.3) : 0) - 0.9 * speed;
    else turn = 38 * (WIDE_OPEN - angle) - 6.5 * speed;
    speed += turn * dt;
    angle += speed * dt;
    if (angle <= 0) return { angle: 0, speed: 0, landed: held === null || Math.abs(speed) > 0.4 ? Math.abs(speed) : 0 };
    if (angle > WIDE_OPEN) [angle, speed] = [WIDE_OPEN, -speed * 0.25];
  }
  return { angle, speed, landed: null };
}

/** Whether a door let go like this ends up shut. */
export const fallsShut = ({ angle, speed }: Swing): boolean => angle + speed * 0.22 < FALLS_FROM;
