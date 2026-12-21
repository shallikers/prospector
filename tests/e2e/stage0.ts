import { type Page, expect } from '@playwright/test';

/** Helpers for the stage 0 browser tests, through the page's test hook (window.stage0). */

interface Hook {
  readonly screen: string;
  readonly session: {
    readonly game: {
      turn: number;
      depth: number;
      ending: unknown;
      readonly prospector: { readonly pos: { x: number; y: number }; readonly bag: readonly unknown[]; readonly wielded: number | null };
      readonly level: { walkable(at: { x: number; y: number }): boolean; square(at: { x: number; y: number }): string };
    };
    readonly commandCount: number;
  } | null;
  pageOf(x: number, y: number): { x: number; y: number };
  command(line: string): boolean;
}

declare global {
  interface Window {
    stage0: Hook;
  }
}

/** Open the game, collecting any page errors. With a seed, a run starts at once. */
export async function openGame(page: Page, seed?: number): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(seed === undefined ? './' : `./?seed=${seed}`);
  await page.waitForFunction(() => window.stage0 !== undefined);
  return errors;
}

export async function where(page: Page): Promise<{ x: number; y: number }> {
  return page.evaluate(() => ({ ...window.stage0.session!.game.prospector.pos }));
}

export async function turn(page: Page): Promise<number> {
  return page.evaluate(() => window.stage0.session!.game.turn);
}

/** A walkable floor square next to the prospector, and the direction to it. */
export async function openNeighbour(page: Page): Promise<{ x: number; y: number }> {
  return page.evaluate(() => {
    const g = window.stage0.session!.game;
    const p = g.prospector.pos;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const at = { x: p.x + dx, y: p.y + dy };
      if (g.level.square(at) === 'floor') return at;
    }
    throw new Error('No open floor next to the prospector');
  });
}

/** Tap a map square, as a finger or a click would. */
export async function tapSquare(page: Page, at: { x: number; y: number }): Promise<void> {
  const p = await page.evaluate(({ x, y }) => window.stage0.pageOf(x, y), at);
  await page.mouse.click(p.x, p.y);
}

export async function expectScreen(page: Page, screen: string): Promise<void> {
  await expect.poll(() => page.evaluate(() => window.stage0.screen)).toBe(screen);
}
