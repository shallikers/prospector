import levelGen from '../../data/levelGen.json';
import { SeededRandom } from '../../core/random';
import { biomeFor } from '../biomes';
import { cutArtifactRoom, placeLoneObelisk } from './artifactRoom';
import { LevelBuilder, type GeneratedLevel, type LevelId } from './level';
import { populate } from './populate';

/**
 * The level generators. Each biome has one, in its own file under
 * ./biomes, which makes the shape of the level: its rooms, caves, water and
 * scenery. This file picks the right one for a level, then adds what every
 * level shares: the landmarks, the artifact rooms, the monsters and the loose items.
 *
 * A dungeon has one seed. Each level's seed comes from it, so the same
 * dungeon always has the same levels, and a new seed gives a new dungeon.
 */

/** What a generator is told about the dungeon it is building a level of. */
export interface DungeonContext {
  readonly dungeonSeed: number;
  /**
   * Where the landmarks are: the level the XYZZY boulder stands on, the level whose artifact room holds the
   * scroll of PLOVER, and the level whose artifact room holds a scroll of XYZZY, or null when there is none.
   */
  readonly landmarks: { readonly xyzzy: number; readonly ploverScroll: number; readonly xyzzyScroll: number | null };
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
  const xyzzy = between(marks.xyzzyLevels);
  const ploverScroll = between(marks.ploverScrollLevels);
  // The scroll of XYZZY is never on the boulder's own level, nor in the same room as the scroll of PLOVER.
  const xyzzyChoices = marks.xyzzyScrollLevels.filter((l) => l !== xyzzy && l !== ploverScroll);
  const xyzzyScroll = random.chance(marks.xyzzyScrollChance) && xyzzyChoices.length > 0 ? random.pick(xyzzyChoices) : null;
  return { dungeonSeed, landmarks: { xyzzy, ploverScroll, xyzzyScroll } };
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

/**
 * The XYZZY boulder on its level, and the artifact room: a small walled shrine with an obelisk that teaches a
 * skill. One level's room holds the scroll of PLOVER, and one may hold a scroll of XYZZY. Every level has one
 * (Steve's ruling). A level with no block of rock big enough gets a lone obelisk at the end of a dead end.
 */
function placeLandmarks(builder: LevelBuilder, level: number, dungeon: DungeonContext): void {
  const marks = levelGen.landmarks;
  const away = [builder.start, ...(builder.exit ? [builder.exit] : [])];
  if (level === dungeon.landmarks.xyzzy) {
    const spot = builder.freeSquare(away, 4);
    if (spot && builder.feature('xyzzy-boulder', spot.x, spot.y, true)) {
      builder.notes.push('The XYZZY boulder stands on this level. Reading a scroll of XYZZY anywhere brings you back to it.');
    }
  }
  if ((marks.noArtifactRooms as readonly number[]).includes(level)) return;
  const scroll = level === dungeon.landmarks.ploverScroll ? 'plover-scroll' : level === dungeon.landmarks.xyzzyScroll ? 'xyzzy-scroll' : undefined;
  if (!scroll && !builder.random.chance(marks.artifactRoomChance)) return;
  const large = builder.random.chance(marks.largeRoomChance);
  const room = cutArtifactRoom(builder, { large, scroll });
  // No rock left for a shrine: a lone obelisk at the end of a dead end instead, so every level has its artifact.
  const lone = room ? null : placeLoneObelisk(builder, scroll, away, 4);
  if (room) {
    builder.notes.push(
      large
        ? 'An artifact room: an obelisk in a walled shrine, 5 by 5 inside, with a brazier at each corner. Reading the obelisk teaches a skill.'
        : 'An artifact room: an obelisk in a walled shrine, 3 by 3 inside. Reading the obelisk teaches a skill.',
    );
  } else if (lone) {
    builder.notes.push('An obelisk stands alone at the end of a dead end. Reading it teaches a skill.');
  }
  if (scroll === 'plover-scroll') {
    // The way to the vault is never lost: with no obelisk at all, the scroll lies loose on the floor.
    if (!room && !lone?.scroll) {
      const spot = builder.freeSquare(away, 4, ['floor', 'corridor']);
      if (spot) builder.items.push({ id: scroll, x: spot.x, y: spot.y });
    }
    builder.notes.push(
      `A scroll of PLOVER lies ${room || lone?.scroll ? 'by the obelisk' : 'on the floor'}. It is always named, never unidentified. Reading it takes you to the treasure vault, which holds another scroll of PLOVER that brings you back to where you read this one.`,
    );
  }
  if (scroll === 'xyzzy-scroll' && (room || lone?.scroll)) builder.notes.push('A scroll of XYZZY lies by the obelisk. Reading it takes you back to the XYZZY boulder in the Old Mine.');
}
