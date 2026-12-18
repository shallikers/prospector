import { expect, test } from '@playwright/test';

interface LevelLabHook {
  ready: boolean;
  current: () => { id: number | string; seed: number; variant: string; monsters: number } | null;
}

const current = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window as unknown as { levelLab: LevelLabHook }).levelLab.current());

/** The level prototypes open on a level, make a new one on Regenerate, and show every level and the extra places. */
test('the level prototypes draw every level, and Regenerate makes a new one', async ({ page }) => {
  // Each level is drawn with the look lab's dug rock, which takes a few seconds a level in a headless browser.
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#levels=level=1&seed=5');
  await page.waitForFunction(() => (window as unknown as { levelLab?: LevelLabHook }).levelLab?.ready === true);
  const first = await current(page);
  expect(first?.id).toBe(1);

  await page.locator('.llab .regenerate').click();
  const second = await current(page);
  expect(second?.seed).not.toBe(first?.seed);

  for (const label of ['5', '10', '11', '12', '14', '16', '17', '19', '20', 'Sanctuary', 'Vault']) {
    await page.locator('.llab .levels button', { hasText: new RegExp(`^${label}$`) }).click();
    const shown = await current(page);
    expect(shown, `level ${label}`).not.toBeNull();
    await expect(page.locator('.llab .notes h2')).toBeVisible();
  }
  await page.locator('.llab [name=text]').check();
  await expect(page.locator('.llab .map')).toBeVisible();
  expect(errors).toEqual([]);
});
