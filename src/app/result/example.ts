import scan from '../../data/example.json';
import type { Scan } from '../../scan/types.ts';

/** The finished map anyone can look at without two phones. A simulated window, and marked as one. Made by research/make_example.py. */
export const exampleScan = scan as unknown as Scan;
