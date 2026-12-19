import { key, type Point } from '../rules/grid';
import type { Game } from '../rules/game/game';
import type { Item } from '../rules/game/items';
import type { Level, Square } from '../rules/game/level';

/**
 * The level as the prospector knows it, drawn in letters, Hack style. Only
 * squares the prospector has seen are drawn. Monsters and items show only
 * while in sight; the walls, doors and stairs stay remembered.
 */

/** The letter for each kind of item, as in Hack. */
export const ITEM_LETTER: Readonly<Record<Item['kind'], string>> = {
  potion: '!',
  scroll: '?',
  wand: '/',
  ring: '=',
  gem: '*',
  glass: '*',
  rock: '*',
  touchstone: '*',
  weapon: ')',
  ammo: ')',
  armour: '[',
  shield: '[',
  amulet: '"',
};

/** Squares that join up with walls, so a wall next to them runs across. */
const WALL_LIKE: ReadonlySet<Square> = new Set<Square>(['wall', 'secretDoor', 'door', 'ironDoor', 'lever', 'portcullis']);

/** The letter for a square of ground, with no item or monster on it. */
export function groundLetter(level: Level, at: Point): string {
  const square = level.square(at);
  switch (square) {
    case 'rock':
      return ' ';
    case 'wall':
    case 'secretDoor': {
      // A wall with seen walls beside it runs across: '-'. Otherwise it runs up and down: '|'.
      // Only seen squares count, so the shape never gives away what lies beyond.
      const wallAt = (x: number): boolean => level.seen.has(key({ x, y: at.y })) && WALL_LIKE.has(level.square({ x, y: at.y }));
      return wallAt(at.x - 1) || wallAt(at.x + 1) ? '-' : '|';
    }
    case 'floor':
      return '.';
    case 'corridor':
      return '#';
    case 'door':
    case 'ironDoor':
      return '+';
    case 'stairsUp':
      return '<';
    case 'stairsDown':
      return '>';
    case 'well':
      return '{';
    case 'obelisk':
      return '0';
    case 'chasm':
      return ':';
    case 'portal':
      return 'O';
    case 'altar':
      return '_';
    case 'portcullis':
      return level.gates.get(key(at))?.open ? "'" : '+';
    case 'lever':
      return '\\';
    case 'scenery':
      return '&';
  }
}

/** The letter for a square as the prospector sees or remembers it now. */
export function squareLetter(game: Game, at: Point): string {
  const level = game.level;
  const k = key(at);
  const p = game.prospector;
  if (at.x === p.pos.x && at.y === p.pos.y) return '@';
  const inSight = game.visible.has(k);
  if (inSight || game.monstersDetected) {
    const m = level.monsterAt(at);
    if (m && game.sees(m)) return m.def.letter;
  }
  if (!level.seen.has(k)) return level.detectedStones.has(k) ? '*' : ' ';
  if (inSight) {
    const items = level.itemsAt(at);
    const top = items[items.length - 1];
    if (top) return ITEM_LETTER[top.kind];
    if (level.webs.has(k)) return '%';
  } else if (level.detectedStones.has(k)) {
    return '*';
  }
  const trap = level.traps.get(k);
  if ((trap && trap.found) || (level.digs.get(k) ?? 0) > 0) return '^';
  return groundLetter(level, at);
}

/** The edges of what the prospector has seen, so the map can leave out blank rock. */
function seenBounds(game: Game): { left: number; top: number; right: number; bottom: number } {
  const level = game.level;
  let left = level.width;
  let top = level.height;
  let right = -1;
  let bottom = -1;
  const take = (x: number, y: number): void => {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  };
  for (const k of [...level.seen, ...level.detectedStones]) {
    const [x, y] = k.split(',').map(Number) as [number, number];
    if (level.inside({ x, y })) take(x, y);
  }
  take(game.prospector.pos.x, game.prospector.pos.y);
  return { left, top, right, bottom };
}

/**
 * The map as lines of text, cropped to what has been seen, with a ruler
 * across the top and row numbers down the side, so a square can be named as
 * "look x y".
 */
export function letterMap(game: Game): string[] {
  const { left, top, right, bottom } = seenBounds(game);
  const gutter = '    ';
  const tens: string[] = [];
  const units: string[] = [];
  for (let x = left; x <= right; x++) {
    tens.push(x % 10 === 0 ? String(Math.floor(x / 10) % 10) : ' ');
    units.push(String(x % 10));
  }
  const lines = [`${gutter}${tens.join('')}`.trimEnd(), `${gutter}${units.join('')}`];
  for (let y = top; y <= bottom; y++) {
    let row = '';
    for (let x = left; x <= right; x++) row += squareLetter(game, { x, y });
    lines.push(`${String(y).padStart(3)} ${row}`.trimEnd());
  }
  return lines;
}
