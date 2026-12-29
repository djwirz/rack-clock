import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { overflow, watchErrors } from './helpers.ts';

const pages = [
  'guide/',
  'guide/player/',
  'guide/director/',
  'guide/under-the-hood/',
  'guide/invited/',
  'guide/case-study/',
];

for (const path of pages) {
  test(`guide page ${path}: loads, reads well and has no serious accessibility problems`, async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto(`/rack-clock/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);

    for (const img of await page.locator('img').all()) {
      expect(await img.getAttribute('alt'), 'every picture has a description').toBeTruthy();
      expect(await img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(
        true,
      );
    }

    // Every link inside the site goes somewhere.
    const hrefs = await page
      .locator('a[href]')
      .evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
    for (const href of new Set(hrefs.filter((h) => h.startsWith(page.url().slice(0, 22))))) {
      const res = await page.request.get(href);
      expect(res.status(), href).toBe(200);
    }

    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
    expect(await overflow(page)).toMatchObject({ w: 0 });
    expect(errors).toEqual([]);
  });
}

test('the guide fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const path of pages) {
    await page.goto(`/rack-clock/${path}`);
    expect((await overflow(page)).w, path).toBe(0);
    // A mobile browser can zoom out to hide sideways scrolling, so measure the content too.
    const wide = await page.evaluate(
      () =>
        [...document.querySelectorAll('main *')].filter(
          (e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1,
        ).length,
    );
    expect(wide, `${path} has content wider than the screen`).toBe(0);
  }
});

test('the clock does not keep the guide, and the guide is not the clock', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  const kept = await page.evaluate(async () => {
    const out: string[] = [];
    for (const name of await caches.keys()) {
      for (const req of await (await caches.open(name)).keys()) out.push(req.url);
    }
    return out;
  });
  expect(kept.length).toBeGreaterThan(0);
  expect(kept.filter((u) => u.includes('/guide'))).toEqual([]);

  // With the worker in charge, a guide page is still the guide.
  await page.goto('guide/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Pool nights/);
});

// A made-up token: 64 lower-case hex digits, like the real shape, with no meaning.
const TOKEN = 'ab'.repeat(32);

test('the invited page hands the token to the app and sends it nowhere else', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(`guide/invited/#${TOKEN}`);
  const open = page.getByRole('link', { name: 'Open my invite' });
  await expect(open).toBeVisible();
  await expect(open).toHaveAttribute('href', `https://rack-tournaments.pages.dev/#/i/${TOKEN}`);
  await expect(page.locator('#no-link')).toBeHidden();
  // Only this site's own files were asked for, and the token is never in a request.
  expect(requests.filter((u) => !u.startsWith('http://localhost'))).toEqual([]);
  expect(requests.filter((u) => u.includes(TOKEN))).toEqual([]);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
});

for (const hash of ['', '#', '#not-a-token', `#${TOKEN.slice(1)}`, `#${TOKEN.toUpperCase()}`]) {
  test(`the invited page without a good token (${hash || 'none'}) offers no button`, async ({
    page,
  }) => {
    await page.goto(`guide/invited/${hash}`);
    await expect(page.getByRole('link', { name: 'Open my invite' })).toBeHidden();
    await expect(page.locator('#no-link')).toBeVisible();
  });
}

test('every guide page links to where things stand', async ({ page }) => {
  for (const path of ['guide/', 'guide/player/', 'guide/director/', 'guide/under-the-hood/']) {
    await page.goto(path);
    expect(await page.locator('#where, a[href$="#where"]').count(), path).toBeGreaterThan(0);
  }
});
