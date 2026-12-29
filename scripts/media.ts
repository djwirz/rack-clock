/* eslint-disable @typescript-eslint/triple-slash-reference -- gifenc has no types; this loads ours */
/// <reference path="./gifenc.d.ts" />
/* eslint-enable @typescript-eslint/triple-slash-reference */
// Plays one standard game in the built app and writes the README's screenshots and GIF to
// docs/media (ADR 0006).
//
//   pnpm media
//
// Needs Chromium for the pinned Playwright version (`pnpm exec playwright install chromium`
// if it is missing). The app's clock is faked, so every run shows the same times.
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import gifenc from 'gifenc';
import { PNG } from 'pngjs';
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { build, preview } from 'vite';

// gifenc is CommonJS, so Node only offers it as a default import.
const { GIFEncoder, applyPalette, quantize } = gifenc;

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'docs/media');
const WIDTH = 844;
const HEIGHT = 390;
const MAX_GIF_BYTES = 1_500_000;

interface Frame {
  readonly rgba: Uint8Array;
  readonly delay: number;
}
const frames: Frame[] = [];

/** Halve a 2x screenshot to the size of the phone's screen, averaging each 2x2 block. */
function halve(png: PNG): Uint8Array {
  const w = png.width / 2;
  const h = png.height / 2;
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (const [dx, dy] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ] as const) {
          sum += png.data[((y * 2 + dy) * png.width + (x * 2 + dx)) * 4 + c] ?? 0;
        }
        rgba[(y * w + x) * 4 + c] = Math.round(sum / 4);
      }
    }
  }
  return rgba;
}

/** A moment worth keeping: add it to the GIF for `hold` ms, and save a PNG if it has a name. */
async function beat(page: Page, hold: number, name?: string): Promise<void> {
  await page.waitForTimeout(150);
  const buf = await page.screenshot({ type: 'png' });
  if (name !== undefined) writeFileSync(resolve(out, `${name}.png`), buf);
  frames.push({ rgba: halve(PNG.sync.read(buf)), delay: hold });
}

async function addName(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Add a name to the line' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill(name);
  await page.getByRole('textbox', { name: 'Name' }).press('Enter');
}

const sheet = (page: Page, label: string) =>
  page.locator('pb-sheet').getByRole('button', { name: label, exact: true });

/** Let the faked clock run, so the game clock and its ticks move on. */
async function minutes(page: Page, m: number, s = 0): Promise<void> {
  await page.clock.runFor((m * 60 + s) * 1000);
  await page.waitForTimeout(100);
}

async function play(page: Page): Promise<void> {
  await beat(page, 1400, 'signup');

  await addName(page, 'DJW');
  await beat(page, 700);
  await addName(page, 'RK');
  await beat(page, 1800, 'break');

  for (const n of ['AV', 'Scott']) await addName(page, n);
  await beat(page, 1200);

  await page.getByRole('button', { name: 'DJW has solids' }).click();
  await minutes(page, 7, 42);
  await beat(page, 1800, 'playing');

  await page.getByRole('button', { name: 'Finish game' }).click();
  await beat(page, 1400, 'finish-who-won');
  await sheet(page, 'DJW').click();
  await beat(page, 1400, 'finish-next');
  await sheet(page, 'Circle').click();
  await beat(page, 900);
  await sheet(page, 'Up').click();
  await beat(page, 1000);

  await page.getByRole('button', { name: 'DJW has solids' }).click();
  await minutes(page, 3, 5);
  await beat(page, 1600, 'circled-in-line');
  await minutes(page, 2, 5);
  await page.getByRole('button', { name: 'Finish game' }).click();
  await sheet(page, 'DJW').click();
  await beat(page, 1000);
  // The circled person is asked like anyone else, and is back.
  await sheet(page, 'Up').click();
  await page.getByRole('button', { name: 'AV has solids' }).click();
  await minutes(page, 1, 12);
  await beat(page, 2000, 'streak');

  await page.getByRole('button', { name: 'RK', exact: true }).click();
  await beat(page, 1400, 'edit-name');
  await page.getByRole('button', { name: 'Cancel' }).click();

  // The shot clock is off by default; turn it on from the menu and start a ring.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('switch', { name: 'Shot clock' }).click();
  await beat(page, 1800, 'menu');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'AV, start shot clock' }).click();
  await minutes(page, 1, 10);
  // The ring slides to its new length over a second of real time.
  await page.waitForTimeout(1300);
  await beat(page, 2200, 'shot-clock');

  await page.getByRole('button', { name: 'Menu' }).click();

  await page.getByRole('button', { name: 'Move session to another phone' }).click();
  await page.getByRole('img', { name: 'QR code of the link' }).waitFor();
  await beat(page, 2200, 'share');
}

function writeGif(): void {
  const first = frames[0];
  if (first === undefined) throw new Error('No frames were captured.');
  // One palette for the whole GIF, from every frame, keeps the file small and the colours steady.
  const sample = new Uint8Array(frames.length * 40_000 * 4);
  frames.forEach((f, i) => {
    const step = Math.floor(f.rgba.length / 4 / 40_000);
    for (let p = 0; p < 40_000; p++) {
      sample.set(f.rgba.subarray(p * step * 4, p * step * 4 + 4), (i * 40_000 + p) * 4);
    }
  });
  const palette = quantize(sample, 64);
  const gif = GIFEncoder();
  for (const f of frames) {
    gif.writeFrame(applyPalette(f.rgba, palette), WIDTH, HEIGHT, {
      palette,
      delay: f.delay,
      repeat: 0,
    });
  }
  gif.finish();
  const file = resolve(out, 'standard-game.gif');
  writeFileSync(file, gif.bytes());
  const size = statSync(file).size;
  console.log(`standard-game.gif: ${String(frames.length)} frames, ${(size / 1e6).toFixed(2)} MB`);
  if (size > MAX_GIF_BYTES) throw new Error(`The GIF is over ${String(MAX_GIF_BYTES)} bytes.`);
}

