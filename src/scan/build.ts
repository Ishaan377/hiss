import type { TimedReading } from '../audio/microphone.ts';
import { rowsFrom, solidBands, type SolidBands } from './ear.ts';
import { EDGES, type Edge, type EdgeScan, type Scan, type Shape } from './types.ts';

export interface Solid {
  db: number;
  heard: boolean;
  bands?: SolidBands;
}

export interface Slide extends EdgeScan {
  /** Share of the readings in which the hiss was clearly there. */
  heardShare: number;
}

const SHORTEST_SLIDE_S = 1.2;
const FEWEST_READINGS = 8;

function middle(values: number[]): number {
  return [...values].sort((a, b) => a - b)[values.length >> 1];
}

/** How loud the hiss is through the solid middle. If it can't be heard there, the room sets the floor. */
export function solidFrom(readings: Pick<TimedReading, 'level' | 'noise' | 'heard' | 'bands'>[]): Solid {
  const heard = readings.filter((r) => r.heard).length > readings.length / 2;
  const level = middle(readings.map((r) => r.level));
  const bands = solidBands(readings);
  return { heard, db: heard ? level : Math.max(level, middle(readings.map((r) => r.noise)) - 6), ...(bands ? { bands } : {}) };
}

/**
 * Turns one press-and-slide into an edge. The thumb went down at one corner and came up at the next,
 * so the time in between is the whole edge, whatever the speed. Null when it was too quick to use.
 */
export function slideFrom(edge: Edge, readings: TimedReading[], began: number, ended: number, lengthCm?: number, solid?: Solid): Slide | null {
  const seconds = (ended - began) / 1000;
  const during = readings.filter((r) => r.time >= began && r.time <= ended);
  if (seconds < SHORTEST_SLIDE_S || during.length < FEWEST_READINGS) return null;
  const rows = lengthCm && solid?.bands ? rowsFrom(during, began, ended, lengthCm, solid.bands) : undefined;
  return {
    edge,
    seconds,
    ...(rows ? { rows } : {}),
    samples: during.map((r) => ({ at: (r.time - began) / (ended - began), level: r.level, noise: r.noise })),
    heardShare: during.filter((r) => r.heard).length / during.length,
  };
}

/** The hiss could be heard through the solid door, yet not along this edge: the other phone has stopped. */
export function lostTheHiss(solid: Solid, slide: Slide): boolean {
  return solid.heard && slide.heardShare < 0.3;
}

export function scanFrom(shape: Shape, solid: Solid, slides: Slide[], when: Date, beforeId?: string): Scan {
  const readings = slides.reduce((sum, s) => sum + s.samples.length, 0);
  const heard = slides.reduce((sum, s) => sum + s.heardShare * s.samples.length, 0);
  return {
    id: when.getTime().toString(36),
    when: when.toISOString(),
    shape,
    solidDb: solid.db,
    solidHeard: solid.heard,
    heardShare: readings ? heard / readings : 0,
    edges: EDGES.flatMap((edge) => slides.filter((s) => s.edge === edge).map(({ heardShare: _, ...rest }) => rest)),
    simulated: false,
    ...(solid.bands ? { margin: solid.bands.margin } : {}),
    ...(beforeId ? { beforeId } : {}),
  };
}

/** False when the hiss was hardly ever there, so a quiet map would mean nothing. */
export function canTrust(scan: Scan): boolean {
  return scan.solidHeard || scan.heardShare >= 0.12;
}
