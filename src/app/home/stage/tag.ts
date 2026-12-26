/** A shop tag on a string. It swings with whatever it is tied to, and drops off once it has done its job. */
const STRING = 34;
const SWINGS_AT = 6.4;
const DAMPED = 0.9;
const GRAVITY = 1500;
const STEP_S = 1 / 120;

export class Tag {
  private x = 0;
  private y = 0;
  private speedX = 0;
  private speedY = 0;
  private angle = 0.12;
  private spin = 0;
  private falling: { x: number; y: number; speedX: number; speedY: number; for: number } | null = null;
  private placed = false;
  gone = false;

  constructor(private readonly element: SVGGElement) {}

  drop(): void {
    this.falling ??= { x: this.x, y: this.y, speedX: this.speedX * 0.3, speedY: -120, for: 0 };
  }

  /** Moves it on. `scale` keeps the words the same size on every screen. */
  move(x: number, y: number, scale: number, seconds: number): void {
    if (this.gone) return;
    const dt = Math.max(1e-3, Math.min(0.05, seconds));
    if (this.falling) {
      const f = this.falling;
      f.for += dt;
      f.speedY += GRAVITY * dt;
      f.x += f.speedX * dt;
      f.y += f.speedY * dt;
      this.angle += this.spin * dt + 1.1 * dt;
      this.draw(f.x, f.y, scale, Math.max(0, 1 - f.for / 0.5));
      if (f.for > 0.55) {
        this.gone = true;
        this.element.style.display = 'none';
      }
      return;
    }
    const [vx, vy] = this.placed ? [(x - this.x) / dt, (y - this.y) / dt] : [0, 0];
    const [ax, ay] = this.placed ? [(vx - this.speedX) / dt, (vy - this.speedY) / dt] : [0, 0];
    for (let left = dt; left > 1e-6; left -= STEP_S) {
      const h = Math.min(STEP_S, left);
      const push = (Math.max(-9000, Math.min(9000, ax)) * Math.cos(this.angle) + Math.max(-9000, Math.min(9000, ay)) * Math.sin(this.angle)) / (STRING * 2.4);
      this.spin += (-(SWINGS_AT ** 2) * Math.sin(this.angle) - 2 * 0.07 * SWINGS_AT * DAMPED * this.spin + push) * h;
      this.angle += this.spin * h;
    }
    if (Math.abs(this.angle) > 1.3) [this.angle, this.spin] = [Math.sign(this.angle) * 1.3, -this.spin * 0.3];
    [this.x, this.y, this.speedX, this.speedY, this.placed] = [x, y, vx, vy, true];
    this.draw(x, y, scale, 1);
  }

  /** Whether it still has some swing left to draw. */
  get swinging(): boolean {
    return !this.gone && (this.falling !== null || Math.abs(this.angle) > 0.004 || Math.abs(this.spin) > 0.02);
  }

  private draw(x: number, y: number, scale: number, seen: number): void {
    this.element.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${((-this.angle * 180) / Math.PI).toFixed(2)}) scale(${scale.toFixed(3)})`);
    this.element.style.opacity = seen.toFixed(2);
  }
}
