// Text over a picture: measures the real pixels behind it. node tests/e2e/contrast.mjs
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const browser = await chromium.launch({ channel: 'chrome' });
const TEXT = '.stage h1, .stage p:not(.stage-found), .stage .quiet, .top a, .start h2, .start p, .start .quiet, .noise h2, .noise p, .noise figcaption, .noise .quiet, .singing h2, .singing p, .journey h3, .journey li p, .journey li .quiet';
let worst = [];
await Promise.all(
  [[1440, 900], [2560, 1200], [820, 1180], [390, 844], [320, 640]].map(async ([width, height]) => {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForLoadState('networkidle');
    for (const state of ['open', 'shut']) {
      if (state === 'shut') await page.getByRole('button', { name: 'Shut the door' }).click();
      await page.waitForTimeout(600);
      const steps = width <= 860 ? [1, 2, 3, 4].map((n) => `.journey li:nth-child(${n})`) : [];
      for (const part of ['.stage', ...steps, '.telly', '.organ', '.start']) {
        await page.locator(part).scrollIntoViewIfNeeded();
        await page.evaluate((p) => document.querySelector(p).scrollIntoView({ behavior: 'instant' }), part);
        // The camera's pictures arrive one by one. Words that are waiting their turn don't count.
        await page.waitForTimeout(part.startsWith('.journey') ? 1500 : 400);
        const boxes = await page.evaluate((t) => [...document.querySelectorAll(t)].filter((e) => e.offsetParent && !e.classList.contains('visually-hidden') && !(innerWidth <= 860 && e.closest('.journey li') && e.closest('.journey li').dataset.on !== 'true') && !(innerWidth > 860 && e.closest('.journey'))).map((e) => {
          const range = document.createRange(); range.selectNodeContents(e);
          return { text: e.textContent.slice(0, 40), rects: [...range.getClientRects()].map((r) => [r.x, r.y, r.width, r.height]) };
        }), TEXT);
        await page.addStyleTag({ content: `${TEXT} { color: transparent !important; text-decoration-color: transparent !important }` }).then((h) => h.evaluate((e) => (e.id = 'hide')));
        // Two painted frames, or the text can still be in the picture.
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 120)))));
        const picture = (await page.screenshot()).toString('base64');
        await page.evaluate(() => document.querySelector('#hide').remove());
        const found = await page.evaluate(async ([data, list]) => {
          const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode();
          const c = new OffscreenCanvas(image.width, image.height).getContext('2d'); c.drawImage(image, 0, 0);
          const lin = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
          const bright = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
          const ink = bright(241, 244, 248);
          return list.flatMap(({ text, rects }) => rects.filter(([x, y, w, h]) => w > 4 && x >= 0 && y >= 0 && x + w <= image.width && y + h <= image.height).map(([x, y, w, h]) => {
            const d = c.getImageData(x, y, w, h).data; const all = [];
            for (let i = 0; i < d.length; i += 16) all.push(bright(d[i], d[i + 1], d[i + 2]));
            all.sort((a, b) => a - b);
            return { text, ratio: (ink + 0.05) / (all[Math.floor(all.length * 0.98)] + 0.05) };
          }));
        }, [picture, boxes]);
        worst.push(...found.map((f) => ({ ...f, at: `${width} ${state} ${part}` })));
      }
    }
  }),
);
worst.sort((a, b) => a.ratio - b.ratio);
for (const w of worst.slice(0, 6)) console.log(w.ratio.toFixed(1), w.at, JSON.stringify(w.text));
console.log(`${worst.length} lines of text measured`);
await browser.close();
await server.close();
process.exit(worst[0].ratio < 4.5 ? 1 : 0);
