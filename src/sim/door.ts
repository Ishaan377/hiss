import { EDGES, edgeLength, type Edge, type EdgeScan, type Scan, type Shape } from '../scan/types.ts';
import { bell, seeded } from './random.ts';

/**
 * A pretend door, used for tests and for the demo until we have recordings of a real one.
 *
 * Sound reaches the microphone two ways: a little through the solid door, and much more through any
 * gap near it. The gap part follows the textbook result for a narrow slit, including the friction
 * that chokes very thin ones.
 */
export interface SimGap {
  edge: Edge;
  /** Distance along the edge from the corner where the slide starts. */
  fromCm: number;
  toCm: number;
  widthMm: number;
}

export interface SimOptions {
  seed?: number;
  /** How much the solid door dulls the hiss. About 22 for a hollow door, 30 or more for a heavy one. */
  doorBlocksDb?: number;
  /** Everything else in the room, in dB compared with the hiss coming through the solid door. */
  roomDb?: number;
  speedCmPerS?: number;
  /** 0 is a machine-steady hand, 1 is a very jerky one. */
  wobble?: number;
  /** Loudest scrape of the phone against the frame, in dB over the hiss through the solid door. None by default. */
  rubbingDb?: number;
  /** How much sound the listener's room soaks up, in square metres. 5 is a bare bathroom, 25 a furnished living room. */
  roomSoaksM2?: number;
}

const HISS_AT_DOOR_DB = -35;
const MIC_DISTANCE_CM = 1.5;
const GAP_DEPTH_CM = 4;
const READING_EVERY_S = 0.08;
/** Spread of a single reading, from 96 tones each fading on their own. */
const READING_SPREAD = 0.1;

export function simulateScan(shape: Shape, gaps: SimGap[], options: SimOptions = {}): Scan {
  const { seed = 1, doorBlocksDb = 26, roomDb = -10, speedCmPerS = 12, wobble = 0.3, rubbingDb, roomSoaksM2 } = options;
  const random = seeded(seed);
  const solid = 10 ** ((HISS_AT_DOOR_DB - doorBlocksDb) / 10);
  const room = solid * 10 ** (roomDb / 10);
  // Hiss that got through any gap bounces about and is heard faintly everywhere, the middle of the door included.
  const echo = roomSoaksM2 ? echoOf(gaps, roomSoaksM2) : 0;
  const read = (power: number, scrape = 0) => {
    const noise = room + scrape;
    const heard = power * (1 + READING_SPREAD * bell(random)) + noise * READING_SPREAD * bell(random);
    return { level: 10 * Math.log10(Math.max(heard, room * 0.05)), noise: 10 * Math.log10(noise) };
  };
  // Scrapes come in bursts: the phone catches, skids, and runs free again.
  let scraping = 0;
  const scrape = () => {
    if (rubbingDb === undefined) return 0;
    scraping = random() < 0.12 ? random() : scraping * 0.7;
    return scraping > 0.05 ? solid * 10 ** ((rubbingDb * scraping) / 10) : 0;
  };

  const edges = EDGES.map((edge): EdgeScan => {
    const length = edgeLength(shape, edge);
    const samples = slide(length, speedCmPerS, wobble, random).map(({ t, cm }) => {
      const distance = MIC_DISTANCE_CM * (1 + 0.35 * wobble * bell(random));
      const unevenDoor = 10 ** ((0.8 * Math.sin(cm / 9 + seed) + 0.5 * Math.sin(cm / 23 + 2 * seed)) / 10);
      return { at: t, ...read(solid * unevenDoor + echo + throughGaps(edge, cm, distance, gaps), scrape()) };
    });
    return { edge, seconds: length / speedCmPerS, samples };
  });
  const middle = Array.from({ length: 36 }, () => read(solid + echo).level).sort((a, b) => a - b);
  return {
    id: `simulated-${seed}`,
    when: new Date(Date.UTC(2026, 11, 24)).toISOString(),
    shape,
    solidDb: middle[18],
    solidHeard: roomDb < 5,
    heardShare: 1,
    edges,
    simulated: true,
  };
}

/** Where the hand really is at each reading, while the app assumes a steady slide. */
function slide(length: number, speed: number, wobble: number, random: () => number) {
  const count = Math.max(4, Math.round(length / speed / READING_EVERY_S));
  const lean = 0.12 * wobble * bell(random);
  const phase = random() * 2 * Math.PI;
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count;
    const drift = lean * t * (1 - t) * 4 + 0.03 * wobble * Math.sin(4 * Math.PI * t + phase) * Math.sin(Math.PI * t);
    return { t, cm: length * Math.min(1, Math.max(0, t + drift)) };
  });
}

function throughGaps(edge: Edge, cm: number, distanceCm: number, gaps: SimGap[]): number {
  let sum = 0;
  for (const gap of gaps) {
    if (gap.edge !== edge) continue;
    const angle = Math.atan((gap.toCm - cm) / distanceCm) - Math.atan((gap.fromCm - cm) / distanceCm);
    sum += (gap.widthMm / 10) * slitPasses(gap.widthMm) * (angle / (2 * Math.PI * Math.abs(distanceCm)));
  }
  return sum * 10 ** (HISS_AT_DOOR_DB / 10);
}

/** Textbook result for sound let into a room: four times the power, shared over what the room soaks up. */
function echoOf(gaps: SimGap[], soaksM2: number): number {
  const letIn = gaps.reduce((sum, g) => sum + (g.widthMm / 10) * slitPasses(g.widthMm) * (g.toCm - g.fromCm), 0);
  return ((2 * Math.PI * letIn) / (soaksM2 * 10_000)) * 10 ** (HISS_AT_DOOR_DB / 10);
}

/** How loud the hiss is beside one place on the edge, as a share of its loudness at the far side. */
export function hissBeside(edge: Edge, cm: number, gaps: SimGap[], doorBlocksDb = 26): number {
  return 10 ** (-doorBlocksDb / 10) + throughGaps(edge, cm, MIC_DISTANCE_CM, gaps) / 10 ** (HISS_AT_DOOR_DB / 10);
}

/** Share of the sound that survives a thin slit. Friction against the sides eats the rest. */
export function slitPasses(widthMm: number, hz = 5500): number {
  const airViscosity = 1.81e-5;
  const airDensity = 1.2;
  const w = 2 * Math.PI * hz;
  const boundaryLayerM = Math.sqrt((2 * airViscosity) / (airDensity * w));
  const lossPerM = ((boundaryLayerM * 1.47) / (widthMm / 1000)) * (w / 343);
  return Math.exp(-2 * lossPerM * (GAP_DEPTH_CM / 100));
}
