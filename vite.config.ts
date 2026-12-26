import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import basicSsl from '@vitejs/plugin-basic-ssl';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Writes a small service worker that keeps the whole site on the phone, so it works in a cellar. */
function worksOffline(): Plugin {
  return {
    name: 'works-offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const ours = readdirSync('public', { recursive: true, encoding: 'utf8' })
        .map((f) => f.replaceAll('\\', '/'))
        .filter((f) => statSync(`public/${f}`).isFile());
      const files = ['./', ...Object.keys(bundle), ...ours]
        .filter((f) => !/\.(html|woff|map)$|share\.png$/.test(f))
        // Long strips of pictures are kept as they are seen, not fetched ahead: a phone may be paying for them. One of each stands in.
        .filter((f) => !/pictures\/(journey|journey-tall|hole|swing)\//.test(f) || /journey\/005|journey-tall\/004|hole\/08/.test(f))
        .map((f) => (f === './' ? f : `./${f}`));
      // Built files carry a hash in their name. Ours don't, so what is in them has to count too.
      const hash = createHash('sha256').update(files.join());
      for (const f of ours) hash.update(readFileSync(`public/${f}`));
      const version = hash.digest('hex').slice(0, 10);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const CACHE = 'hiss-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) =>
  e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Pages come from the network when there is one, so an update shows up straight away.
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('./')));
  else e.respondWith(caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit ?? fetch(e.request).then((answer) => {
    if (answer.ok && e.request.url.includes('/pictures/')) { const copy = answer.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return answer;
  }).catch((error) => {
    // Offline, a strip simply has fewer pictures in it.
    if (e.request.url.includes('/pictures/')) return new Response(null, { status: 204 });
    throw error;
  })));
});
`,
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  // `npm run phone` serves over https, because phones only share their microphone with secure pages.
  plugins: [react(), worksOffline(), mode === 'phone' && basicSsl()],
  build: { target: 'es2022', sourcemap: false },
  test: { include: ['tests/*.test.ts'], environment: 'node', testTimeout: 30_000 },
}));
