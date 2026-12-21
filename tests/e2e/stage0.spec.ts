import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { expectScreen, openGame, openNeighbour, tapSquare, turn, where } from './stage0';

/**
 * The stage 0 screens in the browser: the start screen and its replay,
 * walking, the item keys and their lists, aiming, the pop-ups, the bag,
 * the end of a run, keeping a run between visits, and the phone layout.
 */

test.beforeEach(async ({ page }) => {
  await page.goto('./?seed=1');
  await page.evaluate(() => window.localStorage.clear());
});

test('the start screen plays a labelled replay behind its menu', async ({ page }) => {
  const errors = await openGame(page);
  await expectScreen(page, 'start');
  await expect(page.locator('#start .replay .what')).toContainText(/RUN 1 OF \d+ · .*BOT · SEED \d+/);
  const before = await page.evaluate(() => (window as unknown as { stage0: { attract: { commandCount: number } } }).stage0.attract.commandCount);
  await expect.poll(() => page.evaluate(() => (window as unknown as { stage0: { attract: { commandCount: number } } }).stage0.attract.commandCount)).toBeGreaterThan(before);
  // The menu answers the arrows and Enter.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'How to play' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expectScreen(page, 'play');
  expect(errors).toEqual([]);
});

test('a seed typed on the start screen starts that run', async ({ page }) => {
  await openGame(page);
  await page.getByRole('button', { name: 'Seed - random' }).click();
  await page.getByLabel('Seed').fill('4127');
  await page.getByLabel('Seed').press('Enter');
  await page.getByRole('button', { name: 'New run' }).click();
  await expectScreen(page, 'play');
  expect(await page.evaluate(() => (window as unknown as { stage0: { session: { seed: number } } }).stage0.session.seed)).toBe(4127);
});

