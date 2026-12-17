import biomeData from '../data/biomes.json';
import { MONSTERS, type MonsterDefinition } from './monsterStats';

/** A biome: a stretch of levels with its own look and its own shortlist of monsters. */
export interface Biome {
  readonly id: string;
  readonly name: string;
  /** The first and last level it covers. */
  readonly levels: readonly [number, number];
  /** The monsters that turn up here, hostile. */
  readonly monsters: readonly string[];
  /** Folk met here who are neutral until annoyed. */
  readonly neutral?: readonly string[];
  /** Monsters met on every level of the biome, such as the minotaur in the Maze. */
  readonly always?: readonly string[];
  /** How many random groups, least and most, where the shared number does not suit. */
  readonly groups?: readonly [number, number];
}

export const BIOMES = biomeData.biomes as unknown as readonly Biome[];

/** The biome a dungeon level belongs to. Every level from 1 to 20 has one. */
export function biomeFor(level: number): Biome {
  const found = BIOMES.find((biome) => level >= biome.levels[0] && level <= biome.levels[1]);
  if (!found) throw new Error(`No biome holds level ${level}`);
  return found;
}

/** Whether a monster's band reaches a level. */
function inBand(monster: MonsterDefinition, level: number): boolean {
  return level >= monster.band[0] && level <= monster.band[1];
}

/** The monster ids that can turn up on a level: its biome's shortlist, kept to those whose band reaches it. */
export function monstersFor(level: number): { readonly hostile: readonly string[]; readonly neutral: readonly string[] } {
  const biome = biomeFor(level);
  const fits = (id: string): boolean => {
    const monster = MONSTERS[id];
    return monster !== undefined && inBand(monster, level);
  };
  return { hostile: biome.monsters.filter(fits), neutral: (biome.neutral ?? []).filter(fits) };
}

/** Monsters on no biome's shortlist: kept, with models and stats, for later. */
export function spareMonsters(): string[] {
  const used = new Set(BIOMES.flatMap((biome) => [...biome.monsters, ...(biome.neutral ?? [])]));
  return Object.keys(MONSTERS).filter((id) => !used.has(id));
}
