import type { LevelBuilder, LevelId } from './level';

/**
 * What a level generator looks like. Each kind of level has one: the
 * Hack-style levels, the Maze and the Temple in stage 0, and the themed
 * biomes later. A generator makes the level's shape, scenery and stairs.
 */

/** What a generator is told about the dungeon it is building a level of. */
export interface DungeonContext {
  readonly dungeonSeed: number;
}

export interface BiomeGenerator {
  /** The kind of level, such as 'maze'. */
  readonly biome: string;
  /** The named variants, such as "braided maze". One is picked at random unless asked for. */
  readonly variants: readonly string[];
  /** Whether this place gets random monsters and items. The fixed places place their own. */
  readonly populated?: boolean;
  /** Make the level's shape, scenery and stairs. */
  build(level: LevelId, variant: string, seed: number, dungeon: DungeonContext): LevelBuilder;
}
