import levelGen from '../../data/levelGen.json';
import { SeededRandom } from '../../core/random';
import { biomeFor } from '../biomes';
import { LevelBuilder, type GeneratedLevel, type LevelId } from './level';
import { populate } from './populate';

/**
 * The level generators. Each biome has one, in its own file under
 * ./biomes, which makes the shape of the level: its rooms, caves, water and
 * scenery. This file picks the right one for a level, then adds what every
 * level shares: the landmarks, the monsters and the loose items.
 *
 * A dungeon has one seed. Each level's seed comes from it, so the same
 * dungeon always has the same levels, and a new seed gives a new dungeon.
 */

/** What a generator is told about the dungeon it is building a level of. */
export interface DungeonContext {
  readonly dungeonSeed: number;
  /** The levels the XYZZY boulder and the two PLOVER monoliths stand on. */
  readonly landmarks: { readonly xyzzy: number; readonly ploverFirst: number; readonly ploverSecond: number };
}

/** One biome's generator. */
export interface BiomeGenerator {
  /** The biome's id in biomes.json, or 'sanctuary' or 'vault' for the extra places. */
  readonly biome: string;
  /** The named variants, such as "cave-in". One is picked at random unless asked for. */
  readonly variants: readonly string[];
  /** Whether this place gets random monsters and items. The fixed places place their own. */
  readonly populated?: boolean;
  /** Make the level's shape, scenery and stairs. */
  build(level: LevelId, variant: string, seed: number, dungeon: DungeonContext): LevelBuilder;
}

const modules = import.meta.glob<{ generator: BiomeGenerator }>('./biomes/*.ts', { eager: true });
export const GENERATORS: ReadonlyMap<string, BiomeGenerator> = new Map(
  Object.values(modules).map((module) => [module.generator.biome, module.generator]),
);

/** The biome id a level belongs to. */
export function biomeIdFor(level: LevelId): string {
  return typeof level === 'number' ? biomeFor(level).id : level;
}

/** A level's own seed, worked out from the dungeon's seed. */
export function levelSeed(dungeonSeed: number, level: LevelId): number {
  const salt = typeof level === 'number' ? level : level === 'sanctuary' ? 101 : 102;
  let h = (dungeonSeed ^ Math.imul(salt, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Where the dungeon's landmarks stand, from its seed. */
export function dungeonContext(dungeonSeed: number): DungeonContext {
  const random = new SeededRandom(dungeonSeed ^ 0x51a7e5);
  const between = ([first, last]: readonly number[]): number => random.int(first ?? 1, last ?? first ?? 1);
  const marks = levelGen.landmarks;
  let ploverSecond = between(marks.ploverSecondLevels);
  // The Darkness has no room for a monolith among its webs; the Maze level is the minotaur's alone.
  if (ploverSecond === 16) ploverSecond = 15;
  return {
    dungeonSeed,
    landmarks: { xyzzy: between(marks.xyzzyLevels), ploverFirst: between(marks.ploverFirstLevels), ploverSecond },
  };
}

/** Make one level of a dungeon. Ask for a variant by name, or leave it to the seed. */
export function generateLevel(level: LevelId, dungeonSeed: number, variant?: string): GeneratedLevel {
  const biome = biomeIdFor(level);
  const generator = GENERATORS.get(biome);
  if (!generator) throw new Error(`No generator for ${biome}`);
  const seed = levelSeed(dungeonSeed, level);
  const chooser = new SeededRandom(seed ^ 0xa11ce);
  const chosen = variant && generator.variants.includes(variant) ? variant : chooser.pick(generator.variants);
  const dungeon = dungeonContext(dungeonSeed);
  const builder = generator.build(level, chosen, seed, dungeon);
  if (typeof level === 'number') placeLandmarks(builder, level, dungeon);
  if (generator.populated !== false && typeof level === 'number') populate(builder, level);
  return {
    id: level,
    biome,
    variant: chosen,
    seed,
    width: builder.width,
    height: builder.height,
    squares: builder.squares(),
    start: builder.start,
    exit: builder.exit,
    features: [...builder.features],
    monsters: [...builder.monsters],
    items: [...builder.items],
    notes: [...builder.notes],
  };
}

/** The XYZZY boulder, the PLOVER monoliths and the odd plain monolith, on their levels. */
function placeLandmarks(builder: LevelBuilder, level: number, dungeon: DungeonContext): void {
  const away = [builder.start, ...(builder.exit ? [builder.exit] : [])];
  const put = (id: string, note: string): void => {
    const spot = builder.freeSquare(away, 4);
    if (spot && builder.feature(id, spot.x, spot.y, true)) builder.notes.push(note);
  };
  if (level === dungeon.landmarks.xyzzy) put('xyzzy-boulder', 'The XYZZY boulder stands on this level.');
  if (level === dungeon.landmarks.ploverFirst) put('plover-monolith', 'The first PLOVER monolith stands here: it gives the scroll.');
  if (level === dungeon.landmarks.ploverSecond) put('plover-monolith', 'The second PLOVER monolith stands here: read the scroll beside it to reach the vault.');
  if (level < 19 && builder.random.chance(levelGen.landmarks.monolithChance)) put('monolith', 'A monolith with an engraving stands here.');
}
