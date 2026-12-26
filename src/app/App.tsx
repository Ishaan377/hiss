import { lazy, Suspense, useEffect, useRef } from 'react';
import { Home } from './home/Home.tsx';
import { Play } from './play/Play.tsx';
import { parseRoute, useHash, type Route } from './router.ts';

const ScanFlow = lazy(() => import('./scan/ScanFlow.tsx').then((m) => ({ default: m.ScanFlow })));
const Result = lazy(() => import('./result/Result.tsx').then((m) => ({ default: m.Result })));
const Lab = lazy(() => import('./lab/Lab.tsx').then((m) => ({ default: m.Lab })));

const TITLES: Record<Route['page'], string> = {
  home: 'Hiss: find the leaks in your home with sound',
  hiss: 'Hissing | Hiss',
  scan: 'Check for leaks | Hiss',
  result: 'Leak map | Hiss',
  lab: 'Lab | Hiss',
};

export function App() {
  const hash = useHash();
  const route = parseRoute(hash);
  const first = useRef(true);

  useEffect(() => {
    document.title = TITLES[route.page];
    if (first.current) first.current = false;
    else {
      window.scrollTo(0, 0);
      document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    }
  }, [hash, route.page]);

  return <Suspense fallback={<div className="waiting" />}>{show(route)}</Suspense>;
}

function show(route: Route) {
  if (route.page === 'hiss') return <Play />;
  if (route.page === 'scan') return <ScanFlow key={route.beforeId ?? 'new'} beforeId={route.beforeId} />;
  if (route.page === 'result') return <Result key={route.id} id={route.id} />;
  if (route.page === 'lab') return <Lab />;
  return <Home />;
}
