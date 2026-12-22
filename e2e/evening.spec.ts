import { expect, test } from '@playwright/test';
import { addName, sheetButton, watchErrors } from './helpers.ts';

test('a whole evening, kept across a reload', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');

  // Sign up: the first two sit down.
  for (const n of ['DJW', 'RK', 'AV', 'Scott']) await addName(page, n);
  await expect(page.getByText('DJW breaks')).toBeVisible();
  await page.getByRole('button', { name: 'DJW has solids' }).click();

  // DJW wins; AV is circled, Scott is up.
  await page.getByRole('button', { name: 'Finish game' }).click();
  await sheetButton(page, 'DJW').click();
  await sheetButton(page, 'Circle').click();
  await sheetButton(page, 'Up').click();
  await expect(page.getByText('Game 2').locator('visible=true')).toBeVisible();
  await expect(page.getByRole('button', { name: 'AV, circled' })).toBeVisible();

  // DJW wins again: a streak of two.
  await page.getByRole('button', { name: 'DJW has solids' }).click();
  await page.getByRole('button', { name: 'Finish game' }).click();
  await sheetButton(page, 'DJW').click();
  await sheetButton(page, 'Up').click(); // AV, asked like anyone else
  await expect(page.getByText('won 2 in a row')).toBeVisible();

  // Winner leaves: DJW goes, AV stays on and breaks.
  await page.getByRole('button', { name: 'AV has solids' }).click();
  await page.getByRole('button', { name: 'Finish game' }).click();
  await page.getByRole('checkbox', { name: 'Winner leaves' }).check();
  await sheetButton(page, 'DJW').click();
  await sheetButton(page, 'Up').click(); // RK, next in line
  await expect(page.getByText('AV breaks')).toBeVisible();

  // Undo it from the menu.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Undo last game' }).click();
  await page.getByRole('button', { name: 'Yes, undo it' }).click();
  await expect(page.getByRole('button', { name: 'Finish game' })).toBeEnabled();

  // A reload keeps everything: the streak, the table and the line.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Finish game' })).toBeVisible();
  await expect(page.getByText('won 2 in a row')).toBeVisible();
  await expect(page.getByRole('button', { name: 'RK', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Scott', exact: true })).toBeVisible();

  expect(errors).toEqual([]);
});

test('the shot clock: a ring runs, hands over, and glows red at zero', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-22T20:00:00') });
  await page.goto('./');
  for (const n of ['DJW', 'RK']) await addName(page, n);
  await page.getByRole('button', { name: 'DJW has solids' }).click();

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('switch', { name: 'Shot clock' }).check();
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Shorter' }).click();
  await expect(page.getByLabel('Shot clock time')).toHaveText('0:30');
  await page.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('button', { name: 'DJW, start shot clock' }).click();
  await page.clock.runFor(10_000);
  await expect(page.locator('rc-ball').first().locator('.ring')).toBeVisible();

  // The other ball takes over; the first ring is gone.
  await page.getByRole('button', { name: 'RK, start shot clock' }).click();
  await expect(page.locator('rc-ball').first().locator('.ring')).toHaveCount(0);
  await page.clock.runFor(31_000);
  await expect(page.locator('rc-ball[alarm]')).toHaveCount(1);

  // Finishing the game clears it.
  await page.getByRole('button', { name: 'Finish game' }).click();
  await expect(page.locator('rc-ball[alarm]')).toHaveCount(0);
});
