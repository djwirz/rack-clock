import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';

// ADR 0009: a new deploy must not trap a phone on an old build. We serve the built site
// ourselves so the test can "deploy" a changed build between visits.
const DIST = resolve(import.meta.dirname, '..', 'dist');
const BASE = '/rack-clock/';
const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

let server: Server;
let build = 1;
let port = 0;

test.beforeAll(async () => {
  server = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0] ?? '/';
    const rel = path.startsWith(BASE) ? path.slice(BASE.length) : '';
    const file = join(DIST, rel === '' ? 'index.html' : rel);
    if (!existsSync(file) || !file.startsWith(DIST)) {
      res.writeHead(404).end();
      return;
    }
    let body = readFileSync(file);
    if (build === 2 && file.endsWith('index.html')) {
      body = Buffer.from(
        body.toString().replace('<title>rack-clock</title>', '<title>rack-clock v2</title>'),
      );
    }
    if (build === 2 && file.endsWith('sw.js')) {
      body = Buffer.from(
        body.toString().replace(/rack-clock-[0-9a-f]{12}/, 'rack-clock-bbbbbbbbbbbb'),
      );
    }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  });
  await new Promise<void>((ok) => server.listen(0, 'localhost', ok));
  const address = server.address();
  port = typeof address === 'object' && address !== null ? address.port : 0;
});
test.afterAll(() => {
  server.close();
});

test('a new build shows up on the next open, and the open page is not disturbed', async ({
  page,
}) => {
  const url = `http://localhost:${String(port)}${BASE}`;
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  expect(await page.title()).toBe('rack-clock');

  build = 2; // deploy
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration())?.update();
  });
  // The new worker keeps its own files and clears the old ones.
  await expect
    .poll(() => page.evaluate(async () => (await caches.keys()).join(',')))
    .toBe('rack-clock-bbbbbbbbbbbb');
  // The open page was not disturbed.
  expect(await page.title()).toBe('rack-clock');

  // The next open may show the kept page; the one after has the new build.
  await expect
    .poll(async () => {
      await page.reload();
      return page.title();
    })
    .toBe('rack-clock v2');
});
