import tiles from '../data/tiles.json';
import { ITEMS } from '../rules/game/data';
import type { Game } from '../rules/game/game';
import type { Item } from '../rules/game/items';

/**
 * Colours for the tile view, from the tiles data file. Items show the
 * colour of their appearance: a fizzy blue potion is blue, an oak wand is
 * brown. Remembered squares are drawn dim and colourless.
 */

export const TILES = tiles;

const WORDS = tiles.colourWords as Readonly<Record<string, string>>;
const MONSTERS = tiles.monsters as Readonly<Record<string, string>>;

/** The colour a few words name, such as "fizzy blue" or "twisted silver". The last colour word wins. */
export function colourOfWords(words: string, fallback = tiles.itemDefault): string {
  const found = words
    .toLowerCase()
    .split(/[\s-]+/)
    .map((w) => WORDS[w])
    .filter((c): c is string => c !== undefined);
  return found[found.length - 1] ?? fallback;
}

export function monsterColour(kind: string): string {
  return MONSTERS[kind] ?? tiles.monsterDefault;
}

/** An item's colour, by what it looks like to the prospector. */
export function itemColour(item: Item, game: Game): string {
  const items = tiles.items as Readonly<Record<string, string>>;
  switch (item.kind) {
    case 'potion':
      return colourOfWords(game.appearances.potion[item.type]);
    case 'wand':
      return colourOfWords(game.appearances.wand[item.type]);
    case 'ring':
      return colourOfWords(game.appearances.ring[item.type]);
    case 'gem':
      return colourOfWords(ITEMS.gems[item.type].colour);
    case 'glass':
      return colourOfWords(item.type);
    default:
      return items[item.kind] ?? tiles.itemDefault;
  }
}

function channels(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number): string => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/**
 * A colour as a remembered square shows it: grey, dimmed, with a faint
 * tint. Dimming starts from a least brightness rather than black, so even
 * the darkest remembered square, a passage, stays visible against rock.
 */
export function remembered(hex: string): string {
  const [r, g, b] = channels(hex);
  const { brightness, least } = tiles.remembered;
  const grey = least + (0.3 * r + 0.59 * g + 0.11 * b) * brightness * (1 - least / 255);
  const [tr, tg, tb] = channels(tiles.remembered.tint);
  return toHex(grey * (tr / 255) * 1.1, grey * (tg / 255) * 1.1, grey * (tb / 255) * 1.1);
}

/** A colour made lighter or darker by a share, from -1 (black) to 1 (white). */
export function shade(hex: string, by: number): string {
  const [r, g, b] = channels(hex);
  const f = (v: number): number => (by >= 0 ? v + (255 - v) * by : v * (1 + by));
  return toHex(f(r), f(g), f(b));
}
