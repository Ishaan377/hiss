import { RecordedSound } from '../../../audio/recorded.ts';
import { ScrubSound } from '../../../audio/scrub.ts';
import { findLeaks, sizeOf, type Size } from '../../../scan/profile.ts';
import { edgeLength } from '../../../scan/types.ts';
import { frameFor, lapOf, MARGIN, spotAtLap } from '../../art/geometry.ts';
import { loudnessAt } from '../../art/LeakMap.tsx';
import { PLACE } from '../../art/scene.ts';
import { hero } from '../examples.ts';
import { isSmall, prefersStill } from '../still.ts';
import type { FrameStrip } from './frames.ts';
import { glide, isStill, still, type Glide, type Hand } from './glide.ts';
import { angleAt, edgeAt, fallsShut, swing, WIDE_OPEN, type Swing } from './swing.ts';
import { Tag } from './tag.ts';
import { Track } from './track.ts';

export type Door = 'open' | 'moving' | 'shut';

const { shape, profile } = hero;
export const frame = frameFor(shape);
const track = new Track(frame);
const SPOTS = track.stops.length;

/** The gaps in the fridge, by distance round the door. */
export const leaks = findLeaks(profile).map((leak) => {
  const long = edgeLength(shape, leak.edge);
  const [from, to] = [leak.fromCm, leak.toCm].map((cm) => track.distanceOf(lapOf(frame, leak.edge, Math.min(0.999, cm / long))));
  return { size: leak.size, middle: (from + to) / 2 };
});

/** Where the phone's first trip starts and stops: down the hinge side, to the corner with the worst gap. */
const TRIP = { from: track.distanceOf(0.03), to: track.distanceOf(0.535), waits: 0.32, takes: 3.3 };
const NUDGE_EVERY_MS = 2700;
/** Being pulled off the seam costs this many decibels for each unit of distance. */
const LIFT_COSTS_DB = 0.55;
const TAP_PX = 7;
const TAG_WORDS_PX = () => (isSmall() ? 14.5 : 17);
const TAG_WORDS = 12;
const HUSH_AFTER_MS = 700;
const BARS = [0.35, 0.7, 1, 0.7, 0.35];

export interface Parts {
  svg: SVGSVGElement;
  spray: SVGGElement;
  phone: SVGGElement;
  shadow: SVGGElement;
  tag: SVGGElement;
  open: HTMLElement;
  strip: FrameStrip;
  slider: () => HTMLInputElement | null;
}
export interface News {
  door: (door: Door) => void;
  says: (size: Size | null) => void;
  found: (howMany: number) => void;
}

/** Runs the fridge: the door you push, the phone you drag, and what both of them sound like. */
export class StageEngine {
  private readonly sound = new ScrubSound();
  private recorded: RecordedSound | null = null;
  private door: Swing = { angle: WIDE_OPEN, speed: 0 };
  private state: Door = 'open';
  private closing = false;
  private push: { edge: number; x: number; moved: number } | null = null;
  private pushX = 0;

  private phone: Glide = still(TRIP.from);
  private grab: { x: number; y: number; offX: number; offY: number; aim: number; speed: number } | null = null;
  private goal: number | null = null;
  private trip: number | null = null;
  private readonly seen = new Uint8Array(SPOTS);
  private readonly lights: Element[][] = Array.from({ length: SPOTS }, () => []);
  private foundCount = 0;
  private said: Size | null = null;
  private muted = false;
  private touched = false;

  private tag: Tag;
  private raf = 0;
  private last = 0;
  private nudger = 0;
  private husher = 0;
  private visible = true;
  private wayward = 1;
  private readonly lit: SVGElement;
  private readonly bars: SVGElement[];

  constructor(
    private readonly parts: Parts,
    private readonly tell: News,
  ) {
    for (const light of parts.spray.children) {
      const at = Math.round((track.distanceOf(Number((light as SVGElement).dataset.lap)) / track.length) * SPOTS) % SPOTS;
      this.lights[at].push(light);
    }
    this.lit = parts.phone.querySelector('.phone-lit')!;
    this.bars = [...parts.phone.querySelectorAll<SVGElement>('.phone-bar')];
    this.tag = this.newTag('Push me');
    this.drawPhone();
    this.wake();
    this.nudgeLater(1600);
  }

