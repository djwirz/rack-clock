import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export async function addName(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Add a name to the line' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill(name);
  await page.getByRole('textbox', { name: 'Name' }).press('Enter');
}

export const sheetButton = (page: Page, name: string) =>
  page.locator('pb-sheet').getByRole('button', { name, exact: true });

/** Copy the move link from the menu. The page's context needs the clipboard permissions. */
export async function copyMoveLink(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('button', { name: 'Move session to another phone' }).click();
  await page.getByRole('button', { name: 'Share or copy link' }).click();
  await expect(page.getByRole('textbox', { name: 'Link copied' })).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}

/** Fill in the quick match sheet, up to the choice of who breaks first (alternate breaks). */
export async function startMatch(page: Page, a: string, b: string, raceTo: number): Promise<void> {
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await sheetButton(page, 'Quick match').click();
  await page.getByRole('textbox', { name: 'First player' }).fill(a);
  await page.getByRole('textbox', { name: 'Second player' }).fill(b);
  // The race starts at 5; step it down to the one asked for.
  for (let n = 5; n > raceTo; n--) await page.getByRole('button', { name: 'Shorter race' }).click();
  await page
    .locator('pb-choice')
    .filter({ hasText: /^\s*Alternate\s*$/ })
    .click();
}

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

/**
 * Waits for every running animation, inside shadow roots too, to finish. A sheet fades or slides in
 * for a moment; a colour check taken meanwhile sees the text half blended into the backdrop.
 */
export async function settled(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const running: Animation[] = [];
    const walk = (root: Document | ShadowRoot): void => {
      running.push(...root.getAnimations());
      for (const el of root.querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot);
    };
    walk(document);
    await Promise.all(running.map((a) => a.finished.catch(() => undefined)));
  });
}
