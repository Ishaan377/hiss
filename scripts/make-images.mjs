// Draws the app icons and the picture shown when someone shares the link. Needs a build first.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const browser = await chromium.launch({ channel: 'chrome' });
const icon = readFileSync('public/icon.svg', 'utf8').replace('rx="30"', 'rx="0"');
for (const size of [180, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px}</style>${icon}`);
  await page.screenshot({ path: `public/icon-${size}.png` });
}
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
await page.goto(server.resolvedUrls.local[0]);
await page.addStyleTag({
  content: `.top nav,.stage p,.stage-controls{display:none!important}.stage{--tall:470px!important;--thing-at:69%!important;--thing-top:60px!important;grid-template-rows:1fr!important;padding:60px 0 0!important}
  .stage h1{font-size:92px!important;max-width:560px!important}`,
});
await page.evaluate(() => document.fonts.ready);
await page.waitForLoadState('networkidle');
await page.waitForTimeout(400);
await page.screenshot({ path: 'public/share.png' });
await browser.close();
await server.close();
process.exit(0);
