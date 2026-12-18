import MAP from '../../../data/levels/temple.json';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, type Ground, type LevelId, type Made } from '../level';
import { LETTERS } from '../text';

/**
 * The Temple of Yoblled, level 20: fixed for all time. The map is drawn by
 * hand in data/levels/temple.json and is the same in every game, whatever
 * the seed. The stairs up arrive in a small shrine; a walled passage leads
 * north to the narthex, and on to the temple door, with Yoblled's motto
 * over it. Beyond is the inner sanctum, the one large hall, where the
 * golden statue stands over the altar and the Amulet. Small shrines, the
 * treasury, a chapel and a fountain court are joined by built passages one
 * square wide. Tomb robbers' tunnels and old workings are dug through the
 * rock beside them. The three guardians wait behind locked iron doors, and
 * so does the portal home. Every locked door opens when the Amulet is taken.
 */
export const generator: BiomeGenerator = {
  biome: 'temple',
  variants: ['the temple'],
  populated: false,
  build(_level: LevelId, _variant: string, seed: number): LevelBuilder {
    const b = buildHandMap(MAP, seed);
    b.notes.push(
      'The Temple of Yoblled: the same in every game. The Amulet lies on the altar before the golden statue.',
      `Carved over the temple door, Yoblled's motto: "${MAP.motto}"`,
      'The iron doors are locked. Taking the Amulet opens every one: it wakes the portal home and lets out the three guardians, the gem golem, the elder dragon and the Collector.',
      'The portal home is a teleport trap for now, standing in for the real thing. Two ways lead to its chamber.',
      'Small shrines are joined by narrow stone passages. The inner sanctum is the one large hall.',
      "Tomb robbers have dug into the treasury and the chapel. Their camp is in the south-west. Old mine workings run down the east side.",
    );
    return b;
  },
};

/** One letter of a hand-made map: its ground, and anything that stands on it. */
export interface MapLetter {
  readonly ground: string;
  readonly made?: string;
  readonly lit?: boolean;
  readonly feature?: string;
  readonly blocks?: boolean;
  readonly turn?: number;
  readonly item?: string;
  readonly monster?: string;
  /** What the letter is, in words, for whoever edits the map. */
  readonly what?: string;
}

/** A hand-made map: rows of letters and a legend saying what each letter is. */
export interface HandMap {
  readonly legend: Readonly<Record<string, MapLetter>>;
  readonly rows: readonly string[];
}

const GROUNDS = new Set(Object.keys(LETTERS));
const MADE = new Set(['built', 'dug', 'natural']);

/**
 * Turn a hand-made map into a level. Every square is built and lit unless
 * its letter says otherwise. The stairs up become the start and the stairs
 * down, if there are any, the exit. A mistake in the map, such as a letter
 * missing from the legend or a blocking piece that cuts the stairs apart,
 * stops with an error, so a broken map never slips through the tests.
 */
export function buildHandMap(map: HandMap, seed: number): LevelBuilder {
  const height = map.rows.length;
  const width = Math.max(...map.rows.map((row) => row.length));
  const b = new LevelBuilder(width, height, seed);
  const letterAt = (x: number, y: number): MapLetter => {
    const letter = map.rows[y]?.[x] ?? ' ';
    const entry = map.legend[letter];
    if (!entry) throw new Error(`Hand-made map: the letter "${letter}" at ${x},${y} is not in the legend`);
    return entry;
  };

  // First the ground, so the stairs are known before any blocking piece is placed.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const entry = letterAt(x, y);
      if (!GROUNDS.has(entry.ground)) throw new Error(`Hand-made map: unknown ground "${entry.ground}"`);
      const made = entry.made ?? 'built';
      if (!MADE.has(made)) throw new Error(`Hand-made map: unknown finish "${made}"`);
      const ground = entry.ground as Ground;
      const edge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      if (edge && ground !== 'rock' && ground !== 'wall') throw new Error(`Hand-made map: open ground on the outer edge at ${x},${y}`);
      b.set(x, y, ground, made as Made, entry.lit ?? ground !== 'rock');
      if (ground === 'stairsUp') b.start = { x, y };
      if (ground === 'stairsDown') b.exit = { x, y };
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const entry = letterAt(x, y);
      if (entry.feature && !b.feature(entry.feature, x, y, entry.blocks ?? false, entry.turn ?? 0)) {
        throw new Error(`Hand-made map: the ${entry.feature} at ${x},${y} would block a doorway or the way through`);
      }
      if (entry.item) b.items.push({ id: entry.item, x, y });
      if (entry.monster) b.monsters.push({ id: entry.monster, x, y });
    }
  }
  return b;
}
