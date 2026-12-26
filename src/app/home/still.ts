/** People who asked their device for less movement get the end of every movement, without the travel. */
export const prefersStill = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isSmall = (): boolean => window.matchMedia('(max-width: 860px)').matches;