  /* The door */

  /** Call from a tap, so that the browser allows sound. */
  startSound(): void {
    this.sound.start();
    if (hero.sound && !this.recorded) {
      this.recorded = new RecordedSound(hero.sound);
      this.recorded.start();
    }
  }

  takeDoor(x: number): void {
    if (this.state === 'shut') return;
    this.push = { edge: edgeAt(this.door.angle), x, moved: 0 };
    this.pushX = x;
    this.closing = false;
    this.wake();
  }
  pullDoor(x: number): void {
    if (!this.push) return;
    this.push.moved = Math.max(this.push.moved, Math.abs(x - this.push.x));
    this.pushX = x;
    this.wake();
  }
  leaveDoor(pictureWidth: number): void {
    if (!this.push) return;
    const tapped = this.push.moved * pictureWidth < TAP_PX;
    this.push = null;
    if (tapped) this.shut();
    else {
      this.closing = fallsShut(this.door);
      this.wake();
    }
  }

  shut(): void {
    if (this.state === 'shut') return;
    this.startSound();
    if (!this.muted) this.sound.through(this.door.angle / WIDE_OPEN);
    this.closing = true;
    if (prefersStill() || !this.parts.strip.loaded) return this.land(1);
    this.door.speed = Math.min(this.door.speed, -1.5);
    this.wake();
  }

  reopen(): void {
    this.trip = null;
    this.goal = null;
    this.grab = null;
    this.quiet(0);
    this.seen.fill(0);
    for (const light of this.parts.spray.children) light.classList.remove('on');
    this.foundCount = 0;
    this.tell.found(0);
    this.closing = false;
    this.door = { angle: prefersStill() ? WIDE_OPEN : 0.001, speed: 0 };
    this.tag = this.newTag('Push me');
    this.setDoor(prefersStill() ? 'open' : 'moving');
    this.drawDoor();
    this.wake();
    this.nudgeLater(5000);
  }

  private moveDoor(dt: number): boolean {
    const held = this.push ? angleAt(this.push.edge + this.pushX - this.push.x) : null;
    const next = swing(this.door, held, this.closing, dt);
    const moving = Math.abs(next.speed) > 0.012 || Math.abs(next.angle - WIDE_OPEN) > 0.004 || held !== null;
    this.door = moving ? next : { angle: WIDE_OPEN, speed: 0 };
    if (next.landed !== null && this.door.angle <= 0) {
      this.push = null;
      this.land(next.landed / 5);
      return true;
    }
    this.setDoor(moving && this.parts.strip.loaded ? 'moving' : 'open');
    this.drawDoor();
    if (!this.muted && (this.push || this.closing)) this.sound.through(this.door.angle / WIDE_OPEN);
    return moving;
  }

  private drawDoor(): void {
    const open = this.door.angle / WIDE_OPEN;
    this.parts.open.style.opacity = open.toFixed(3);
    this.parts.strip.show((1 - open) * (this.parts.strip.count - 1));
  }

  private land(hard: number): void {
    this.door = { angle: 0, speed: 0 };
    this.closing = false;
    if (!this.muted) {
      this.sound.through(0);
      this.sound.thunk(hard);
    }
    this.tag.drop();
    this.setDoor('shut');
    window.clearTimeout(this.nudger);
    if (prefersStill()) {
      this.phone = still(TRIP.to);
      for (let i = 0; i < SPOTS; i++) this.pass(i);
      this.arrive();
    } else {
      this.phone = { ...still(TRIP.from), lift: 52 };
      this.trip = 0;
    }
    this.wake();
  }

  private setDoor(door: Door): void {
    if (door === this.state) return;
    this.state = door;
    this.tell.door(door);
  }

  /* The phone */

