// Screenshots of every part of the home page, with the fridge open and shut. node scripts/look.mjs <out folder> [widthxheight ...]
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const [out, ...sizes] = process.argv.slice(2);
const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: 'chrome' });
const problems = [];
await Promise.all(
  (sizes.length ? sizes : ['1440x900', '390x844']).map(async (size) => {
    const [width, height] = size.split('x').map(Number);
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
    page.on('pageerror', (e) => problems.push(String(e)));
    page.on('requestfailed', (r) => problems.push(`${r.url()} failed`));
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(700);
    const shot = (name) => page.screenshot({ path: `${out}/${name}-${width}.png` });
    await shot('1-open');
    await page.getByRole('button', { name: 'Shut the door' }).click();
    await page.waitForTimeout(500);
    await shot('2-shutting');
    await page.waitForTimeout(5200);
    await shot('3-shut');
    const stops = ['.steps', '.steps li:nth-child(1)', '.steps li:nth-child(2)', '.steps li:nth-child(3)', '.steps li:nth-child(4)', '.noise', '.real', '.seal', '.why', '.proof', '.careful', '.start'];
    for (const [i, stop] of stops.entries()) {
      await page.evaluate((s) => {
        const el = document.querySelector(s);
        const middle = s.includes('li') && innerWidth > 860;
        document.documentElement.style.scrollBehavior = 'auto';
        el.scrollIntoView({ block: middle ? 'center' : 'start' });
      }, stop);
      await page.waitForTimeout(950);
      await shot(`${String.fromCharCode(97 + i)}`);
    }
    const spill = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (spill > 0) problems.push(`${width}: page is ${spill}px too wide`);
  }),
);
console.log(problems.length ? problems : 'no problems');
await browser.close();
await server.close();
process.exit(0);