/** The page itself must never scroll or run sideways: the table fits the phone it is on. */
async function checkFit(page: Page, label: string): Promise<void> {
  const fit = await page.evaluate(() => ({
    w: document.documentElement.scrollWidth - innerWidth,
    h: document.documentElement.scrollHeight - innerHeight,
  }));
  if (fit.w > 0 || fit.h > 0)
    throw new Error(`${label}: the page overflows by ${JSON.stringify(fit)}`);
}

/** Play a short evening with a long line on one phone size, and check it fits. */
async function fitCheck(browser: Browser, width: number, height: number): Promise<void> {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
  const page = await context.newPage();
  await page.goto(url);
  const label = `${String(width)}x${String(height)}`;
  const names = [
    'DJW',
    'RK',
    'AV',
    'Scott',
    'José 🎱',
    '李雷',
    'Big Mike',
    'Maximilian Fitzgerald',
  ];
  for (const n of names.slice(0, 2)) await addName(page, n);
  await checkFit(page, `${label} sign-up`);
  for (const n of names.slice(2)) await addName(page, n);
  await checkFit(page, `${label} sign-up, long line`);
  await page.getByRole('button', { name: 'DJW has solids' }).click();
  await checkFit(page, `${label} playing`);
  await page.getByRole('button', { name: 'Finish game' }).click();
  await checkFit(page, `${label} finish`);
  await context.close();
}

/** The same evening held upright: screenshots only, the GIF stays on the rail. */
async function portrait(browser: Browser): Promise<void> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
  });
  await context.clock.install({ time: new Date('2026-12-22T20:00:00') });
  const page = await context.newPage();
  await page.goto(url);
  await page.clock.pauseAt(new Date('2026-12-22T20:01:00'));
  const shoot = async (name: string): Promise<void> => {
    await page.waitForTimeout(150);
    writeFileSync(resolve(out, `${name}.png`), await page.screenshot({ type: 'png' }));
  };
  for (const n of ['DJW', 'RK', 'AV', 'Scott']) await addName(page, n);
  await shoot('portrait-break');
  for (const n of ['Zoë', 'Big Mike', 'TL']) await addName(page, n);
  await page.getByRole('button', { name: 'DJW has solids' }).click();
  await minutes(page, 7, 42);
  await shoot('portrait-playing');
  await page.getByRole('button', { name: 'Add a name to the line' }).click();
  await shoot('portrait-add-name');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Finish game' }).click();
  await shoot('portrait-finish');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await shoot('portrait-menu');
  await context.close();
}

/** A quick match, on the rail and upright: screenshots only. */
async function matchShots(browser: Browser): Promise<void> {
  for (const [prefix, viewport] of [
    ['match', { width: WIDTH, height: HEIGHT }],
    ['portrait-match', { width: 390, height: 844 }],
  ] as const) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true });
    await context.clock.install({ time: new Date('2026-12-22T20:00:00') });
    const page = await context.newPage();
    await page.goto(url);
    const shoot = async (name: string): Promise<void> => {
      await page.waitForTimeout(150);
      writeFileSync(resolve(out, `${name}.png`), await page.screenshot({ type: 'png' }));
    };
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await sheet(page, 'Quick match').click();
    await page.getByRole('textbox', { name: 'First player' }).fill('DJW');
    await page.getByRole('textbox', { name: 'Second player' }).fill('RK');
    await page.getByRole('button', { name: 'Shorter race' }).click();
    await page.getByRole('button', { name: 'Shorter race' }).click();
    await page
      .locator('pb-choice')
      .filter({ hasText: /^\s*Alternate\s*$/ })
      .click();
    await shoot(`${prefix}-setup`);
    await page.getByRole('button', { name: 'Start match' }).click();
    for (const w of ['DJW', 'RK', 'DJW']) {
      await page.getByRole('button', { name: `${w} won the rack` }).click();
    }
    await shoot(`${prefix}-playing`);
    await page.getByRole('button', { name: 'DJW won the rack' }).click();
    await shoot(`${prefix}-provisional`);
    await context.close();
  }
}

mkdirSync(out, { recursive: true });
await build({ root, logLevel: 'warn' });
const server = await preview({ root, logLevel: 'warn', preview: { port: 4179, open: false } });
const address = server.resolvedUrls?.local[0];
if (address === undefined) throw new Error('The preview server has no address.');
const url: string = address;

const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 2,
    hasTouch: true,
  });
  await context.clock.install({ time: new Date('2026-12-22T20:00:00') });
  const page = await context.newPage();
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.clear();
  });
  await page.reload();
  // From here the clock only moves when the script says so, so every run shows the same times.
  await page.clock.pauseAt(new Date('2026-12-22T20:01:00'));
  await play(page);
  await portrait(browser);
  await matchShots(browser);
  for (const [w, h] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [568, 320],
  ] as const) {
    await fitCheck(browser, w, h);
  }
} finally {
  await browser.close();
  await new Promise<void>((done) => {
    server.httpServer.close(() => {
      done();
    });
  });
}
writeGif();
