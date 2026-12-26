// Drives the built site in Chrome with a virtual door. node tests/e2e/run.mjs [name ...]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { EDGES, USUAL_SIZE } from '../../src/scan/types.ts';
import { simulateScan } from '../../src/sim/door.ts';
import { along, loops, SOLID } from './virtual.mjs';

const OUT = 'tests/e2e/out';
mkdirSync(OUT, { recursive: true });
const hiss = loops();
const world = readFileSync('tests/e2e/world.js', 'utf8');
const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const only = process.argv.slice(2);

function check(ok, message) {
  if (!ok) throw new Error(message);
}

async function person(options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const setup = { hiss, room: 0.012, far: 0.5, solid: SOLID, ...options };
  await page.addInitScript(`window.__world = ${JSON.stringify(setup)};${world}`);
  await page.goto(base);
  return { page, errors, context };
}

const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const button = (page, name) => page.getByRole('button', { name });
const heading = (page) => page.locator('h1').innerText();

async function upToEdges(page, kind) {
  await page.getByRole('button', { name: kind, exact: true }).click();
  await button(page, `Check the ${kind.toLowerCase()}`).click();
  await listen(page);
}

async function listen(page) {
  await button(page, /start listening/i).click();
  await page.getByRole('heading', { name: 'There it is.' }).waitFor({ timeout: 6000 });
  await button(page, 'Next').click();
  await button(page, /in place/).click();
  await page.locator('.edges').waitFor({ timeout: 8000 });
}

async function slideEdge(page, shape, edge, gaps, seconds, picture) {
  const shares = along(shape, edge, gaps);
  const box = await page.locator('.hold').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.evaluate(([s, t]) => window.__door.slide(s, t), [shares, seconds]);
  if (picture) {
    await page.waitForTimeout(seconds * 1000 * picture.at);
    await shot(page, picture.name);
    await page.waitForTimeout(seconds * 1000 * (1 - picture.at));
  } else await page.waitForTimeout(seconds * 1000);
  await page.mouse.up();
}

