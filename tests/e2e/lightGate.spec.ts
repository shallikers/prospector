import { expect, test } from '@playwright/test';
import { clickSquare, expectAt, look, messages, openLab, press, settings } from './lab';
import { expectScreen, openGame, openNeighbour, tapSquare, turn, where } from './stage0';

/**
 * The light gate's short scripted play. It runs on every pull request:
 * the game starts from its front page and plays a few turns by key, tap
 * and console key; and the look lab starts, the prospector walks with each kind of control,
 * a setting changes live, and nothing goes wrong on the way.
 */
test('the game starts, and plays a few turns by key, tap and console key', async ({ page }) => {
  const errors = await openGame(page);
  await expectScreen(page, 'start');
  await page.getByRole('button', { name: 'New run' }).click();
  await expectScreen(page, 'play');

  // A key: search takes a turn.
  const t0 = await turn(page);
  await page.keyboard.press('s');
  await expect.poll(() => turn(page)).toBe(t0 + 1);

  // A tap on the next square steps there.
  const next = await openNeighbour(page);
  await tapSquare(page, next);
  await expect.poll(() => where(page)).toEqual(next);

  // A console key: the bag opens and closes.
  await page.locator('#actions [data-key="bag"]').click();
  await expect(page.getByRole('dialog', { name: 'Bag' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('the look lab starts and plays a short scripted walk without errors', async ({ page }) => {
  const errors = await openLab(page);
  await expect(page.locator('#game')).toBeVisible();
  await expectAt(page, { x: 8, y: 5 });

  // Arrow keys, the Hack keys and the number pad all move the prospector.
  await press(page, 'ArrowRight', 'l', 'Numpad6');
  await expectAt(page, { x: 11, y: 5 });
  expect(await messages(page)).toContain('There is a bottle of fizzy blue stuff here.');
  await press(page, 'y', 'Numpad7');
  await expectAt(page, { x: 9, y: 3 });

  // Walking into a wall is refused.
  await press(page, 'k', 'k');
  await expectAt(page, { x: 9, y: 2 });

  // Click to move: walk across the room to the doorway, then into the corridor.
  await clickSquare(page, { x: 13, y: 3 });
  await expectAt(page, { x: 13, y: 3 });
  await clickSquare(page, { x: 16, y: 3 });
  await expectAt(page, { x: 16, y: 3 });
  expect(await messages(page)).toContain('You enter a narrow passage.');

  // The settings panel opens, and a change shows at once with no reload.
  await page.click('#look-button');
  await expect(page.locator('#panel')).toBeVisible();
  await page.getByLabel('HUD layout').selectOption('classic');
  await expect(page.locator('#app')).toHaveClass(/hud-classic/);
  await look(page, { camera: { view: 'topDown' }, palette: 'mossyDeep', letters: true });
  expect((await settings(page)).palette).toBe('mossyDeep');
  await expectAt(page, { x: 16, y: 3 });

  expect(errors).toEqual([]);
});

test('presets can be saved, loaded again and compared', async ({ page }) => {
  const errors = await openLab(page);
  await page.click('#look-button');

  await look(page, { hud: 'modern', lanternRadius: 6 });
  await page.fill('#preset-name', 'Bright lantern');
  await page.click('#preset-save');
  await look(page, { hud: 'classic', lanternRadius: 2 });
  await page.fill('#preset-name', 'Dim lantern');
  await page.click('#preset-save');

  // Load the first again.
  await page.locator('#preset-list').selectOption('Bright lantern');
  await page.click('#preset-load');
  expect(await settings(page)).toMatchObject({ hud: 'modern', lanternRadius: 6 });

  // Compare flips between the two.
  await page.locator('#compare-a').selectOption('Dim lantern');
  await page.locator('#compare-b').selectOption('Bright lantern');
  await page.click('#compare-flip');
  expect((await settings(page)).lanternRadius).toBe(2);
  await page.click('#compare-flip');
  expect((await settings(page)).lanternRadius).toBe(6);

  // Presets last between visits.
  await page.reload();
  await page.click('#look-button');
  await expect(page.locator('#preset-list option')).toHaveText(['Bright lantern', 'Dim lantern']);
  expect(errors).toEqual([]);
});

test('every wall height, both top styles and a surface colour draw live without errors', async ({ page }) => {
  const errors = await openLab(page);
  await page.click('#look-button');
  for (const height of ['tall', 'full', 'half', 'low'] as const) {
    for (const tops of ['fade', 'hard'] as const) {
      await look(page, { walls: { height, tops } });
      expect((await settings(page)).walls).toEqual({ height, tops });
    }
  }
  await look(page, { colours: { roomWall: '#884422' } });
  expect((await settings(page)).colours).toMatchObject({ roomWall: '#884422' });
  // Walk to the doorway and out into the corridor, where the walls are rock.
  await page.click('#look-button');
  // The same route as the scripted walk, so the rat is in the same place.
  await press(page, 'l', 'l', 'l', 'y', 'y', 'k', 'k');
  await expectAt(page, { x: 9, y: 2 });
  await clickSquare(page, { x: 13, y: 3 });
  await expectAt(page, { x: 13, y: 3 });
  await clickSquare(page, { x: 16, y: 3 });
  await expectAt(page, { x: 16, y: 3 });
  expect(errors).toEqual([]);
});

test('the dug corridors and the cave draw, reshape live, and Escape starts the level again', async ({ page }) => {
  const errors = await openLab(page);
  // Out of the room by its south door, down the rough corridor and the hewn branch, into the raw cave with the pillar.
  await press(page, 'j', 'j', 'j', 'j', 'n', 'j', 'j', 'j');
  await expectAt(page, { x: 9, y: 13 });
  expect(await messages(page)).toContain('You enter a narrow passage.');

  // The pillar stands at 9,15: it blocks the way.
  await press(page, 'j', 'j');
  await expectAt(page, { x: 9, y: 14 });

  // The dug rock and the pillar reshape live as their sliders change.
  await look(page, { dug: { rounding: 0.6, roughness: 0.3, bumps: 0 }, pillar: { waist: 0.06, foot: 0.5, top: 0.5, flare: 0.8 } });
  expect((await settings(page)).dug).toEqual({ rounding: 0.6, roughness: 0.3, bumps: 0 });
  expect((await settings(page)).pillar).toEqual({ waist: 0.06, foot: 0.5, top: 0.5, flare: 0.8 });

  // Escape starts the level again, back at the start, with the settings kept.
  await Promise.all([page.waitForEvent('load'), page.keyboard.press('Escape')]);
  await page.waitForFunction(() => (window as unknown as { prospector?: { ready: boolean } }).prospector?.ready === true);
  await expectAt(page, { x: 8, y: 5 });
  expect((await settings(page)).dug.rounding).toBe(0.6);
  expect(errors).toEqual([]);
});
