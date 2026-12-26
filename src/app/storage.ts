import type { Scan } from '../scan/types.ts';

const KEY = 'hiss.scans.v1';
const KEEP = 24;

/** Scans stay in this browser. If storage is blocked they last until the page closes. */
let scans: Scan[] | undefined;

export function allScans(): Scan[] {
  if (scans) return scans;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    scans = Array.isArray(saved) ? (saved as Scan[]).filter((s) => s?.id && s.shape && Array.isArray(s.edges)) : [];
  } catch {
    scans = [];
  }
  return scans;
}

export function findScan(id: string | undefined): Scan | undefined {
  return id ? allScans().find((s) => s.id === id) : undefined;
}

export function saveScan(scan: Scan): void {
  keep([scan, ...allScans().filter((s) => s.id !== scan.id)].slice(0, KEEP));
}

export function forgetScan(id: string): void {
  keep(allScans().filter((s) => s.id !== id));
}

function keep(next: Scan[]): void {
  scans = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private browsing or a full disk: this visit still works.
  }
}
