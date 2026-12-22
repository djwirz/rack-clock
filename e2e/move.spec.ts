import { expect, test } from '@playwright/test';
import { addName, watchErrors } from './helpers.ts';

test('a session moves to another phone in a link, and a bad link is refused', async ({
  browser,
}) => {
  const a = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const one = await a.newPage();
  await one.goto('./');
  for (const n of ['DJW', 'RK', 'AV']) await addName(one, n);
  await one.getByRole('button', { name: 'DJW has solids' }).click();

  await one.getByRole('button', { name: 'Menu' }).click();
  await one.getByRole('button', { name: 'Move session to another phone' }).click();
  await one.getByRole('button', { name: 'Copy link' }).click();
  await expect(one.getByRole('button', { name: 'Copied' })).toBeVisible();
  const link = await one.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('#s=');
  await a.close();

  const b = await browser.newContext();
  const two = await b.newPage();
  const errors = watchErrors(two);
  await two.goto(link);
  await expect(two.getByRole('dialog', { name: 'Open this session here?' })).toBeVisible();
  await two.getByRole('button', { name: 'Open it here' }).click();
  await expect(two.getByRole('button', { name: 'Finish game' })).toBeVisible();
  await expect(two.getByRole('button', { name: 'AV', exact: true })).toBeVisible();
  expect(errors).toEqual([]);

  // A link that is not a session opens nothing and breaks nothing.
  await two.goto('./#s=this-is-not-a-session');
  await expect(two.getByRole('dialog', { name: 'Open this session here?' })).toHaveCount(0);
  await expect(two.getByRole('button', { name: 'Finish game' })).toBeVisible();
  await b.close();
});
