import type { Edge, Shape } from '../../scan/types.ts';

/** Drawing units. Everything is drawn about this tall, so lines look the same on a door and a fridge. */
const TALL = 300;
export const MARGIN = 58;
/** Of its width, measured off the picture. */
const FRIDGE_CORNER = 0.055 / 0.6;

export interface Frame {
  width: number;
  height: number;
  /** Size of the whole drawing, margins included. */
  viewWidth: number;
  viewHeight: number;
  /** Radius of the round corners of a fridge door. */
  corner: number;
}

export interface Spot {
  x: number;
  y: number;
  /** Unit vector pointing away from the thing. */
  outX: number;
  outY: number;
  /** Unit vector in the direction of the slide. */
  alongX: number;
  alongY: number;
}

export function frameFor(shape: Shape): Frame {
  const scale = TALL / Math.max(shape.heightCm, shape.widthCm * 1.15);
  const width = shape.widthCm * scale;
  const height = shape.heightCm * scale;
  return { width, height, viewWidth: width + 2 * MARGIN, viewHeight: height + 2 * MARGIN, corner: shape.kind === 'fridge' ? Math.min(width, height) * FRIDGE_CORNER : 0 };
}

const SIDES: Record<Edge, { out: [number, number]; along: [number, number] }> = {
  top: { out: [0, -1], along: [1, 0] },
  right: { out: [1, 0], along: [0, 1] },
  bottom: { out: [0, 1], along: [-1, 0] },
  left: { out: [-1, 0], along: [0, -1] },
};

/** A place on an edge, `t` going from 0 where its slide starts to 1 where it ends. */
export function spotOn(frame: Frame, edge: Edge, t: number): Spot {
  const { width: w, height: h, corner } = frame;
  const { out, along } = SIDES[edge];
  const start = { top: [0, 0], right: [w, 0], bottom: [w, h], left: [0, h] }[edge];
  const length = edgeUnits(frame, edge);
  const at = t * length;
  const spot = { x: MARGIN + start[0] + along[0] * at, y: MARGIN + start[1] + along[1] * at };
  const past = Math.min(at, length - at);
  if (past >= corner) return { ...spot, outX: out[0], outY: out[1], alongX: along[0], alongY: along[1] };

  // Round a fridge's corner, each edge has half of the bend.
  const turn = (Math.PI / 4) * (1 - past / corner) * (at < length / 2 ? -1 : 1);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const outX = out[0] * cos + along[0] * sin;
  const outY = out[1] * cos + along[1] * sin;
  const from = at < length / 2 ? corner : length - corner;
  return {
    x: MARGIN + start[0] + along[0] * from + (outX - out[0]) * corner,
    y: MARGIN + start[1] + along[1] * from + (outY - out[1]) * corner,
    outX,
    outY,
    alongX: along[0] * cos - out[0] * sin,
    alongY: along[1] * cos - out[1] * sin,
  };
}

export function edgeUnits(frame: Frame, edge: Edge): number {
  return edge === 'top' || edge === 'bottom' ? frame.width : frame.height;
}

/** Walks round the outside: `lap` 0 is the top left corner, 1 is back there again. */
export function spotAtLap(frame: Frame, lap: number): Spot & { edge: Edge; t: number } {
  const around = 2 * (frame.width + frame.height);
  let left = (((lap % 1) + 1) % 1) * around;
  for (const edge of ['top', 'right', 'bottom', 'left'] as const) {
    const length = edgeUnits(frame, edge);
    if (left <= length) return { ...spotOn(frame, edge, left / length), edge, t: left / length };
    left -= length;
  }
  return { ...spotOn(frame, 'left', 1), edge: 'left', t: 1 };
}

export function lapOf(frame: Frame, edge: Edge, t: number): number {
  const { width: w, height: h } = frame;
  const before = { top: 0, right: w, bottom: w + h, left: 2 * w + h }[edge];
  return (before + t * edgeUnits(frame, edge)) / (2 * (w + h));
}

/** The nearest place on the edge to a point in the drawing. */
export function lapNearest(frame: Frame, x: number, y: number): number {
  const cx = Math.min(Math.max(x, MARGIN), MARGIN + frame.width);
  const cy = Math.min(Math.max(y, MARGIN), MARGIN + frame.height);
  const options: [number, Edge, number][] = [
    [Math.abs(y - MARGIN), 'top', (cx - MARGIN) / frame.width],
    [Math.abs(x - MARGIN - frame.width), 'right', (cy - MARGIN) / frame.height],
    [Math.abs(y - MARGIN - frame.height), 'bottom', (MARGIN + frame.width - cx) / frame.width],
    [Math.abs(x - MARGIN), 'left', (MARGIN + frame.height - cy) / frame.height],
  ];
  const [, edge, t] = options.sort((a, b) => a[0] - b[0])[0];
  return lapOf(frame, edge, t);
}

const TURN: Record<Edge, number> = { top: 0, right: 90, bottom: 180, left: 270 };
/** How long before a corner the phone starts to turn, in drawing units. */
const TURNS_WITHIN = 22;

/** Degrees that stand a phone upright on the edge. It swings round the corners instead of snapping. */
export function uprightAt(frame: Frame, lap: number): number {
  const { edge, t, outX, outY } = spotAtLap(frame, lap);
  if (frame.corner) return (Math.atan2(outX, -outY) * 180) / Math.PI;
  const along = t * edgeUnits(frame, edge);
  const left = edgeUnits(frame, edge) - along;
  const swing = (d: number) => (d < TURNS_WITHIN ? 45 * (1 - d / TURNS_WITHIN) ** 2 : 0);
  return TURN[edge] + swing(left) - swing(along);
}
