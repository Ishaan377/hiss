/** Air through a crack in a light wind, in cubic metres an hour for each metre of its length. Baker, Sharples and Ward, 1987. */
export function airflow(widthMm: number, depthMm: number, bends = 0, pascal = 4): number {
  const airWeight = 1.204;
  const airDrag = 1.825e-5;
  const w = widthMm / 1000;
  const a = (12 * airDrag * (depthMm / 1000)) / w ** 3;
  const b = (airWeight * (1.5 + bends)) / (2 * w ** 2);
  return (3600 * (-a + Math.sqrt(a * a + 4 * b * pascal))) / (2 * b);
}
