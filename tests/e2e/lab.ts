import { expect, type Page } from '@playwright/test';

/** The look lab's testing aid, as main.ts sets it on the window. */
export interface LabHook {
  ready: boolean;
  prospector: () => { x: number; y: number };
  look: (change: object) => void;
  settings: () => {
    hud: string;
    palette: string;
    lanternRadius: number;
    camera: { view: string };
    walls: { height: string; tops: string };
    colours: Record<string, string>;
    dug: { rounding: number; roughness: number; bumps: number };
    modelSize: number;
    pillar: { waist: number; foot: number; top: number; flare: number };
    wear: { dirt: number; grain: number; damage: number; rubble: number };
  };
  messages: () => string[];
  settle: () => void;
  screenOf: (square: { x: number; y: number }) => { x: number; y: number };
}

type LabWindow = Window & { prospector: LabHook };

/** Open the look lab with fresh settings, and collect any page errors. */
export async function openLab(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => (window as unknown as LabWindow).prospector?.ready === true);
  return errors;
}

export const where = (page: Page) => page.evaluate(() => (window as unknown as LabWindow).prospector.prospector());
export const messages = (page: Page) => page.evaluate(() => (window as unknown as LabWindow).prospector.messages());
export const settings = (page: Page) => page.evaluate(() => (window as unknown as LabWindow).prospector.settings());
export const look = (page: Page, change: object) => page.evaluate((c) => (window as unknown as LabWindow).prospector.look(c), change);

/** Finish every animation, then wait a moment for the frame to draw. */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as LabWindow).prospector.settle());
  await page.waitForTimeout(250);
}

/** Click a square of the map, through the real mouse and input layer. */
export async function clickSquare(page: Page, square: { x: number; y: number }): Promise<void> {
  await settle(page);
  const point = await page.evaluate((s) => (window as unknown as LabWindow).prospector.screenOf(s), square);
  await page.mouse.click(point.x, point.y);
}

/** Press keys one at a time, as a player would. */
export async function press(page: Page, ...keys: string[]): Promise<void> {
  for (const key of keys) {
    await page.keyboard.press(key);
    await page.waitForTimeout(40);
  }
}

export async function expectAt(page: Page, square: { x: number; y: number }): Promise<void> {
  await expect.poll(() => where(page)).toEqual(square);
}
