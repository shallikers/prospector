import lookLab from '../data/lookLab.json';
import type { Knowledge } from '../rules/sight';
import type { Tile } from '../rules/tileMap';
import type { LookSettings } from './lookSettings';

/** How a square is drawn: how bright, and how much of its colour is kept, both from 0 to 1 or more. */
export interface Shade {
  readonly brightness: number;
  readonly saturation: number;
}

/** Unexplored squares are not drawn at all, so they stay black. */
export const HIDDEN: Shade = { brightness: 0, saturation: 0 };

/**
 * How bright and how colourful a square is drawn.
 *
 * - In view: a lit room's baked light, or the dark's own ambient level,
 *   whichever is brighter than the lantern's pool at that distance.
 * - Remembered: dim and colourless, as the settings ask.
 * - Unexplored: not drawn.
 *
 * @param distance How far the square is from the prospector, in squares.
 */
export function shadeFor(tile: Tile, knowledge: Knowledge, distance: number, settings: LookSettings): Shade {
  if (knowledge === 'unseen') return HIDDEN;
  if (knowledge === 'remembered') return { brightness: settings.memory.brightness, saturation: settings.memory.colour };
  const ambient = tile.lit
    ? settings.light.litRoom
    : tile.area === 'darkRoom'
      ? settings.light.darkRoom
      : settings.light.corridor;
  // Whatever is in view is always drawn brighter than what is only remembered, as the requirements fix.
  const floor = settings.memory.brightness * lookLab.lantern.visibleOverMemory;
  return { brightness: Math.max(ambient, lanternLight(distance, settings.lanternRadius), floor), saturation: 1 };
}

/** The lantern's light at a distance: full at the prospector's feet, fading to nothing just past its radius. */
export function lanternLight(distance: number, radius: number): number {
  const reach = radius + 1;
  if (distance >= reach) return 0;
  const fall = distance / reach;
  return lookLab.lantern.strength * (1 - fall * fall);
}
