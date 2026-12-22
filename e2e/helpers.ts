import type { Page } from '@playwright/test';

export async function addName(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Add a name to the line' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill(name);
  await page.getByRole('textbox', { name: 'Name' }).press('Enter');
}

export const sheetButton = (page: Page, name: string) =>
  page.locator('rc-sheet').getByRole('button', { name, exact: true });

/** A page that fails the test if the app logs an error (a blocked script or style shows up here). */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

/** The page itself never scrolls or runs sideways: the table fits the phone. */
export async function overflow(page: Page): Promise<{ w: number; h: number }> {
  return page.evaluate(() => ({
    w: document.documentElement.scrollWidth - innerWidth,
    h: document.documentElement.scrollHeight - innerHeight,
  }));
}
