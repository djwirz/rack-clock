import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { overflow, settled, watchErrors } from './helpers.ts';

// Play now (ADR 0014): a match arrives in a link and its racks leave in a link.
const ORIGIN = 'https://rack-tournaments.pages.dev';
const RETURN = `${ORIGIN}/#/t/t1/match/R1M1`;
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

function code(value: unknown): string {
  return Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString(
    'base64url',
  );
}
const payload = (over: Record<string, unknown> = {}) => ({
  v: 1,
  match: 'R1M1',
  players: [
    { id: A, name: 'Ann' },
    { id: B, name: 'Di' },
  ],
  raceTo: 2,
  breakRule: 'alternate',
  returnTo: RETURN,
  ...over,
});
const link = (over: Record<string, unknown> = {}) => `./#pm=${code(payload(over))}`;

async function serious(page: Page): Promise<string[]> {
  await settled(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`);
}

const sheet = (page: Page) => page.locator('pb-sheet');
const start = (page: Page) => sheet(page).getByRole('button', { name: 'Start the match' });

function decode(href: string): { v: number; match: string; racks: unknown[] } {
  const c = href.split('/r/')[1] ?? '';
  return JSON.parse(Buffer.from(c, 'base64url').toString('utf8')) as never;
}

test('a link opens the match, plays to the end and sends the racks back', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = watchErrors(page);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(new URL(r.url()).origin));
  await page.goto(link());

  await expect(sheet(page).getByText('Ann vs Di, race to 2')).toBeVisible();
  expect(page.url()).not.toContain('pm='); // the fragment is out of the address
  expect(await serious(page), 'play sheet').toEqual([]);
  await start(page).click();

  await expect(page.getByText('Race to 2')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ann won the rack' })).toBeVisible();
  expect(await serious(page), 'table').toEqual([]);
  expect(await overflow(page)).toEqual({ w: 0, h: 0 });

  // A part-played series may be sent.
  await page.getByRole('button', { name: 'Ann won the rack' }).click();
  await page.getByRole('button', { name: 'Match menu' }).click();
  await sheet(page).getByRole('button', { name: 'Send result', exact: true }).click();
  const send = sheet(page).getByRole('link', { name: 'Send result' });
  const one = decode((await send.getAttribute('href')) ?? '');
  expect(one).toMatchObject({ v: 1, match: 'R1M1' });
  expect(one.racks).toEqual([{ id: expect.any(String), rack: 1, winner: A }]);
  expect(await serious(page), 'result sheet').toEqual([]);
  await sheet(page).getByRole('button', { name: 'Close' }).click();

  // Finish: provisional, and a finished match can be reopened by undo before it is sent.
  await page.getByRole('button', { name: 'Di won the rack' }).click();
  await page.getByRole('button', { name: 'Ann won the rack' }).click();
  await expect(page.getByText('Provisional: Ann wins 2–1')).toBeVisible();
  await page.getByRole('button', { name: 'Undo last rack' }).click();
  await expect(page.getByRole('button', { name: 'Ann won the rack' })).toBeVisible();
  await page.getByRole('button', { name: 'Ann won the rack' }).click();
  await expect(page.getByText('Provisional: Ann wins 2–1')).toBeVisible();
  expect(await serious(page), 'finished').toEqual([]);

  await page.getByRole('button', { name: 'Send result', exact: true }).click();
  const href =
    (await sheet(page).getByRole('link', { name: 'Send result' }).getAttribute('href')) ?? '';
  expect(href.startsWith(`${RETURN}/r/`)).toBe(true);
  const all = decode(href);
  expect(all.racks).toHaveLength(3);
  expect(all.racks[0]).toEqual(one.racks[0]); // the first rack keeps its id
  expect(all.racks.map((r) => (r as { rack: number }).rack)).toEqual([1, 2, 3]);

  // Copy result gives the same code, and there is no confirm button.
  await sheet(page).getByRole('button', { name: 'Copy result' }).click();
  await expect(sheet(page).getByText(/Copied\./)).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(href.split('/r/')[1]);
  await expect(page.getByRole('button', { name: /confirm/i })).toHaveCount(0);

  // Sending goes to the return address (answered here, so nothing really leaves), then comes
  // back to the clock with the match still there.
  await page.route(`${ORIGIN}/**`, (r) =>
    r.fulfill({ body: '<title>ok</title>', contentType: 'text/html' }),
  );
  await sheet(page).getByRole('link', { name: 'Send result' }).click();
  await page.waitForURL(`${ORIGIN}/**`);
  await page.goBack();
  await expect(page.getByText('Provisional: Ann wins 2–1')).toBeVisible();

  // The clock itself reached nowhere but its own address.
  const own = new URL(page.url()).origin;
  expect(requests.filter((o) => o !== own && o !== ORIGIN)).toEqual([]);
  expect(errors).toEqual([]);
});

test('opening the same link twice carries on with the saved match', async ({ page }) => {
  await page.goto(link());
  await start(page).click();
  await page.getByRole('button', { name: 'Ann won the rack' }).click();
  await page.getByRole('button', { name: 'Ann won the rack' }).click();
  await expect(page.getByText('Provisional: Ann wins 2–0')).toBeVisible();

  // Same link again, in the open tab and after a reload: the saved match, not a new one.
  await page.goto('./');
  await page.goto(link());
  await expect(sheet(page).getByText(/Carrying on where you left off/)).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Carry on' }).click();
  await expect(page.getByText('Provisional: Ann wins 2–0')).toBeVisible(); // finished, still shown

  await page.getByRole('button', { name: 'Match menu' }).click();
  await page.getByRole('button', { name: 'Back to the casual table' }).click();
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Matches \(1\)/ })).toBeVisible();
});

test('another match with the same bracket key from another address is its own match', async ({
  page,
}) => {
  await page.goto(link());
  await start(page).click();
  await page.getByRole('button', { name: 'Match menu' }).click();
  await page.getByRole('button', { name: 'Back to the casual table' }).click();
  await page.goto(link({ returnTo: `${ORIGIN}/#/t/t2/match/R1M1` }));
  await expect(sheet(page).getByRole('button', { name: 'Start the match' })).toBeVisible();
});

test('a link that does not check out starts nothing and says so in plain words', async ({
  page,
}) => {
  const whole = code(payload());
  const cases: [string, string, RegExp][] = [
    ['tampered', `./#pm=${whole.slice(0, 20)}!${whole.slice(21)}`, /didn’t work/],
    ['truncated', `./#pm=${whole.slice(0, whole.length - 15)}`, /didn’t work/],
    ['not a payload', `./#pm=${code('hello')}`, /didn’t work/],
    ['too big', `./#pm=${code(payload({ match: 'x'.repeat(5000) }))}`, /didn’t work/],
    ['newer', link({ v: 2 }), /newer version/],
    ['unknown address', link({ returnTo: 'https://evil.example/#/t/t1' }), /doesn’t know/],
    ['bad race', link({ raceTo: 500 }), /didn’t work/],
  ];
  for (const [name, url, message] of cases) {
    await page.goto('./');
    await page.goto(url);
    await expect(sheet(page).getByText(message), name).toBeVisible();
    if (name === 'newer') expect(await serious(page), name).toEqual([]);
    await sheet(page).getByRole('button', { name: 'OK' }).click();
    expect(page.url(), name).not.toContain('pm=');
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Matches/ }), name).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
});

test('odd characters in names are cleaned and shown as text', async ({ page }) => {
  await page.goto(
    link({
      players: [
        { id: A, name: 'A\u202Enn <b>' },
        { id: B, name: '🎱 Di' },
      ],
    }),
  );
  await expect(sheet(page).getByText('Ann <b> vs 🎱 Di, race to 2')).toBeVisible();
});

test('with no signal the clock says so and keeps the match; copy still works', async ({
  page,
  context,
}) => {
  await page.goto(link());
  await start(page).click();
  await page.getByRole('button', { name: 'Ann won the rack' }).click();
  await page.getByRole('button', { name: 'Match menu' }).click();
  await sheet(page).getByRole('button', { name: 'Send result', exact: true }).click();
  await context.setOffline(true);
  await sheet(page).getByRole('link', { name: 'Send result' }).click();
  await expect(sheet(page).getByText(/No signal/)).toBeVisible();
  expect(page.url()).not.toContain(ORIGIN);
  expect(await serious(page), 'offline note').toEqual([]);
  await expect(sheet(page).getByRole('textbox', { name: 'Result code' })).toHaveValue(/.+/);
  await context.setOffline(false);
});
