const DECIDES_AFTER_PX = 6;

/**
 * Keeps a finger's drag for the fridge instead of the page's scroll. CSS has touch-action for this, but browsers
 * disagree about whether it counts for shapes inside a drawing, so it is asked for here as well.
 *
 * On the seam every movement is ours. On the open door only sideways ones are, so a finger can still scroll past.
 */
export function keepTouches(drawing: SVGSVGElement): () => void {
  let from: { x: number; y: number } | null = null;
  let ours = false;
  const start = (event: TouchEvent) => {
    const what = (event.target as Element).classList;
    ours = what.contains('stage-grab');
    from = what.contains('stage-push') && event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
  };
  const move = (event: TouchEvent) => {
    if (from) {
      const [x, y] = [Math.abs(event.touches[0].clientX - from.x), Math.abs(event.touches[0].clientY - from.y)];
      if (Math.max(x, y) < DECIDES_AFTER_PX) return;
      ours = x > y;
      from = null;
    }
    if (ours && event.cancelable) event.preventDefault();
  };
  drawing.addEventListener('touchstart', start, { passive: true });
  drawing.addEventListener('touchmove', move, { passive: false });
  return () => {
    drawing.removeEventListener('touchstart', start);
    drawing.removeEventListener('touchmove', move);
  };
}
