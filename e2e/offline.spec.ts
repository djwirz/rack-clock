import { expect, test } from '@playwright/test';
import { addName, watchErrors } from './helpers.ts';

test('the page can be installed: manifest, icons and a worker in charge', async ({
  page,
  request,
}) => {
  const errors = watchErrors(page);
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const res = await request.get(new URL(href ?? '', page.url()).href);
  const manifest = (await res.json()) as {
    display: string;
    start_url: string;
    scope: string;
    icons: { src: string; sizes: string; purpose?: string }[];
  };
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.map((i) => i.sizes)).toContain('512x512');
  expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
  for (const icon of manifest.icons) {
    expect((await request.get(new URL(icon.src, page.url()).href)).ok()).toBe(true);
  }
  const touch = await page.locator('link[rel=apple-touch-icon]').getAttribute('href');
  expect((await request.get(new URL(touch ?? '', page.url()).href)).ok()).toBe(true);
  expect(errors).toEqual([]);
});

test('it opens and plays with no network', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now the worker is in charge and the files are kept
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  for (const n of ['DJW', 'RK']) await addName(page, n);
  await page.getByRole('button', { name: 'DJW has solids' }).click();
  await expect(page.getByRole('button', { name: 'Finish game' })).toBeVisible();
  await context.setOffline(false);
});
