// node film/render.mjs <out.mp4>              the whole film, with out/film/sound.wav
// node film/render.mjs <out.jpg> 3 12.5 ...   single moments, for checking
// FPS=10 SCALE=0.5 node film/render.mjs …     a quick draft
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { rmSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const [out, ...moments] = process.argv.slice(2);
const FPS = Number(process.env.FPS ?? 30);
const SCALE = Number(process.env.SCALE ?? 1);
const PAGES = Number(process.env.PAGES ?? 4);
const server = await createServer({ server: { port: 0, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const url = `${server.resolvedUrls.local[0]}film/index.html`;
const browser = await chromium.launch({ channel: 'chrome', args: ['--force-color-profile=srgb'] });
const open = async () => {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: SCALE });
  page.on('pageerror', (e) => console.log('PAGE', e.message.slice(0, 300)));
  page.on('console', (m) => m.type() === 'error' && console.log('PAGE', m.text().slice(0, 200)));
  await page.goto(url);
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 60_000 });
  const cdp = await page.context().newCDPSession(page);
  const shot = async (t) => {
    await page.evaluate((at) => window.seek(at), t);
    return Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 94, optimizeForSpeed: true })).data, 'base64');
  };
  return { page, shot };
};
const first = await open();
if (moments.length) for (const m of moments) writeFileSync(out.replace('.jpg', `-${m}.jpg`), await first.shot(Number(m)));
else {
  const total = Math.round((await first.page.evaluate(() => window.length_)) * FPS);
  const each = Math.ceil(total / PAGES);
  const began = Date.now();
  const parts = await Promise.all(
    Array.from({ length: PAGES }, async (_, k) => {
      const { shot } = k ? await open() : first;
      const file = `${out}.${k}.mp4`;
      const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '12', '-pix_fmt', 'yuv420p', file], { stdio: ['pipe', 'inherit', 'inherit'] });
      for (let i = k * each; i < Math.min(total, (k + 1) * each); i++) if (!ff.stdin.write(await shot(i / FPS))) await once(ff.stdin, 'drain');
      ff.stdin.end();
      await once(ff, 'close');
      return file;
    }),
  );
  writeFileSync(`${out}.txt`, parts.map((f) => `file '${f.replaceAll('\\', '/').split('/').at(-1)}'`).join('\n'));
  const join = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${out}.txt`, '-i', 'out/film/sound.wav', '-c:v', 'libx264', '-preset', process.env.FPS ? 'veryfast' : 'slow', '-crf', process.env.CRF ?? '20', '-maxrate', process.env.MOST ?? '9M', '-bufsize', '18M', '-pix_fmt', 'yuv420p', '-g', '60', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-shortest', '-movflags', '+faststart', out], { stdio: 'inherit' });
  await once(join, 'close');
  for (const f of [...parts, `${out}.txt`]) rmSync(f, { force: true });
  console.log(`${total} pictures in ${Math.round((Date.now() - began) / 1000)} s`);
}
await browser.close();
await server.close();
process.exit(0);
