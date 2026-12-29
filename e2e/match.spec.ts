import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { addName, overflow, sheetButton, startMatch, watchErrors } from './helpers.ts';

async function serious(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.help}`);
}

test('a quick match: score racks, undo, finish provisional, keep across a reload', async ({
  page,
}) => {
  const errors = watchErrors(page);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(new URL(r.url()).origin));
  await page.goto('./');

  // Casual first: a session that must come through untouched.
  for (const n of ['AV', 'Scott']) await addName(page, n);

  await startMatch(page, 'DJW', 'RK', 3);
  await expect(page.locator('pb-choice').filter({ hasText: /^\s*RK\s*$/ })).toBeVisible();
  expect(await serious(page), 'match setup').toEqual([]);
  await page
    .locator('pb-choice')
    .filter({ hasText: /^\s*RK\s*$/ })
    .click(); // RK breaks rack 1
  await page.getByRole('button', { name: 'Start match' }).click();

  await expect(page.getByText('Race to 3')).toBeVisible();
  await expect(page.getByText('RK breaks', { exact: true })).toBeVisible();
  expect(await serious(page), 'match table').toEqual([]);

  // DJW wins rack 1: alternate, so DJW breaks rack 2.
  await page.getByRole('button', { name: 'DJW won the rack' }).click();
  await expect(page.getByRole('group', { name: /^DJW, 1 racks?$/ })).toBeVisible();
  await expect(page.getByText('DJW breaks', { exact: true })).toBeVisible();

  // A wrong tap is undone.
  await page.getByRole('button', { name: 'RK won the rack' }).click();
  await expect(page.getByRole('group', { name: /^RK, 1 racks?$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Undo last rack' }).click();
  await expect(page.getByRole('group', { name: /^RK, 0 racks?$/ })).toBeVisible();

  // The group changes who broke first: the order flips.
  await page.getByRole('button', { name: 'Match menu' }).click();
  await page.getByRole('button', { name: 'Change who breaks first' }).click();
  await sheetButton(page, 'DJW').click();
  await expect(page.getByText('RK breaks', { exact: true })).toBeVisible();

  // DJW reaches 3: provisional, and no more racks.
  await page.getByRole('button', { name: 'DJW won the rack' }).click();
  await page.getByRole('button', { name: 'DJW won the rack' }).click();
  await expect(page.getByText('Provisional: DJW wins 3–0')).toBeVisible();
  await expect(page.getByRole('button', { name: 'DJW won the rack' })).toHaveCount(0); // no more racks
  expect(await overflow(page)).toEqual({ w: 0, h: 0 });

  // A reload comes back to the match.
  await page.reload();
  await expect(page.getByText('Provisional: DJW wins 3–0')).toBeVisible();

  // Back to the casual table: untouched. Then the match is in the list.
  await page.getByRole('button', { name: 'Match menu' }).click();
  await page.getByRole('button', { name: 'Back to the casual table' }).click();
  await expect(page.getByText('AV breaks')).toBeVisible();
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('button', { name: /^Matches \(1\)/ }).click();
  await expect(page.getByRole('button', { name: /DJW 3–0 RK \(provisional\)/ })).toBeVisible();
  await page.getByRole('button', { name: /DJW 3–0 RK/ }).click();

  // End it for good.
  await page.getByRole('button', { name: 'Match menu' }).click();
  await page.getByRole('button', { name: 'End match' }).click();
  await page.getByRole('button', { name: 'Yes, delete this match' }).click();
  await expect(page.getByText('AV breaks')).toBeVisible();
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Matches/ })).toHaveCount(0);

  // Nothing left the page's own origin.
  const own = new URL(page.url()).origin;
  expect(requests.filter((o) => o !== own)).toEqual([]);
  expect(errors).toEqual([]);
});

test('two matches can be open on one phone, one at a time', async ({ page }) => {
  await page.goto('./');
  await startMatch(page, 'AV', 'RK', 2);
  await page.getByRole('button', { name: 'Start match' }).click();
  await page.getByRole('button', { name: 'AV won the rack' }).click();
  await page.getByRole('button', { name: 'Match menu' }).click();
  await page.getByRole('button', { name: 'Back to the casual table' }).click();

  await startMatch(page, 'DJW', 'Scott', 4);
  await page.getByRole('button', { name: 'Start match' }).click();
  await expect(page.getByText('Race to 4')).toBeVisible();
  await page.getByRole('button', { name: 'Match menu' }).click();
  await page.getByRole('button', { name: 'Back to the casual table' }).click();

  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('button', { name: /^Matches \(2\)/ }).click();
  await page.getByRole('button', { name: /AV 1–0 RK/ }).click();
  await expect(page.getByText('Race to 2')).toBeVisible();
  await expect(page.getByRole('group', { name: /^AV, 1 racks?$/ })).toBeVisible();
});
