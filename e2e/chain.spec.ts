import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { addName, copyMoveLink, sheetButton, startMatch, watchErrors } from './helpers.ts';

// The seams between features: each one alone is covered by evening, move and match.

async function finishGame(page: Page, winner: string): Promise<void> {
  await page.getByRole('button', { name: 'Finish game' }).click();
  await sheetButton(page, winner).click();
}

/** The casual table after two games: DJW v RK in game 3, Scott circled ahead of AV. */
async function expectCasualTable(page: Page): Promise<void> {
  await expect(page.getByText('Game 3').locator('visible=true')).toBeVisible();
  await expect(page.getByText('DJW breaks', { exact: true })).toBeVisible();
  await expect(page.locator('rc-queue pb-chip:not([look=add])')).toHaveText(['Scott', 'AV']);
  await expect(page.getByRole('button', { name: 'Scott, circled' })).toBeVisible();
  // Head-to-head between the two at the table, from game 1.
  await expect(page.locator('rc-app .h2h')).toHaveText(/^\s*DJW\s*1 – 0\s*RK\s*$/);
  await expect(page.locator('rc-app .racks')).toHaveText([/^\s*2 racks/, /^\s*0 racks/]);
}

const casualSession = (page: Page) =>
  page.evaluate(() => localStorage.getItem('rack-clock:session'));

test('an evening moves to another phone, which then plays a quick match', async ({ browser }) => {
  const a = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const one = await a.newPage();
  const errorsOne = watchErrors(one);
  await one.goto('./');
  for (const n of ['DJW', 'RK', 'AV', 'Scott']) await addName(one, n);

  // Game 1: DJW beats RK; AV is up.
  await finishGame(one, 'DJW');
  await sheetButton(one, 'Up').click();
  // Game 2: DJW beats AV; Scott is circled, RK comes back up.
  await finishGame(one, 'DJW');
  await sheetButton(one, 'Circle').click();
  await sheetButton(one, 'Up').click();
  await expectCasualTable(one);

  const link = await copyMoveLink(one);
  expect(errorsOne).toEqual([]);
  await a.close();

  const b = await browser.newContext();
  const two = await b.newPage();
  const errorsTwo = watchErrors(two);
  await two.goto(link);
  await two.getByRole('button', { name: 'Open it here' }).click();
  await expectCasualTable(two);
  const before = await casualSession(two);
  expect(before).not.toBeNull();

  // A quick match between two of the same people, to a provisional result.
  await startMatch(two, 'DJW', 'RK', 2);
  await two.getByRole('button', { name: 'Start match' }).click();
  await two.getByRole('button', { name: 'RK won the rack' }).click();
  await two.getByRole('button', { name: 'RK won the rack' }).click();
  await expect(two.getByText('Provisional: RK wins 2–0')).toBeVisible();

  // Its racks count for nothing at the casual table, saved or shown.
  expect(await casualSession(two)).toBe(before);
  await two.getByRole('button', { name: 'Match menu' }).click();
  await two.getByRole('button', { name: 'Back to the casual table' }).click();
  await expectCasualTable(two);
  await two.reload();
  await expectCasualTable(two);

  expect(errorsTwo).toEqual([]);
  await b.close();
});
