// Checks that the home page really gets louder at a gap, by measuring what it plays. node tests/e2e/listen.mjs
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => {
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode) {
      this.context.tap ??= new AnalyserNode(this.context, { fftSize: 8192 });
      window.tap = this.context.tap;
      connect.call(this, window.tap);
    }
    return connect.call(this, to, ...rest);
  };
});
await page.goto(server.resolvedUrls.local[0]);
await page.getByRole('button', { name: 'Shut the door' }).click();
const slider = page.locator('.stage-slide input');
await slider.waitFor();
const places = await slider.evaluate((e) => Number(e.max));
const loudness = () =>
  page.evaluate(() => {
    const d = new Float32Array(8192);
    window.tap?.getFloatTimeDomainData(d);
    return 20 * Math.log10(Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length) + 1e-9);
  });
const heard = { Sealed: [], gap: [] };
await slider.focus();
await page.waitForTimeout(1200);
for (let i = 0; i < 24; i++) {
  await slider.fill(String(Math.round((i / 24) * places)));
  await page.waitForTimeout(260);
  const says = await page.locator('.stage-says').innerText();
  heard[says === 'Sealed here' ? 'Sealed' : 'gap'].push(await loudness());
}
const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;
const difference = mean(heard.gap) - mean(heard.Sealed);
console.log(`sealed ${mean(heard.Sealed).toFixed(1)} dB (${heard.Sealed.length}), at gaps ${mean(heard.gap).toFixed(1)} dB (${heard.gap.length}), difference ${difference.toFixed(1)} dB`, errors);
await browser.close();
await server.close();
process.exit(difference > 5 && !errors.length ? 0 : 1);
