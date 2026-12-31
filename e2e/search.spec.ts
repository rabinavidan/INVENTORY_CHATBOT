import { expect, test } from '@playwright/test';

test.beforeEach(({ page }) => page.goto('/'));

test('finds shoes by color and size', async ({ page }) => {
  await page.getByLabel('What are you looking for?').fill('blue shoes size 28');
  await page.getByRole('button', { name: 'Search' }).click();

  await expect(page.getByRole('status')).toHaveText('Showing 1 of 1');
  await expect(page.getByRole('listitem')).toContainText('blue ballet flats');
  await expect(page.getByRole('listitem')).toContainText('Where: shoe rack');
});

test('finds the best match for a loose question in Hebrew', async ({ page }) => {
  await page.getByLabel('What are you looking for?').fill('בגד ים לבריכה');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listitem').first()).toContainText('swimsuit');
});

test('says so when nothing matches', async ({ page }) => {
  await page.getByLabel('What are you looking for?').fill('shoes size 99');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Nothing matches.')).toBeVisible();
});

test('the page never scrolls sideways', async ({ page }) => {
  await page.getByLabel('What are you looking for?').fill('something warm for rain');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listitem')).toHaveCount(5);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
