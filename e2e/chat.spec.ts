import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';

const messages = (page: Page) => page.getByRole('log').getByRole('paragraph');

async function ask(page: Page, question: string) {
  const before = await messages(page).count();
  await page.getByRole('textbox').fill(question);
  await page.keyboard.press('Enter');
  await expect(messages(page)).toHaveCount(before + 2);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=password]').fill('e2e family password');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('log')).toBeAttached();
});

test('stays signed in after a refresh, and strangers stay out', async ({ page, browser }) => {
  await page.reload();
  await expect(page.getByRole('log')).toBeAttached();

  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(page.url());
  await stranger.getByLabel('Family password').fill('a wrong guess');
  await stranger.keyboard.press('Enter');
  await expect(stranger.getByRole('alert')).toHaveText('Wrong password.');
  await stranger.context().close();
});

test('an uploaded file can be asked about', async ({ page }) => {
  // The sample plus one item, so that the tests running at the same time still find theirs.
  const sample = await readFile(new URL('../data/sample-inventory.csv', import.meta.url), 'utf8');
  const csv = `${sample.trimEnd()}\n99,Noa,accessories,umbrella,one size,yellow,winter,,car trunk,1,\n`;
  await page.getByRole('button', { name: 'Update list' }).click();
  await page
    .getByLabel('CSV file')
    .setInputFiles({ name: 'inventory.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: 'Replace the list' }).click();
  await expect(page.getByRole('status')).toHaveText('Done. The list now has 21 items.');

  await page.getByRole('button', { name: 'Back' }).click();
  await ask(page, 'umbrella');
  await expect(messages(page).last()).toContainText('umbrella: car trunk');
});

test('the page shrinks to what the keyboard leaves visible', async ({ page }) => {
  // Browsers under test have no on-screen keyboard, so this reports what a phone would.
  await page.evaluate(() => {
    const viewport = window.visualViewport as VisualViewport;
    Object.defineProperty(viewport, 'height', { value: 350 });
    viewport.dispatchEvent(new Event('resize'));
  });
  const input = await page.getByRole('textbox').boundingBox();
  expect((input?.y ?? 0) + (input?.height ?? 0)).toBeLessThanOrEqual(350);
  await expect(page.getByRole('heading')).toBeInViewport();
});

test('answers a question from the inventory', async ({ page }) => {
  await ask(page, 'something for the swimming pool');
  await expect(messages(page).last()).toContainText('swimsuit: storage box 2');
});

test('keeps the chat after a refresh, until a new chat is started', async ({ page }) => {
  await page.getByRole('button', { name: 'What do we have for rain?' }).click();
  await expect(messages(page)).toHaveCount(2);
  await page.reload();
  await expect(messages(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'New chat' }).click();
  await expect(messages(page)).toHaveCount(0);
  await page.reload();
  await expect(messages(page)).toHaveCount(0);
});

test('recovers when the connection drops', async ({ page }) => {
  await page.route('/api/chat', (route) => route.abort(), { times: 1 });
  await page.getByRole('textbox').fill('winter coat');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(messages(page).last()).toContainText('coat: hall closet');
});

test('a long chat shows the newest answer and keeps the input in view', async ({ page }) => {
  for (const question of ['coat', 'shoes', 'dress', 'pajamas', 'jeans', 'x'.repeat(200)]) {
    await ask(page, question);
  }
  await expect(messages(page).last()).toBeInViewport({ ratio: 1 });
  await expect(messages(page).first()).not.toBeInViewport();
  await expect(page.getByRole('textbox')).toBeInViewport({ ratio: 1 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test.describe('on a Hebrew phone', () => {
  test.use({ locale: 'he-IL' });

  test('the page runs right to left and Hebrew questions work', async ({ page }) => {
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await ask(page, 'בגד ים לבריכה');
    await expect(messages(page).last()).toContainText('swimsuit');

    // Your own messages are on the left and the answers on the right, mirrored from English.
    const question = await messages(page).first().boundingBox();
    const answer = await messages(page).last().boundingBox();
    expect(question?.x).toBeLessThan(answer?.x ?? 0);
  });
});
