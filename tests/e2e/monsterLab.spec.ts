import { expect, test } from '@playwright/test';

interface MonsterLabHook {
  ready: boolean;
  show: (id: string, options?: { pack?: boolean; light?: string; level?: number }) => void;
  count: () => number;
}

/** The monster lab opens, shows a monster with its card, and shows a whole group on request. */
test('the monster lab shows one monster, then its group, without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#monsters=minotaur');
  await page.waitForFunction(() => (window as unknown as { monsterLab?: MonsterLabHook }).monsterLab?.ready === true);
  await expect(page.locator('.mlab .card h2')).toContainText('minotaur');
  expect(await page.evaluate(() => (window as unknown as { monsterLab: MonsterLabHook }).monsterLab.count())).toBe(1);

  await page.evaluate(() => (window as unknown as { monsterLab: MonsterLabHook }).monsterLab.show('sewer-rat', { pack: true, light: 'lantern', level: 4 }));
  await expect(page.locator('.mlab .card h2')).toContainText('sewer rat');
  expect(await page.evaluate(() => (window as unknown as { monsterLab: MonsterLabHook }).monsterLab.count())).toBeGreaterThan(1);
  await page.locator('.mlab aside button', { hasText: 'the Gloam' }).click();
  await expect(page.locator('.mlab .card h2')).toContainText('Gloam');
  expect(errors).toEqual([]);
});
