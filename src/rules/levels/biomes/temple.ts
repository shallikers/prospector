import MAP from '../../../data/levels/temple.json';
import type { BiomeGenerator } from '../generator';
import { LevelBuilder, type Ground, type LevelId, type Made } from '../level';
import { LETTERS } from '../text';

/**
 * The Temple of Yoblled, level 20: fixed for all time. The map is drawn by
 * hand in data/levels/temple.json and is the same in every game, whatever
 * the seed. Yoblled loved gold. The stairs up arrive in a shrine at the foot
 * of the great gate, a raised portcullis three squares wide. Beyond it a long
 * processional way, three squares wide and lined with golden statues and
 * braziers, runs north through the narthex to the temple door, a great
 * golden arch three squares wide with Yoblled's motto over it. Beyond is the
 * inner sanctum, the one great hall, heaped with gold. A second portcullis
 * closes the apse at its north end, where the golden statue stands over the
 * altar and the Amulet. Each portcullis has its lever on the wall beside it.
 * Main ways two squares wide lead off the narthex to the chapel and the east
 * shrine; narrower passages reach the treasury, two small shrines and the
 * fountain court. Tomb robbers' tunnels and old workings are dug through the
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
      'The Temple of Yoblled: the same in every game. Yoblled loved gold, and it shows.',
      'From the stairs, the great gate opens north: a portcullis three squares wide, raised, with its lever on the wall beside it.',
      'Beyond it a processional way three squares wide runs north past golden statues and braziers to the narthex and the temple door.',
      `The temple door is a great golden arch three squares wide. Carved over it, Yoblled's motto: "${MAP.motto}"`,
      'The inner sanctum is the one great hall: gold heaped along its walls and two rows of carved pillars.',
      'At its north end a second portcullis, let down, closes the apse. Its lever is on the wall beside it. Behind it the golden statue stands over the altar, and the Amulet lies on the altar.',
      'The iron doors are locked. Taking the Amulet opens every one: it wakes the portal home and lets out the three guardians, the gem golem, the elder dragon on its hoard, and the Collector.',
      'The portal home is a teleport trap for now, standing in for the real thing. Two ways lead to its chamber.',
      'Main ways two squares wide lead west to the chapel and east to the east shrine. Narrow passages reach the treasury, two small dead-end shrines and the fountain court.',
      'Tomb robbers have dug into the treasury and the chapel. Their camp lies off the old passage to the portal chamber. Old mine workings run down the east side.',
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