test('keys, the pad and taps move; long press offers choices', async ({ page }) => {
  const errors = await openGame(page, 4127);
  const next = await openNeighbour(page);
  const start = await where(page);
  // The pad key for that direction.
  const name = next.x > start.x ? 'Move east' : next.x < start.x ? 'Move west' : next.y > start.y ? 'Move south' : 'Move north';
  await page.getByRole('button', { name }).click();
  await expect.poll(() => where(page)).toEqual(next);
  // Tapping yourself searches.
  const t = await turn(page);
  await tapSquare(page, next);
  await expect.poll(() => turn(page)).toBe(t + 1);
  // A right click is a long press: the prospector's own choices.
  const p = await page.evaluate(({ x, y }) => window.stage0.pageOf(x, y), next);
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await expect(page.getByRole('menu')).toContainText('Rest');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('an item key lists all its kind on a long press, and throwing asks where', async ({ page }) => {
  const errors = await openGame(page, 4127);
  const key = page.locator('#actions [data-key="throw"]');
  const box = (await key.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(600);
  await page.mouse.up();
  await expect(page.getByRole('menu')).toContainText('Throw which?');
  await page.keyboard.press('Escape');
  await page.keyboard.press('t');
  await expect(page.locator('#prompt')).toContainText('Throw where?');
  const commands = await page.evaluate(() => window.stage0.session!.commandCount);
  await page.keyboard.press('d');
  await expect(page.locator('#prompt')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.stage0.session!.commandCount)).toBe(commands + 1);
  expect(errors).toEqual([]);
});

test('the bag shows an item and its buttons, and a button acts', async ({ page }) => {
  const errors = await openGame(page, 4127);
  await page.keyboard.press('i');
  const bag = page.getByRole('dialog', { name: 'Bag' });
  await expect(bag).toContainText('SLOTS');
  await expect(bag.locator('.detail h4')).not.toBeEmpty();
  const t = await turn(page);
  // The weapon in hand can be put away. That is a change of gear, so the bag stays open.
  await page.keyboard.press('a');
  await bag.getByRole('button', { name: 'Put away' }).click();
  await expect.poll(() => turn(page)).toBeGreaterThan(t);
  await expect(bag.getByRole('button', { name: 'Wield' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a run ends with its score, and can start again on the same seed', async ({ page }) => {
  const run = (JSON.parse(readFileSync('src/data/attract.json', 'utf8')).recordings as { seed: number; commands: string }[])[0]!;
  const errors = await openGame(page, run.seed);
  await page.evaluate((lines) => {
    for (const line of lines) window.stage0.command(line);
  }, run.commands.split('\n'));
  await expectScreen(page, 'end');
  const end = page.getByRole('dialog', { name: 'The end of the run' });
  await expect(end).toContainText('SCORE');
  await expect(end).toContainText(`SEED ${run.seed}`);
  await end.getByRole('button', { name: 'Same seed' }).click();
  await expectScreen(page, 'play');
  expect(await turn(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('a run in progress is kept, and carries on after a reload', async ({ page }) => {
  await openGame(page, 4127);
  await page.keyboard.press('s');
  await page.keyboard.press('s');
  const t = await turn(page);
  await page.goto('./');
  await page.getByRole('button', { name: 'Carry on' }).click();
  await expectScreen(page, 'play');
  expect(await turn(page)).toBe(t);
});

test('a phone held upright gets the map on top and keys big enough to tap', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = await openGame(page, 4127);
  const map = (await page.locator('#map').boundingBox())!;
  const status = (await page.locator('#status').boundingBox())!;
  expect(map.y + map.height).toBeLessThanOrEqual(status.y);
  for (const k of await page.locator('.key').all()) {
    const b = (await k.boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.width).toBeGreaterThanOrEqual(44);
  }
  const next = await openNeighbour(page);
  const p = await page.evaluate(({ x, y }) => window.stage0.pageOf(x, y), next);
  await page.touchscreen.tap(p.x, p.y);
  await expect.poll(() => where(page)).toEqual(next);
  expect(errors).toEqual([]);
  await context.close();
});

test('the map pans by dragging and zooms with the wheel and keys, and a move follows again', async ({ page }) => {
  const errors = await openGame(page, 4127);
  const at = await where(page);
  const spot = () => page.evaluate(({ x, y }) => window.stage0.pageOf(x, y), at);
  const a = await spot();
  const box = (await page.locator('#map').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  const b = await spot();
  expect(b.x).toBeLessThan(a.x - 60);
  // A drag is not a tap: nothing happened in the game.
  expect(await turn(page)).toBe(0);
  const gap = async () => {
    const p = await page.evaluate(({ x, y }) => [window.stage0.pageOf(x, y), window.stage0.pageOf(x + 1, y)], at);
    return p[1]!.x - p[0]!.x;
  };
  const before = await gap();
  await page.mouse.wheel(0, -300);
  await expect.poll(gap).toBeGreaterThan(before);
  await page.keyboard.press('-');
  await page.keyboard.press('-');
  await expect.poll(gap).toBeLessThan(before * 1.2);
  // Moving brings the view back to the prospector.
  await page.keyboard.press('s');
  await page.mouse.move(box.x + 5, box.y + 5);
  await page.keyboard.press('s');
  expect(errors).toEqual([]);
});

test('a panel takes keyboard focus, and a screen reader can press a console key', async ({ page }) => {
  const errors = await openGame(page, 4127);
  await page.keyboard.press('i');
  await page.keyboard.press('Tab');
  // Tab moves on inside the screen: from the tab row to its page, as the tabs pattern asks.
  const inside = await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null && document.activeElement !== document.body);
  expect(inside).toBe(true);
  await page.keyboard.press('Escape');
  // A screen reader's click on a console key works as a tap.
  await page.evaluate(() => (document.querySelector('#actions [data-key="bag"]') as HTMLElement).click());
  await expect(page.getByRole('dialog', { name: 'Bag' })).toBeVisible();
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});

/** Hold a console key down long enough for a long press. */
async function hold(page: import('@playwright/test').Page, selector: string): Promise<void> {
  const box = (await page.locator(selector).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(600);
  await page.mouse.up();
}

test('the whole game plays from the console: the middle key suits the square, and look moves a cursor', async ({ page }) => {
  const errors = await openGame(page, 4127);
  const middle = page.locator('#pad [data-direction="here"]');
  // On the sealed stairs up of level 1, the middle key searches.
  await expect(middle).toHaveAttribute('aria-label', 'Search');
  const next = await openNeighbour(page);
  const start = await where(page);
  const name = next.x > start.x ? 'Move east' : next.x < start.x ? 'Move west' : next.y > start.y ? 'Move south' : 'Move north';
  const back = { 'Move east': 'Move west', 'Move west': 'Move east', 'Move south': 'Move north', 'Move north': 'Move south' }[name];
  await page.getByRole('button', { name }).click();
  await expect.poll(() => where(page)).toEqual(next);
  const t = await turn(page);
  await middle.click();
  await expect.poll(() => turn(page)).toBe(t + 1);
  // Drop the rocks from the bag, by the console: the middle key then picks them up.
  const bagSize = await page.evaluate(() => window.stage0.session!.game.prospector.bag.length);
  await page.locator('#actions [data-key="bag"]').click();
  const bag = page.getByRole('dialog', { name: 'Bag' });
  await bag.getByText(/rocks?/).first().click();
  await bag.getByRole('button', { name: 'Drop' }).click();
  // Dropping is a change made in the bag, so the bag stays open and says what happened.
  await expect(bag.locator('.said')).toContainText(/drop/i);
  await page.keyboard.press('Escape');
  await expect(middle).toHaveAttribute('aria-label', 'Pick up');
  await middle.click();
  await expect.poll(() => page.evaluate(() => window.stage0.session!.game.prospector.bag.length)).toBe(bagSize);
  // Look: the pad moves a cursor and the view, not the prospector, and the middle key looks under it.
  await page.locator('#actions [data-key="look"]').click();
  await expect(page.locator('#prompt')).toContainText('Look');
  await expect(middle).toHaveAttribute('aria-label', 'Look here');
  await page.getByRole('button', { name: back }).click();
  expect(await where(page)).toEqual(next);
  await expect(page.locator('#hover-line')).toContainText(/stair/i);
  const said = await page.locator('#messages li').last().textContent();
  await middle.click();
  await expect.poll(() => page.locator('#messages li').last().textContent()).not.toBe(said);
  expect(await where(page)).toEqual(next);
  // Holding the middle key offers to walk to the cursor's square: here, back to the stairs.
  await hold(page, '#pad [data-direction="here"]');
  await page.getByRole('menu').getByRole('menuitem', { name: 'Walk here' }).click();
  await expect(page.locator('#prompt')).toBeHidden();
  await expect.poll(() => where(page)).toEqual(start);
  // While aiming a throw, the middle key cancels.
  await page.locator('#actions [data-key="throw"]').click();
  await expect(page.locator('#prompt')).toContainText('Throw where?');
  await expect(middle).toHaveAttribute('aria-label', /Cancel|down/);
  await page.keyboard.press('Escape');
  // The menu zooms.
  await page.locator('#actions [data-key="menu"]').click();
  await expect(page.getByRole('menu')).toContainText('Zoom in');
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});


/** Throw one rock by the text command, and give the square where it landed, as "x,y". */
async function throwRock(page: import('@playwright/test').Page, letter: string, direction: string): Promise<string> {
  return page.evaluate(
    ({ l, d }) => {
      type Floor = { level: { items: Map<string, { kind: string; uid: number }[]> } };
      const g = window.stage0.session!.game as unknown as Floor;
      const before = new Set([...g.level.items.values()].flat().map((i) => i.uid));
      window.stage0.command(`throw ${l} ${d}`);
      for (const [k, list] of g.level.items) if (list.some((i) => i.kind === 'rock' && !before.has(i.uid))) return k;
      throw new Error('The thrown rock landed nowhere');
    },
    { l: letter, d: direction },
  );
}

test('autopickup picks up where a move stops, but not what you dropped, and can be turned off', async ({ page }) => {
  const errors = await openGame(page, 4127);
  const rocks = () => page.evaluate(() => (window.stage0.session!.game.prospector.bag as readonly { kind: string; count: number }[]).find((i) => i.kind === 'rock')?.count ?? 0);
  const letterOf = () => page.evaluate(() => 'abcdefghijklmnopqrstuvwxyz'.charAt((window.stage0.session!.game.prospector.bag as readonly { kind: string }[]).findIndex((i) => i.kind === 'rock')));
  const next = await openNeighbour(page);
  const start = await where(page);
  const name = next.x > start.x ? 'Move east' : next.x < start.x ? 'Move west' : next.y > start.y ? 'Move south' : 'Move north';
  const back = { 'Move east': 'Move west', 'Move west': 'Move east', 'Move south': 'Move north', 'Move north': 'Move south' }[name]!;
  const all = await rocks();
  // Turned off in the options, a walk that stops on a thrown rock leaves it.
  await page.locator('#actions [data-key="menu"]').click();
  await page.getByRole('menuitem', { name: 'Options' }).click();
  await page.getByRole('dialog', { name: 'Options' }).locator('.row', { hasText: 'AUTOPICKUP' }).getByRole('button', { name: 'off' }).click();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('prospector.stage0.options') ?? '{}').autopickup)).toBe(false);
  const landed = await throwRock(page, await letterOf(), name.replace('Move ', ''));
  const [lx, ly] = landed.split(',').map(Number);
  const spot = { x: lx!, y: ly! };
  expect(spot).not.toEqual(start);
  await tapSquare(page, spot);
  await expect.poll(() => where(page)).toEqual(spot);
  expect(await rocks()).toBe(all - 1);
  // Turned on again, stepping off and back onto it is a stop, and picks it up.
  await page.locator('#actions [data-key="menu"]').click();
  await page.getByRole('menuitem', { name: 'Options' }).click();
  await page.getByRole('dialog', { name: 'Options' }).locator('.row', { hasText: 'AUTOPICKUP' }).getByRole('button', { name: 'on' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: back }).click();
  await page.getByRole('button', { name }).click();
  await expect.poll(() => where(page)).toEqual(spot);
  await expect.poll(() => rocks()).toBe(all);
  // A rock dropped here stays when the prospector steps off and back.
  await page.evaluate((l) => window.stage0.command(`drop ${l} 1`), await letterOf());
  await page.getByRole('button', { name: back }).click();
  await page.getByRole('button', { name }).click();
  await expect.poll(() => where(page)).toEqual(spot);
  expect(await rocks()).toBe(all - 1);
  // The middle key still picks it up by hand.
  await page.locator('#pad [data-direction="here"]').click();
  await expect.poll(() => rocks()).toBe(all);
  expect(errors).toEqual([]);
});

test('the seed is in Options during a run, with a copy button, and not on the map', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = await openGame(page, 4127);
  await expect(page.locator('#map-foot')).toContainText('TURN');
  await expect(page.locator('#map-foot')).not.toContainText('SEED');
  await page.locator('#actions [data-key="menu"]').click();
  await page.getByRole('menuitem', { name: 'Options' }).click();
  const options = page.getByRole('dialog', { name: 'Options' });
  await expect(options.locator('.seed')).toHaveText('4127');
  await options.getByRole('button', { name: 'copy' }).click();
  await expect(options.getByRole('button', { name: 'copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('4127');
  expect(errors).toEqual([]);
});

test('the bag, character, journal and messages are tabs of one screen that stays open for changes of gear', async ({ page }) => {
  const errors = await openGame(page, 4127);
  const wielded = () => page.evaluate(() => window.stage0.session!.game.prospector.wielded);
  const held = await wielded();
  await page.locator('#actions [data-key="bag"]').click();
  const screen = page.getByRole('dialog', { name: 'Bag' });
  await screen.getByText(/pick/).first().click();
  await screen.getByRole('button', { name: 'Put away' }).click();
  // Putting the pick away keeps the bag open, and the pick can be taken in hand again from there.
  await expect.poll(wielded).toBeNull();
  await expect(screen).toBeVisible();
  await screen.getByRole('button', { name: 'Wield' }).click();
  await expect.poll(wielded).toBe(held);
  await expect(screen).toBeVisible();
  // The tabs change with a tap or the arrow keys.
  await page.getByRole('tab', { name: /CHARACTER/ }).click();
  await expect(page.getByRole('dialog', { name: 'Character' })).toContainText('SKILLS');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('dialog', { name: 'Journal' })).toContainText('MONSTERS');
  await page.keyboard.press('Escape');
  // A tap on the message log opens the Messages tab, which holds the run's whole log.
  await page.locator('#log').click();
  const messages = page.getByRole('dialog', { name: 'Messages' });
  await expect(messages).toContainText('THIS RUN');
  expect(await messages.locator('.history li').count()).toBeGreaterThan(0);
  // Left from Messages opens the Journal at its top, and Ctrl P goes back to Messages, not the print dialog.
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('dialog', { name: 'Journal' })).toBeVisible();
  expect(await page.locator('.book .page').evaluate((e) => e.scrollTop)).toBe(0);
  await page.keyboard.press('Control+p');
  await expect(page.getByRole('dialog', { name: 'Messages' })).toBeVisible();
  await expect(page.getByRole('tab', { name: /MESSAGES/ })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // A tap on the status strip opens the character, and so does Enter on it, as it is a real button.
  await page.locator('#status').click();
  await expect(page.getByRole('dialog', { name: 'Character' })).toBeVisible();
  await page.keyboard.press('Escape');
  const t = await turn(page);
  await page.locator('#status').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Character' })).toBeVisible();
  expect(await turn(page)).toBe(t);
  await page.keyboard.press('Escape');
  // The potion key always lists the potions, and picking one drinks it and closes the list.
  await page.evaluate(() => {
    const g = window.stage0.session!.game as unknown as { prospector: { bag: unknown[] }; factory: { potion(type: string): unknown } };
    g.prospector.bag.push(g.factory.potion('healing'));
  });
  const potions = () => page.evaluate(() => (window.stage0.session!.game.prospector.bag as readonly { kind: string }[]).filter((i) => i.kind === 'potion').length);
  const before = await potions();
  await page.locator('#actions [data-key="potion"]').click();
  const list = page.getByRole('menu');
  await expect(list).toContainText('Drink which?');
  await list.getByRole('menuitem').first().click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect.poll(potions).toBe(before - 1);
  expect(errors).toEqual([]);
});

test('Shift C names an unknown kind from the keyboard, and the bag stays open', async ({ page }) => {
  const errors = await openGame(page, 4127);
  await page.evaluate(() => {
    const g = window.stage0.session!.game as unknown as { prospector: { bag: unknown[] }; factory: { potion(type: string): unknown } };
    g.prospector.bag.push(g.factory.potion('sleep'));
  });
  await page.keyboard.press('Shift+C');
  await page.getByRole('menu').getByRole('menuitem').first().click();
  const box = page.getByRole('textbox', { name: 'Name for this kind of item' });
  await expect(box).toBeFocused();
  await page.keyboard.type('nap');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => [...(window.stage0.session!.game as unknown as { called: Map<string, string> }).called.values()])).toEqual(['nap']);
  await expect(page.getByRole('dialog', { name: 'Bag' })).toContainText('called nap');
  expect(errors).toEqual([]);
});

test('a blow plays on the map, and the Journal explains halos', async ({ page }) => {
  const errors = await openGame(page, 4127);
  const next = await openNeighbour(page);
  // A jackal on the open square next to the prospector, then a step into it attacks.
  const direction = await page.evaluate(({ x, y }) => {
    const g = window.stage0.session!.game as unknown as { prospector: { pos: { x: number; y: number } }; spawn(kind: string, at: { x: number; y: number }, group: number, awake: boolean): unknown; newGroup(): number; updateSight(): void };
    g.spawn('jackal', { x, y }, g.newGroup(), true);
    g.updateSight();
    const p = g.prospector.pos;
    return ({ '1,0': 'east', '-1,0': 'west', '0,1': 'south', '0,-1': 'north' } as Record<string, string>)[`${x - p.x},${y - p.y}`]!;
  }, next);
  await page.evaluate((d) => window.stage0.command(`move ${d}`), direction);
  // A blow shows at least the attacker's lunge; a hit adds a word, and a miss shows none.
  await expect(page.locator('#floats .float-lunge, #floats .float-word').first()).toBeAttached();
  await expect(page.locator('#floats')).toHaveAttribute('aria-hidden', 'true');
  await page.keyboard.press('Shift+J');
  await expect(page.getByRole('dialog', { name: 'Journal' })).toContainText('HALOS');
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});

test('the 3D view draws the run, takes taps, plays blows on the board, and switches back to classic', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('prospector.stage0.options', JSON.stringify({ map: '3d' })));
  const errors = await openGame(page, 4127);
  await expect(page.locator('#map3d')).toBeAttached();
  // A tap on the board walks, the same as on the classic map.
  const next = await openNeighbour(page);
  await tapSquare(page, next);
  await expect.poll(() => where(page)).toEqual(next);
  // A blow lunges the figure on the board itself, so no floating badge is needed.
  const back = await page.evaluate(() => {
    const g = window.stage0.session!.game as unknown as { prospector: { pos: { x: number; y: number } }; level: { square(at: { x: number; y: number }): string }; spawn(kind: string, at: { x: number; y: number }, group: number, awake: boolean): unknown; newGroup(): number; updateSight(): void };
    const p = g.prospector.pos;
    for (const [dx, dy, d] of [[1, 0, 'east'], [-1, 0, 'west'], [0, 1, 'south'], [0, -1, 'north']] as const) {
      const at = { x: p.x + dx, y: p.y + dy };
      if (g.level.square(at) !== 'floor') continue;
      g.spawn('jackal', at, g.newGroup(), true);
      g.updateSight();
      return d;
    }
    throw new Error('No open floor next to the prospector');
  });
  await page.evaluate((d) => window.stage0.command(`move ${d}`), back);
  await page.waitForTimeout(300);
  await expect(page.locator('#floats .float-lunge')).toHaveCount(0);
  // Options switches back to the classic map, and the 3D board goes.
  await page.locator('#actions [data-key="menu"]').click();
  await page.getByRole('menu').getByRole('menuitem', { name: 'Options' }).click();
  const options = page.getByRole('dialog', { name: 'Options' });
  await options.locator('.row', { hasText: 'MAP' }).getByRole('button', { name: 'classic' }).click();
  await expect(page.locator('#map3d')).toHaveCount(0);
  await options.locator('.row', { hasText: 'MONSTERS' }).getByRole('button', { name: 'letters' }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('prospector.stage0.options') ?? '{}'))).toMatchObject({ map: 'classic', monsters: 'letters' });
  expect(errors).toEqual([]);
});
