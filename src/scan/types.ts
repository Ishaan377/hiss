/** Edges in the order they are scanned: clockwise, starting at the top left corner. */
export const EDGES = ['top', 'right', 'bottom', 'left'] as const;
export type Edge = (typeof EDGES)[number];
export type Kind = 'door' | 'window' | 'fridge';

export interface Shape {
  kind: Kind;
  name: string;
  widthCm: number;
  heightCm: number;
}

export interface Sample {
  /** How far along the edge, from 0 at the corner where the slide began to 1 where it ended. */
  at: number;
  level: number;
  /** Everything else the phone heard at that moment, on the same scale. Rubbing along the frame, mostly. */
  noise?: number;
}

export interface EdgeScan {
  edge: Edge;
  seconds: number;
  samples: Sample[];
  /** Every 2 cm in twelve bands, for the network. Missing when the microphone couldn't hear them all. */
  rows?: { ours: number[]; room: number[] }[];
}

export interface Scan {
  id: string;
  when: string;
  shape: Shape;
  /** How loud the hiss is through the solid middle of the door. Everything is compared with this. */
  solidDb: number;
  /** False when the middle was too quiet to hear, which makes every leak "at least" as loud as shown. */
  solidHeard: boolean;
  /** Share of the readings along the edges in which the hiss was clearly there, 0 to 1. */
  heardShare: number;
  edges: EdgeScan[];
  /** How far each band stood above the room at the solid part, in dB. */
  margin?: number[];
  /** Made by the simulator, not by a phone. */
  simulated: boolean;
  /** The scan this one is checked against, when it was taken after sealing. */
  beforeId?: string;
}

export function edgeLength(shape: Shape, edge: Edge): number {
  return edge === 'top' || edge === 'bottom' ? shape.widthCm : shape.heightCm;
}

export const USUAL_SIZE: Record<Kind, Shape> = {
  door: { kind: 'door', name: 'Door', widthCm: 90, heightCm: 205 },
  window: { kind: 'window', name: 'Window', widthCm: 100, heightCm: 120 },
  fridge: { kind: 'fridge', name: 'Fridge', widthCm: 60, heightCm: 110 },
};
