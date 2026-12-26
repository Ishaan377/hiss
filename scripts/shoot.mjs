// Takes screenshots of the built site. node scripts/shoot.mjs <out folder> <hash> <name> [widthxheight ...] [--fold]
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const args = process.argv.slice(2);
const fullPage = !args.includes('--fold');
const [out, hash, name, ...sizes] = args.filter((a) => a !== '--fold');
const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
await Promise.all(
  (sizes.length ? sizes : ['1440x900', '390x844']).map(async (size) => {
    const [width, height] = size.split('x').map(Number);
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(url + hash);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('h1').first().waitFor();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${name}-${width}.png`, fullPage });
  }),
);
console.log(errors.length ? errors : 'no console errors');
await browser.close();
await server.close();
process.exit(0);
