/**
 * A strip of pictures that can be stopped anywhere, forwards or backwards.
 *
 * The files are fetched roughly first, then filled in, so it can be scrubbed long before all of it has arrived. Only the
 * pictures near the current one are unpacked, because an unpacked picture is a hundred times the size of its file.
 */
export class FrameStrip {
  private readonly files: (Blob | null)[];
  private readonly open = new Map<number, ImageBitmap>();
  private readonly opening = new Set<number>();
  private wanted = 0;
  private drawn = -1;
  private started = false;
  private closed = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly url: (i: number) => string,
    readonly count: number,
    private readonly keep = 28,
    private readonly ready?: () => void,
  ) {
    this.files = Array<Blob | null>(count).fill(null);
  }

  /** Starts fetching: the ends, the middle, the quarters, and so on. */
  load(): void {
    if (this.started) return;
    this.started = true;
    const order: number[] = [];
    const seen = new Set<number>();
    for (let step = this.count - 1; step >= 1; step = Math.floor(step / 2)) {
      for (let i = 0; i < this.count; i += step) if (!seen.has(i)) order.push(i) && seen.add(i);
      if (step === 1) break;
    }
    for (let i = 0; i < this.count; i++) if (!seen.has(i)) order.push(i);
    let next = 0;
    let arrived = 0;
    const worker = async () => {
      while (next < order.length && !this.closed) {
        const i = order[next++];
        try {
          const answer = await fetch(this.url(i));
          if (answer.status === 200) this.files[i] = await answer.blob();
        } catch {
          // A missing picture is only a gap in the strip. Its neighbour is shown instead.
        }
        if (++arrived === Math.min(9, order.length)) this.ready?.();
        if (Math.abs(i - this.wanted) <= 3) this.show(this.wanted);
      }
    };
    for (let k = 0; k < 6; k++) void worker();
  }

  get loaded(): number {
    return this.files.filter(Boolean).length / this.count;
  }

  show(at: number): void {
    this.wanted = Math.min(this.count - 1, Math.max(0, Math.round(at)));
    this.paint();
    // Unpack outwards from here, nearest first.
    const reach = Math.floor(this.keep / 2);
    for (let d = 0; d <= reach && this.opening.size < 4; d++) for (const i of d ? [this.wanted + d, this.wanted - d] : [this.wanted]) this.unpack(i);
    for (const [i, picture] of this.open) {
      if (Math.abs(i - this.wanted) <= reach) continue;
      picture.close();
      this.open.delete(i);
    }
  }

  private unpack(i: number): void {
    const file = this.files[i];
    if (!file || this.open.has(i) || this.opening.has(i)) return;
    this.opening.add(i);
    createImageBitmap(file).then(
      (picture) => {
        this.opening.delete(i);
        if (this.closed || Math.abs(i - this.wanted) > this.keep) return picture.close();
        this.open.set(i, picture);
        if (Math.abs(i - this.wanted) < Math.abs(this.drawn - this.wanted) || this.drawn < 0) this.paint();
        this.show(this.wanted);
      },
      () => this.opening.delete(i),
    );
  }

  private paint(): void {
    let best = -1;
    for (const i of this.open.keys()) if (best < 0 || Math.abs(i - this.wanted) < Math.abs(best - this.wanted)) best = i;
    if (best < 0 || best === this.drawn) return;
    const picture = this.open.get(best)!;
    if (this.canvas.width !== picture.width || this.canvas.height !== picture.height) [this.canvas.width, this.canvas.height] = [picture.width, picture.height];
    this.canvas.getContext('2d')!.drawImage(picture, 0, 0);
    this.drawn = best;
    this.canvas.dataset.on = 'true';
  }

  /** Draws whatever is asked for next even if it was the last thing drawn. */
  forget(): void {
    this.drawn = -1;
  }

  close(): void {
    this.closed = true;
    for (const picture of this.open.values()) picture.close();
    this.open.clear();
  }
}
