import { useSyncExternalStore } from 'react';

export type Route =
  | { page: 'home' }
  | { page: 'hiss' }
  | { page: 'scan'; beforeId?: string }
  | { page: 'result'; id: string }
  | { page: 'lab' };

/** Addresses live after the # so the site works from any plain file host. */
export const paths = {
  home: '#/',
  hiss: '#/hiss',
  scan: '#/scan',
  scanAgain: (id: string) => `#/scan/${id}`,
  result: (id: string) => `#/result/${id}`,
  lab: '#/lab',
};

export function parseRoute(hash: string): Route {
  const [page, id] = hash.replace(/^#\/?/, '').split('/');
  if (page === 'hiss') return { page: 'hiss' };
  if (page === 'scan') return id ? { page: 'scan', beforeId: id } : { page: 'scan' };
  if (page === 'result' && id) return { page: 'result', id };
  if (page === 'lab') return { page: 'lab' };
  return { page: 'home' };
}

const subscribe = (changed: () => void) => {
  window.addEventListener('hashchange', changed);
  return () => window.removeEventListener('hashchange', changed);
};

export function useHash(): string {
  return useSyncExternalStore(subscribe, () => window.location.hash);
}

export function go(path: string): void {
  window.location.hash = path;
}

/** Full address of a page, for a QR code or another phone. */
export function linkTo(path: string): string {
  return window.location.href.split('#')[0] + path;
}
