// Films the real app doing a real scan of a virtual window, for the phone in the demo film. Needs a build first.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { EDGES, USUAL_SIZE } from '../src/scan/types.ts';
import { along, loops, SOLID } from '../tests/e2e/virtual.mjs';

const OUT = 'out/film/app';
mkdirSync(OUT, { recursive: true });
const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const setup = { hiss: loops(), room: 0.004, far: 0.5, solid: SOLID };
await page.addInitScript(`window.__world = ${JSON.stringify(setup)};${readFileSync('tests/e2e/world.js', 'utf8')}`);
const base = server.resolvedUrls.local[0];
const button = (name) => page.getByRole('button', { name });
const shot = (name) => page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 92 });
await page.goto(`${base}#/hiss`);
await button('Start hissing').click();
await page.waitForTimeout(700);
await shot('hissing');
await page.goto(`${base}#/scan`);
await button('Window').click();
await button('Check the window').click();
await button(/start listening/i).click();
await page.getByRole('heading', { name: 'There it is.' }).waitFor();
await button('Next').click();
await button(/in place/).click();
await page.locator('.edges').waitFor({ timeout: 8000 });
const shape = USUAL_SIZE.window;
const gaps = [{ edge: 'top', fromCm: 12, toCm: 58, widthMm: 2.4 }, { edge: 'right', fromCm: 70, toCm: 120, widthMm: 4 }, { edge: 'bottom', fromCm: 0, toCm: 34, widthMm: 4.5 }, { edge: 'left', fromCm: 30, toCm: 52, widthMm: 1.4 }];
const marks = [];
for (const edge of EDGES) {
  const seconds = 4.5;
  const box = await page.locator('.hold').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.evaluate(([s, t]) => window.__door.slide(s, t), [along(shape, edge, gaps), seconds]);
  const began = Date.now();
  while (Date.now() - began < seconds * 1000 - 60) {
    const at = (Date.now() - began) / 1000;
    const name = `slide-${edge}-${String(marks.filter((m) => m.edge === edge).length).padStart(3, '0')}`;
    await shot(name);
    marks.push({ edge, at, name });
  }
  await page.mouse.up();
  await page.waitForTimeout(250);
}
await page.locator('.leaks li').first().waitFor();
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/result.jpg`, type: 'jpeg', quality: 92, fullPage: true });
writeFileSync(`${OUT}/marks.json`, JSON.stringify(marks));
console.log(marks.length, 'pictures', await page.locator('h1').innerText(), await page.evaluate(() => document.documentElement.scrollHeight));
await browser.close();
await server.close();
process.exit(0);
