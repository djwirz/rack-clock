import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { addName, overflow, settled, sheetButton } from './helpers.ts';

async function serious(page: Page): Promise<string[]> {
  await settled(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`);
}

test('no serious accessibility problems on any screen', async ({ page }) => {
  await page.goto('./');
  expect(await serious(page), 'sign-up').toEqual([]);

  for (const n of ['DJW', 'RK', 'AV', 'Scott']) await addName(page, n);
  expect(await serious(page), 'break').toEqual([]);

  await page.getByRole('button', { name: 'DJW has solids' }).click();
  expect(await serious(page), 'playing').toEqual([]);

  await page.getByRole('button', { name: 'Finish game' }).click();
  expect(await serious(page), 'who won').toEqual([]);
  await sheetButton(page, 'DJW').click();
  expect(await serious(page), 'next in line').toEqual([]);
  await sheetButton(page, 'Up').click();

  await page.getByRole('button', { name: 'Menu' }).click();
  expect(await serious(page), 'menu').toEqual([]);
});

// The page never scrolls or runs sideways at four phone sizes, with a long line of names.
for (const [w, h] of [
  [390, 844],
  [320, 568],
  [844, 390],
  [568, 320],
] as const) {
  test(`fits ${String(w)}x${String(h)}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('./');
    for (const n of ['DJW', 'RK', 'AV', 'Maximilian Fitzgerald', 'José 🎱', '李雷', 'Big Mike']) {
      await addName(page, n);
    }
    await page.getByRole('button', { name: 'DJW has solids' }).click();
    expect(await overflow(page)).toEqual({ w: 0, h: 0 });
  });
}

test('a sheet takes focus when it opens, closes with Escape, and gives focus back', async ({
  page,
}) => {
  await page.goto('./');
  const menu = page.getByRole('button', { name: 'Menu' });
  await menu.focus();
  await menu.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('RC-APP');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Menu' })).toHaveCount(0);
  await expect(menu).toBeFocused();
});