  /** A finger on the seam, in drawing units. Held by the phone, it keeps its grip. Anywhere else, the phone comes to it. */
  take(x: number, y: number): void {
    if (this.state !== 'shut') return;
    this.startSound();
    const s = track.at(this.phone.at);
    const near = Math.hypot(x - s.handX, y - s.handY) < 34;
    this.grab = { x, y, offX: near ? x - s.handX : 0, offY: near ? y - s.handY : 0, aim: this.phone.at, speed: 0 };
    this.begin();
  }
  drag(x: number, y: number): void {
    if (!this.grab) return;
    [this.grab.x, this.grab.y] = [x, y];
    this.wake();
  }
  release(): void {
    if (!this.grab) return;
    this.grab = null;
    this.wake();
  }
  /** From the slider: go there, by the short way round. */
  goTo(lap: number): void {
    this.startSound();
    this.begin();
    this.goal = this.phone.at + track.between(this.phone.at, track.distanceOf(lap));
    if (prefersStill()) this.phone = still(this.goal);
  }
  private begin(): void {
    this.trip = null;
    this.goal = null;
    window.clearTimeout(this.husher);
    window.clearTimeout(this.nudger);
    if (!this.touched) this.tag.drop();
    this.touched = true;
    this.wake();
  }

  private hand(dt: number): Hand | null {
    if (this.grab) {
      const g = this.grab;
      const { by, away } = track.nearest(g.x - g.offX, g.y - g.offY, this.phone.at);
      const aim = this.phone.at + by;
      const speed = Math.max(-1400, Math.min(1400, (aim - g.aim) / dt));
      g.speed += (speed - g.speed) * (1 - Math.exp(-dt / 0.03));
      g.aim = aim;
      return { ahead: by, speed: g.speed, away };
    }
    if (this.goal !== null) {
      const ahead = this.goal - this.phone.at;
      if (Math.abs(ahead) < 1.5 && Math.abs(this.phone.speed) < 20) this.goal = null;
      return { ahead, speed: 0, away: 0 };
    }
    if (this.trip !== null) {
      const place = (t: number) => {
        const p = Math.min(1, Math.max(0, (t - TRIP.waits) / TRIP.takes));
        return TRIP.from + (TRIP.to - TRIP.from) * (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2);
      };
      this.trip += dt;
      const ahead = place(this.trip) - this.phone.at;
      const speed = (place(this.trip + 0.01) - place(this.trip)) / 0.01;
      if (this.trip > TRIP.waits + TRIP.takes + 0.25) {
        this.trip = null;
        this.arrive();
      }
      return { ahead, speed, away: 0 };
    }
    return null;
  }

  private arrive(): void {
    if (this.touched) return;
    this.tag = this.newTag('Drag me');
    this.nudgeLater(NUDGE_EVERY_MS);
  }

  private movePhone(dt: number): boolean {
    const hand = this.hand(dt);
    const from = this.phone.at;
    this.phone = glide(this.phone, hand, dt, leaks.map((l) => track.between(this.phone.at, l.middle)));
    const steps = Math.max(1, Math.ceil((Math.abs(this.phone.at - from) / track.length) * SPOTS));
    for (let i = 0; i <= steps; i++) {
      const spot = Math.round(((from + ((this.phone.at - from) * i) / steps) / track.length) * SPOTS);
      this.pass(((spot % SPOTS) + SPOTS) % SPOTS);
    }
    this.drawPhone();
    const busy = hand !== null || !isStill(this.phone);
    if (busy) window.clearTimeout(this.husher), (this.husher = 0);
    else if (!this.husher) this.quiet(HUSH_AFTER_MS);
    return busy;
  }

  private pass(spot: number): void {
    if (this.seen[spot]) return;
    this.seen[spot] = 1;
    for (const light of this.lights[spot]) light.classList.add('on');
    const found = leaks.filter((l) => this.seen[Math.round((l.middle / track.length) * SPOTS) % SPOTS]).length;
    if (found === this.foundCount) return;
    this.foundCount = found;
    this.tell.found(found);
    // Android phones give a small tick. Others ignore it.
    if (this.grab) navigator.vibrate?.(14);
  }

