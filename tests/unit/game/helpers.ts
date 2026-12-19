import type { SeededRandom } from '../../../src/core/random';
import { Game } from '../../../src/rules/game/game';
import { Level } from '../../../src/rules/game/level';
import type { StatName } from '../../../src/rules/game/data';

/**
 * A random stream that returns chosen d100 rolls, for checking the combat
 * maths by hand. SeededRandom keeps its state private, so a stand-in object
 * is cast to it (the cast is the only way to pass a plain object).
 */
export function fixedD100(rolls: number[]): SeededRandom {
  const queue = [...rolls];
  const next = (): number => {
    const r = queue.shift();
    if (r === undefined) throw new Error('Ran out of fixed rolls');
    return (r - 0.5) / 100;
  };
  return {
    next,
    range: (min: number, max: number) => min + (max - min) * next(),
    int: (min: number, max: number) => Math.floor(min + (max + 1 - min) * next()),
  } as unknown as SeededRandom;
}

export const STATS: Record<StatName, number> = { strength: 14, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10 };

/**
 * A small test level: a lit room with the stairs up, a well and an
 * obelisk; a passage; and a dark room with the stairs down.
 */
export const MAP = [
  '-----------       ',
  '|.........|       ',
  '|...<.....+####   ',
  '|.........|   #   ',
  '|....{..0.|   #   ',
  '-----------   #   ',
  '              #   ',
  '          ----+---',
  '          |,,,,,,|',
  '          |,,>,,,|',
  '          --------',
];

export function testGame(seed = 1, map: readonly string[] = MAP, options: { noKit?: boolean; noLateArrivals?: boolean } = {}): Game {
  return new Game({ seed, stats: { ...STATS }, makeLevel: (depth) => Level.parse(depth, map), ...options });
}
