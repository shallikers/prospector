import { test } from '@playwright/test';
import palettes from '../../src/data/palettes.json' with { type: 'json' };
import { look, openLab, press, settle } from './lab';

/**
 * Screenshots for the pull request: each HUD layout and each palette.
 * These are not part of the light gate. Run them with:
 *   npm run test:e2e -- tests/e2e/screenshots.spec.ts
 * They are saved in the screenshots folder, which is not committed.
 */

/** Walk to the lit room's doorway, where the room, the corridor and a rat are all in view. */
async function standInDoorway(page: import('@playwright/test').Page): Promise<void> {
  await press(page, 'l', 'l', 'l', 'u', 'u', 'l');
  await settle(page);
}

for (const hud of ['classic', 'modern', 'hybrid'] as const) {
  test(`HUD layout: ${hud}`, async ({ page }) => {
    await openLab(page);
    await look(page, { hud, letters: true });
    await standInDoorway(page);
    await page.screenshot({ path: `screenshots/hud-${hud}.png` });
  });
}

for (const palette of Object.keys(palettes.palettes)) {
  test(`palette: ${palette}`, async ({ page }) => {
    await openLab(page);
    await look(page, { palette, hud: 'hybrid' });
    await standInDoorway(page);
    await page.screenshot({ path: `screenshots/palette-${palette}.png` });
  });
}

test('the settings panel, open', async ({ page }) => {
  await openLab(page);
  await page.click('#look-button');
  await settle(page);
  await page.screenshot({ path: 'screenshots/settings-panel.png' });
});

test('top-down camera, full walls and the dark room with the gem and chasm', async ({ page }) => {
  await openLab(page);
  await look(page, { camera: { view: 'topDown', perspective: false }, walls: { height: 'full' }, grid: { reach: true } });
  await press(page, 'l', 'l', 'l', 'l', 'l', 'k', 'k', ...Array<string>(18).fill('l'), 'j', 'j');
  await settle(page);
  await page.screenshot({ path: 'screenshots/top-down-dark-room.png' });
  await look(page, { camera: { view: 'tilted', tilt: 60, perspective: true }, walls: { height: 'low' } });
  await settle(page);
  await page.screenshot({ path: 'screenshots/tilted-dark-room.png' });
});
