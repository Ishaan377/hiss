/** Only one part of the page makes sound at a time. Whoever starts, the last one stops. */
let playing: (() => void) | null = null;

export function goSolo(stop: () => void): void {
  if (playing && playing !== stop) playing();
  playing = stop;
}
export function leaveSolo(stop: () => void): void {
  if (playing === stop) playing = null;
}