const scenarios = {
  async 'a full scan'() {
    const { page, errors } = await person();
    const shape = USUAL_SIZE.door;
    const gaps = [
      { edge: 'right', fromCm: 90, toCm: 120, widthMm: 2 },
      { edge: 'bottom', fromCm: 15, toCm: 65, widthMm: 5 },
    ];
    await page.getByRole('link', { name: 'Find a leak' }).first().click();
    await button(page, 'Door').waitFor();
    await upToEdges(page, 'Door');
    await shot(page, 'scan-2-edges');
    for (const [i, edge] of EDGES.entries()) {
      await slideEdge(page, shape, edge, gaps, i % 2 ? 4 : 2.6, edge === 'right' ? { at: 0.52, name: 'scan-3-sliding' } : undefined);
    }
    await page.locator('.leaks li').first().waitFor({ timeout: 5000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/scan-4-result.png`, fullPage: true });
    if (process.env.KEEP) writeFileSync('out/virtual.json', await page.evaluate(() => localStorage.getItem('hiss.scans.v1')));
    const found = await page.locator('.leaks h2').allInnerTexts();
    check((await heading(page)) === 'Two leaks.', `expected two leaks, got "${await heading(page)}" ${found}`);
    check(/^Bottom edge, (20|25|30) to (70|75|80) cm from the left$/.test(found[0]), `worst leak misplaced: ${found[0]}`);
    check(/^Right side, (75|80|85|90) to (110|115|120) cm up$/.test(found[1]), `second leak misplaced: ${found[1]}`);

    return errors;
  },

  async 'the second scan, after sealing'() {
    const { page, errors } = await person();
    const shape = USUAL_SIZE.door;
    const leaky = simulateScan(shape, [{ edge: 'bottom', fromCm: 15, toCm: 65, widthMm: 5 }], { seed: 1 });
    await page.evaluate((scan) => localStorage.setItem('hiss.scans.v1', JSON.stringify([scan])), leaky);
    await page.goto(`${base}?fresh#/result/${leaky.id}`);
    await button(page, /Check again/).click();
    await page.getByRole('heading', { name: /^Same again/ }).waitFor({ timeout: 3000 });
    await listen(page);
    for (const [i, edge] of EDGES.entries()) await slideEdge(page, shape, edge, [], i % 2 ? 3.4 : 2.2);
    await page.locator('.change').waitFor({ timeout: 5000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/scan-5-after.png`, fullPage: true });
    check((await heading(page)) === 'Sealed tight.', `expected sealed, got ${await heading(page)}`);
    const change = await page.locator('.change').innerText();
    check(/Nearly all of it is gone|9\d% less hiss/.test(change), `expected a big drop: ${change}`);
    return errors;
  },

  async 'microphone refused'() {
    const { page, errors } = await person({ refuse: true });
    await page.goto(`${base}#/scan`);
    await button(page, 'Fridge').click();
    await button(page, 'Check the fridge').click();
    await button(page, /start listening/i).click();
    await page.getByRole('heading', { name: 'Hiss needs to hear.' }).waitFor({ timeout: 3000 });
    await shot(page, 'mic-refused');
    check(await button(page, 'Try again').isVisible(), 'there should be a way to try again');
    return errors;
  },

  async 'the other phone is not hissing'() {
    const { page, errors } = await person({ far: 0 });
    await page.goto(`${base}#/scan`);
    await button(page, 'Window').click();
    await button(page, 'Check the window').click();
    await button(page, /start listening/i).click();
    await page.waitForTimeout(2500);
    check((await heading(page)) === 'Listening for the hiss.', 'must not claim to hear anything');
    await button(page, 'Carry on anyway').waitFor({ timeout: 8000 });
    await shot(page, 'not-hissing');
    await button(page, 'Carry on anyway').click();
    await button(page, /in place/).click();
    await page.locator('.edges').waitFor({ timeout: 8000 });
    for (const edge of EDGES) await slideEdge(page, USUAL_SIZE.window, edge, [], 1.7);
    await page.getByRole('heading', { name: 'We never really heard the hiss.' }).waitFor({ timeout: 4000 });
    await shot(page, 'never-heard');
    return errors;
  },

  async 'slips, skips, keyboard and tapping'() {
    const { page, errors } = await person();
    await page.goto(`${base}#/scan`);
    await upToEdges(page, 'Fridge');
    const hold = page.locator('.hold');
    const box = await hold.boundingBox();
    await page.mouse.move(box.x + 50, box.y + 40);
    await page.mouse.down();
    await page.waitForTimeout(250);
    await page.mouse.up();
    check((await page.locator('.edges p').innerText()).startsWith('That was too quick'), 'a slip should be caught');
    check((await heading(page)) === 'Along the top.', 'a slip should not move on');
    await shot(page, 'too-quick');

    await hold.focus();
    await page.keyboard.down('Space');
    await page.waitForTimeout(1600);
    await page.keyboard.up('Space');
    check((await heading(page)) === 'Down the right side.', `holding space should scan an edge, got ${await heading(page)}`);

    await button(page, 'Tap instead of holding').click();
    await hold.click();
    await page.waitForTimeout(1600);
    await hold.click();
    check((await heading(page)) === 'Along the bottom.', 'tapping twice should scan an edge');

    await button(page, 'I can’t reach this one').click();
    await button(page, 'I can’t reach this one').click();
    await page.locator('.result h1').waitFor();
    check((await heading(page)) === 'No gaps where you checked.', `got ${await heading(page)}`);
    check((await page.locator('.result-words').innerText()).includes('You skipped the bottom and the left side'), 'skipped edges must be named');
    return errors;
  },

  async 'the fridge on the home page: shut it, drag the phone, open it again'() {
    const { page, errors } = await person();
    check((await heading(page)) === 'Put your phone in the fridge.', 'should start open');
    // Straight away, before the pictures of the door have loaded, then again once they have.
    for (const wait of [0, 2500]) {
      await page.waitForTimeout(wait);
      await button(page, 'Shut the door').click();
      await page.getByRole('heading', { name: 'Now hear where it gets out.' }).waitFor({ timeout: 4000 });
      await page.waitForTimeout(700);
      const box = await page.locator('.stage-map').boundingBox();
      const to = (x, y, steps = 8) => page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps });
      const says = (want) => page.waitForFunction((w) => new RegExp(w).test(document.querySelector('.stage-says').textContent), want, { timeout: 4000 });
      await to(0.5, 0.06, 1);
      await page.mouse.down();
      await to(0.55, 0.06);
      await page.waitForTimeout(900);
      await says('Sealed here');
      await to(0.93, 0.3);
      await to(0.93, 0.8);
      await says('gap here');
      await page.mouse.up();
      await page.waitForTimeout(1200);
      const place = () => page.locator('.stage .phone').getAttribute('transform');
      const left = await place();
      await page.waitForTimeout(400);
      check((await place()) === left, 'the phone should come to rest where it was left');
      await button(page, 'Open the door').click();
      check((await heading(page)) === 'Put your phone in the fridge.', 'should open again');
      await page.waitForFunction(() => document.querySelector('.stage').dataset.door === 'open', null, { timeout: 5000 });
    }
    return errors;
  },

  async 'the fridge by hand: push the door, throw the phone, use the keyboard'() {
    const { page, errors } = await person();
    await page.waitForTimeout(2500);
    const push = await page.locator('.stage-push').boundingBox();
    const y = push.y + push.height / 2;
    const pushTo = async (share) => {
      await page.mouse.move(push.x + push.width * 0.93, y);
      await page.mouse.down();
      await page.mouse.move(push.x + push.width * share, y, { steps: 12 });
      await page.waitForTimeout(80);
      await page.mouse.up();
    };
    await pushTo(0.88);
    await page.waitForTimeout(1500);
    check((await page.locator('.stage').getAttribute('data-door')) !== 'shut', 'a nudge should not shut it');
    await pushTo(0.35);
    await page.waitForFunction(() => document.querySelector('.stage').dataset.door === 'shut', null, { timeout: 4000 });

    // Where the phone is at every frame, to be sure it never jumps, whatever the hand does.
    await page.evaluate(() => {
      const phone = document.querySelector('.stage .phone');
      window.__path = [];
      const look = () => {
        const [x, y, turn] = phone.getAttribute('transform').match(/-?[\d.]+/g).map(Number);
        window.__path.push([performance.now(), x, y, turn]);
        requestAnimationFrame(look);
      };
      look();
    });
    const box = await page.locator('.stage-map').boundingBox();
    const at = (x, yy) => [box.x + box.width * x, box.y + box.height * yy];
    await page.mouse.move(...at(0.93, 0.3));
    await page.mouse.down();
    await page.mouse.move(...at(0.07, 0.6));
    await page.waitForTimeout(700);
    await page.mouse.move(...at(0.5, 0.04), { steps: 3 });
    await page.waitForTimeout(500);
    await page.mouse.move(...at(0.75, 0.04), { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(900);
    const { fastest, spin } = await page.evaluate(() => {
      let [fastest, spin] = [0, 0];
      for (let i = 1; i < window.__path.length; i++) {
        const [a, b] = [window.__path[i - 1], window.__path[i]];
        const s = Math.max(0.012, (b[0] - a[0]) / 1000);
        fastest = Math.max(fastest, Math.hypot(b[1] - a[1], b[2] - a[2]) / s);
        spin = Math.max(spin, (Math.abs(((b[3] - a[3] + 540) % 360) - 180)) / s);
      }
      return { fastest, spin };
    });
    // The door is 928 units round. Nothing may cross it faster than the phone's own top speed, give or take a late frame.
    check(fastest < 2600, `the phone jumped: ${Math.round(fastest)} units a second`);
    check(spin < 2600, `the phone snapped round a corner: ${Math.round(spin)} degrees a second`);

    const slider = page.getByRole('slider', { name: 'Slide the phone round the door' });
    await slider.focus();
    const before = await page.locator('.stage .phone').getAttribute('transform');
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(600);
    check((await page.locator('.stage .phone').getAttribute('transform')) !== before, 'the arrow keys should move the phone');
    return errors;
  },

  async 'the fridge with a finger: take the phone where it rests, on small phones too'() {
    const all = [];
    for (const [width, height] of [[390, 780], [360, 640], [320, 568]]) {
      const { page, errors, context } = await person();
      all.push(errors);
      await page.setViewportSize({ width, height });
      const cdp = await context.newCDPSession(page);
      const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      await page.waitForTimeout(2200);
      // Push the door shut, the way a thumb does: sideways, and a little crooked.
      const door = await page.locator('.stage-push').boundingBox();
      const edge = [door.x + Math.min(door.width * 0.93, width - 12 - door.x), door.y + door.height * 0.5];
      await touch('touchStart', ...edge);
      for (let k = 1; k <= 12; k++) {
        await touch('touchMove', edge[0] - (door.width * 0.55 * k) / 12, edge[1] + k * 2);
        await page.waitForTimeout(16);
      }
      await touch('touchEnd');
      await page.waitForFunction(() => document.querySelector('.stage').dataset.door === 'shut', null, { timeout: 5000 }).catch(() => {
        throw new Error(`a finger could not push the door shut at ${width} by ${height}`);
      });
      await page.waitForFunction(() => /2 of 3/.test(document.querySelector('.stage-found')?.textContent ?? ''), null, { timeout: 9000 });
      await page.waitForTimeout(700);
      const box = await page.locator('.stage-map').boundingBox();
      const at = ([x, y]) => [box.x + box.width * x, box.y + box.height * y];
      const way = [[0.75, 0.93], [0.3, 0.93], [0.08, 0.88], [0.07, 0.6], [0.07, 0.35]];
      await touch('touchStart', ...at(way[0]));
      for (let i = 1; i < way.length; i++) {
        for (let k = 1; k <= 8; k++) {
          await touch('touchMove', ...at([0, 1].map((n) => way[i - 1][n] + ((way[i][n] - way[i - 1][n]) * k) / 8)));
          await page.waitForTimeout(24);
        }
      }
      await page.waitForFunction(() => /All found/.test(document.querySelector('.stage-found').textContent), null, { timeout: 4000 }).catch(() => {
        throw new Error(`a finger could not take the phone round at ${width} by ${height}`);
      });
      await touch('touchEnd');
      check((await page.evaluate(() => scrollY)) < 30, 'the page should not scroll while the phone is being dragged');
      // Anywhere else a finger still scrolls the page.
      const [x, y] = [width / 2, box.y + box.height / 2];
      await touch('touchStart', x, y);
      for (let k = 1; k <= 10; k++) await touch('touchMove', x, y - k * 18);
      await touch('touchEnd');
      await page.waitForTimeout(400);
      check((await page.evaluate(() => scrollY)) > 60, `a finger on the middle of the fridge should scroll the page at ${width} by ${height}`);
      await context.close();
    }
    return all.flat();
  },

  async 'everything else you can play with on the home page'() {
    const { page, errors } = await person();
    const near = async (selector) => {
      await page.locator(selector).first().scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
    };
    const set = (selector, value) =>
      page.locator(selector).first().evaluate((e, v) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v);
        e.dispatchEvent(new Event('input', { bubbles: true }));
      }, value);

    await near('.hole-says');
    const small = await page.locator('.hole-says b').innerText();
    await set('.hole-slider input', 23);
    check(small !== (await page.locator('.hole-says b').innerText()), 'the hole should grow');
    check((await page.locator('.hole-says b').innerText()) === '17 by 17 cm', 'a 5 mm gap round a door is a hole 17 cm across');

    await near('.telly-says');
    await set('.telly-knob input', 8);
    await page.waitForTimeout(2500);
    const loud = await page.locator('.telly-says b').innerText();
    check(/^Off by [0-2]\.\d dB\.$/.test(loud), `the television should not move the reading, got "${loud}"`);
    await button(page, 'Stop the hiss').click();
    await page.getByText('No hiss.').waitFor({ timeout: 4000 });
    await button(page, 'Start the hiss').click();

    await near('.organ-room');
    const key = page.getByRole('button', { name: /^Play G, a gap/ });
    await key.focus();
    await page.keyboard.down('Enter');
    await page.waitForFunction(() => document.querySelectorAll('.organ-lit[data-on="true"]').length === 1);
    await page.keyboard.up('Enter');
    await page.getByText('50 mm deep').waitFor();
    await button(page, 'Play me something').click();
    await page.waitForFunction(() => document.querySelector('.organ-lit[data-on="true"]'));
    await button(page, 'Stop the music').click();
    await page.waitForFunction(() => !document.querySelector('.organ-lit[data-on="true"]'));

    await near('.wider-says');
    await page.waitForFunction(() => /^Hiss says/.test(document.querySelector('.wider-says b').textContent), null, { timeout: 8000 });
    await set('.ruler input', 0);
    await page.getByText('Hiss says nothing it would bet on').waitFor();
    await set('.ruler input', 26);
    check(/^Hiss says [\d.]+ to [\d.]+ mm$/.test(await page.locator('.wider-says b').innerText()), 'it should hear a wider gap');

    await near('.tank-glass');
    await set('.tank-controls input', 3800);
    await page.getByText('That’s its note.').waitFor();
    const moving = () => page.locator('.tank canvas').evaluate((c) => c.toDataURL().length + c.toDataURL().slice(-400));
    const one = await moving();
    await page.waitForTimeout(500);
    check(one !== (await moving()), 'the waves should move');

    await near('.labs');
    await button(page, 'Air').click();
    check((await page.locator('.labs-dot').count()) === 15, 'fifteen cracks');

    await near('.exam-canvas');
    await page.locator('.paper').waitFor({ timeout: 6000 });
    await page.waitForFunction(() => document.querySelector('.exam-score b').textContent === '2,470', null, { timeout: 8000 });
    const wall = await page.locator('.exam-canvas canvas').boundingBox();
    await page.mouse.click(wall.x + 6, wall.y + 6);
    await page.waitForFunction(() => /^(Door|Window|Fridge) 1$/.test(document.querySelector('.paper-title b').textContent));
    await button(page, 'Mistakes').click();
    await page.getByText('scans with a mistake').waitFor();
    check((await page.locator('.paper li[data-ok="false"]').count()) > 0, 'a mistake should be shown as one');
    return errors;
  },

  async 'one device: hissing at itself, with a hand over the speaker'() {
    const { page, errors } = await person({ solid: 0.05, room: 0.003 });
    await button(page, 'Hiss at yourself').click();
    const says = page.locator('.real-meter b');
    await page.waitForFunction(() => document.querySelector('.real-meter b').textContent === 'Wide open', null, { timeout: 6000 });
    await page.locator('.real').scrollIntoViewIfNeeded();
    await page.evaluate(() => window.__door.hold(0.05 / 40));
    // It glides there, slowly on a busy computer. If it never arrives, or goes past, this fails.
    await page.waitForFunction(() => Number.parseInt(document.querySelector('.real-meter b').textContent, 10) >= 14, null, { timeout: 15_000 });
    await page.waitForTimeout(1500);
    const drop = Number((await says.innerText()).match(/^(\d+) dB quieter$/)?.[1]);
    check(Math.abs(drop - 16) <= 2, `forty times less should read about 16 dB, got "${await says.innerText()}"`);
    await shot(page, 'look-real');
    await page.evaluate(() => window.__door.hold(0));
    await page.waitForFunction(() => /^At least/.test(document.querySelector('.real-meter b').textContent), null, { timeout: 8000 });
    await page.waitForTimeout(1500);
    check(/^At least \d\d dB quieter$/.test(await says.innerText()), `gone altogether should be "at least", got "${await says.innerText()}"`);
    await page.locator('.real').getByRole('button', { name: 'Stop' }).click();
    check((await says.innerText()) === 'Silent', 'should stop');
    return errors;
  },

  async 'the example map opens without a scan'() {
    const { page, errors } = await person();
    await page.goto(`${base}#/result/example`);
    await page.getByRole('heading', { name: 'Four leaks.' }).waitFor({ timeout: 4000 });
    check((await page.locator('.result-words').innerText()).includes('simulated window'), 'must say it is simulated');
    check((await button(page, 'Delete this map').count()) === 0, 'an example cannot be deleted');
    return errors;
  },

  async 'leaving the home page from every part of it, and coming back'() {
    const { page, errors } = await person();
    for (const part of ['.stage', '.journey', '.hole', '.telly', '.organ-room', '.tank', '.exam', '.real']) {
      await page.locator(part).first().evaluate((e) => e.scrollIntoView({ behavior: 'instant' }));
      await page.waitForTimeout(260);
      await page.evaluate(() => (location.hash = '#/scan'));
      await button(page, 'Fridge').waitFor({ timeout: 4000 });
      await page.evaluate(() => (location.hash = ''));
      await page.locator('.stage').waitFor({ timeout: 4000 });
    }
    return errors;
  },

  async 'no internet: everything still opens'() {
    const { page, errors, context } = await person();
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.reload();
    await button(page, 'Shut the door').click();
    await page.getByRole('heading', { name: 'Now hear where it gets out.' }).waitFor({ timeout: 4000 });
    await page.goto(`${base}#/scan`);
    for (const kind of ['Fridge', 'Door', 'Window']) await button(page, kind).click();
    const broken = await page.evaluate(() => [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src));
    check(!broken.length, `pictures missing offline: ${broken}`);
    return errors;
  },

  async 'every screen: readable, reachable, nothing off the side'() {
    const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
    const { page, errors } = await person();
    const problems = [];
    const look = async (name) => {
      // Let colour changes finish, or half-faded text looks like a contrast problem.
      await page.waitForTimeout(500);
      await page.evaluate(axe);
      const { violations } = await page.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
      for (const v of violations) problems.push(`${name}: ${v.id} (${v.impact}) ${v.nodes[0].html.slice(0, 90)}`);
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: width < 700 ? 700 : 900 });
        const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (over > 0) problems.push(`${name}: ${over}px too wide at ${width}`);
      }
      const small = await page.evaluate(() => {
        innerWidth;
        return [...document.querySelectorAll('button, .button, .quiet, input, select, textarea')]
          .filter((e) => e.offsetParent && Math.min(e.offsetWidth, e.offsetHeight) < 44)
          .map((e) => e.textContent || e.tagName);
      });
      if (small.length) problems.push(`${name}: hard to tap: ${small}`);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${OUT}/look-${name}.png` });
    };
    await look('home');
    await page.goto(`${base}#/hiss`);
    await look('hiss');
    await button(page, 'Start hissing').click();
    await page.getByRole('heading', { name: 'Hissing.' }).waitFor();
    await look('hissing');
    await page.goto(`${base}#/scan`);
    await button(page, 'Window').click();
    await look('choose');
    await button(page, 'Check the window').click();
    await look('setup');
    await button(page, /start listening/i).click();
    await page.getByRole('heading', { name: 'There it is.' }).waitFor();
    await look('hear');
    await button(page, 'Next').click();
    await look('middle');
    await button(page, /in place/).click();
    await page.locator('.edges').waitFor({ timeout: 8000 });
    await look('edges');
    const gaps = [{ edge: 'top', fromCm: 20, toCm: 60, widthMm: 3 }];
    for (const edge of EDGES) await slideEdge(page, USUAL_SIZE.window, edge, gaps, 1.8);
    await page.locator('.leaks li').first().waitFor();
    await look('result');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(300);
    await shot(page, 'result-wide');
    await page.goto(`${base}#/result/nothing`);
    await look('missing');
    check(!problems.length, problems.join('\n      '));
    return errors;
  },

  async 'the lab: a recorded scan, blind smoke test and card test'() {
    const { page, errors } = await person();
    const shape = USUAL_SIZE.fridge;
    const gaps = [{ edge: 'bottom', fromCm: 5, toCm: 30, widthMm: 3 }];
    await page.goto(`${base}#/lab`);
    await page.getByLabel(/Keep the sound/).check();
    await page.getByRole('link', { name: 'Start a scan' }).click();
    await button(page, 'Fridge').click();
    await button(page, 'Check the fridge').click();
    check((await page.locator('.small-print').innerText()).startsWith('Lab scan'), 'a recorded scan must say it is recorded');
    await listen(page);
    for (const edge of EDGES) await slideEdge(page, shape, edge, gaps, 1.8);
    await page.locator('.leaks li').first().waitFor();
    const saved = page.waitForEvent('download');
    await button(page, 'Save the readings and sound').click();
    await (await saved).saveAs(`${OUT}/lab-scan.json`);
    const { sound } = JSON.parse(readFileSync(`${OUT}/lab-scan.json`, 'utf8'));
    check(EDGES.every((e) => sound[e]?.base64.length > 5000), 'every edge should have its sound');

    await page.goto(`${base}#/lab`);
    await button(page, /^Fridge, /).click();
    const spots = Number((await page.locator('.smoke-where').innerText()).match(/of (\d+)/)[1]);
    await shot(page, 'lab-smoke');
    for (let i = 0; i < spots; i++) await button(page, i % 2 ? 'Smoke moved' : 'Smoke rose straight').click();
    check(/agreed on \d of \d/.test(await page.locator('.smoke-where').innerText()), 'should say how often smoke and app agreed');

    await button(page, 'Turn on the microphone').click();
    for (let cards = 0; cards <= 2; cards++) {
      await button(page, /^Measure with/).click();
      await page.waitForFunction((n) => document.querySelectorAll('tbody tr').length > n, cards, { timeout: 6000 });
      await page.evaluate((n) => window.__door.hold(0.0025 * (n + 2)), cards);
      await page.waitForTimeout(300);
    }
    const second = Number.parseFloat(await page.locator('tbody tr:nth-child(3) td').innerText());
    check(Math.abs(second - 10 * Math.log10(3)) < 1.2, `card test should read about 4.8 dB, got ${second}`);
    return errors;
  },

  async 'the other phone stops half way'() {
    const { page, errors } = await person();
    await page.goto(`${base}#/scan`);
    await upToEdges(page, 'Window');
    await slideEdge(page, USUAL_SIZE.window, 'top', [], 1.8);
    await page.evaluate(() => window.__door.hold(0));
    const box = await page.locator('.hold').boundingBox();
    await page.mouse.move(box.x + 50, box.y + 40);
    await page.mouse.down();
    await page.waitForTimeout(1800);
    await page.mouse.up();
    await page.getByRole('heading', { name: 'The hiss went quiet.' }).waitFor({ timeout: 2000 });
    await shot(page, 'went-quiet');
    await button(page, 'Do this edge again').click();
    check((await heading(page)) === 'Down the right side.', 'should offer the same edge again');
    return errors;
  },
};

const results = await Promise.all(
  Object.entries(scenarios)
    .filter(([name]) => !only.length || only.some((o) => name.includes(o)))
    .map(async ([name, run]) => {
      try {
        const errors = await run();
        check(!errors.length, `page errors: ${errors.join(' | ')}`);
        return [name, null];
      } catch (error) {
        return [name, error.message.split('\n').slice(0, 6).join('\n')];
      }
    }),
);
for (const [name, problem] of results) console.log(problem ? `FAIL  ${name}\n      ${problem}` : `ok    ${name}`);
await browser.close();
await server.close();
process.exit(results.some(([, problem]) => problem) ? 1 : 0);
