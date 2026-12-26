import type { Kind } from '../../scan/types.ts';
import { MARGIN, type Frame } from './geometry.ts';
import { PLACE, picture } from './scene.ts';

/** The rendered room, laid so that its door, window or fridge exactly fills the frame of a drawing. */
export function Room({ kind, frame }: { kind: Kind; frame: Frame }) {
  const place = PLACE[kind];
  const width = frame.width / place.w;
  const height = frame.height / place.h;
  return (
    <image
      href={picture.room(kind)}
      x={MARGIN - place.x * width}
      y={MARGIN - place.y * height}
      width={width}
      height={height}
      preserveAspectRatio="none"
      className="room"
    />
  );
}