  private drawPhone(): void {
    const s = track.at(this.phone.at);
    const { edge, t } = spotAtLap(frame, s.lap);
    const db = loudnessAt(profile, edge, t) - LIFT_COSTS_DB * Math.max(0, this.phone.lift);
    const loud = Math.min(1, Math.max(0, (db - 4) / 13));
    const turn = (s.turn + this.phone.lean).toFixed(2);
    const off = 2 + this.phone.lift;
    const [x, y] = [s.x + s.outX * off, s.y + s.outY * off];
    this.parts.phone.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${turn})`);
    const high = 2.5 + Math.max(0, this.phone.lift) * 0.35;
    this.parts.shadow.setAttribute('transform', `translate(${(x + high).toFixed(2)} ${(y + high * 1.5).toFixed(2)}) rotate(${turn})`);
    this.lit.style.opacity = loud.toFixed(3);
    this.bars.forEach((bar, i) => bar.setAttribute('transform', `scale(1 ${(0.12 + BARS[i] * (0.12 + loud * 0.76)).toFixed(3)})`));
    const slider = this.parts.slider();
    if (slider && this.goal === null) slider.value = String(Math.round(s.lap * Number(slider.max)));

    const size = sizeOf(db);
    if (size !== this.said) {
      this.said = size;
      this.tell.says(size);
    }
    if (this.muted || this.state !== 'shut') return;
    if (this.husher && !this.grab) return;
    if (this.recorded) this.recorded.hear(edge, t);
    else this.sound.hear(db);
    this.sound.slide(Math.abs(this.phone.speed) / 900);
  }

  private quiet(after: number): void {
    window.clearTimeout(this.husher);
    this.husher = window.setTimeout(() => {
      this.sound.hush();
      this.recorded?.hush();
    }, after);
  }

  /* What moves on its own */

  private newTag(words: string): Tag {
    this.parts.tag.style.display = '';
    this.parts.tag.querySelector('text')!.textContent = words;
    return new Tag(this.parts.tag);
  }
  private moveTag(dt: number): boolean {
    if (this.tag.gone) return false;
    const scale = TAG_WORDS_PX() / (TAG_WORDS * ((this.parts.svg.clientWidth || 1) / frame.viewWidth));
    if (this.state === 'shut') {
      const s = track.at(this.phone.at);
      const a = ((s.turn + this.phone.lean) * Math.PI) / 180;
      const far = 2 + this.phone.lift + 52;
      this.tag.move(s.x + Math.sin(a) * far, s.y - Math.cos(a) * far, scale, dt);
    } else {
      const { x, w } = PLACE.fridge;
      this.tag.move(MARGIN + ((edgeAt(this.door.angle) - 0.004 - x) / w) * frame.width, MARGIN + frame.height * 0.36, scale, dt);
    }
    return this.tag.swinging;
  }

  /** A small push now and then, until someone takes over. */
  private nudgeLater(after: number): void {
    window.clearTimeout(this.nudger);
    if (prefersStill()) return;
    this.nudger = window.setTimeout(() => {
      if (this.visible && !document.hidden) {
        if (this.state === 'open' && !this.push) this.door.speed = -1.25;
        else if (this.state === 'shut' && !this.touched && this.trip === null) this.phone.speed = 150 * (this.wayward *= -1);
        this.wake();
      }
      if (this.state !== 'shut' || !this.touched) this.nudgeLater(this.state === 'shut' ? NUDGE_EVERY_MS : 4600);
    }, after);
  }

  private wake(): void {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }
  private readonly tick = (now: number): void => {
    // The first frame can carry a time from just before the tap.
    const dt = Math.max(0.001, Math.min(0.05, (now - this.last) / 1000));
    this.last = now;
    const moved = this.state === 'shut' ? this.movePhone(dt) : this.moveDoor(dt);
    const swung = this.moveTag(dt);
    this.raf = moved || swung ? requestAnimationFrame(this.tick) : 0;
  };

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.sound.hush();
      this.recorded?.hush();
    } else this.startSound();
  }
  setVisible(visible: boolean): void {
    this.visible = visible;
    if (!visible) this.quiet(0);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.nudger);
    window.clearTimeout(this.husher);
    this.sound.stop();
    this.recorded?.stop();
    this.parts.strip.close();
  }
}
