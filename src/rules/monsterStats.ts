import scales from '../data/monsterScales.json';
import monsterData from '../data/monsters.json';

/**
 * Monster stats in words, and the numbers they become.
 *
 * Each monster in monsters.json is described the way a player would describe
 * it: small and weak, fierce, quick, comes in packs. monsterScales.json turns
 * those words, and the level the monster is met on, into the numbers the
 * combat rules use. Rebalancing a monster is a change to one of those two
 * files, never to code.
 */

export type Size = keyof typeof scales.health.size;
export type Toughness = keyof typeof scales.health.toughness;
export type AttackWord = keyof typeof scales.attack.words;
export type DefenceWord = keyof typeof scales.defence.words;
export type DamageWord = keyof typeof scales.damage.words;
export type SpeedWord = keyof typeof scales.speed.words;
export type PackWord = keyof typeof scales.pack.words;
export type Special = keyof typeof scales.specials;
export type DamageKind = 'slash' | 'crush' | 'pierce';
export type Behaviour =
  | 'thrower'
  | 'scared'
  | 'angered'
  | 'clever'
  | 'pack'
  | 'loner'
  | 'dark dweller'
  | 'hoarder'
  | 'trap'
  | 'friendly';

/** One monster as the data file describes it, in words. */
export interface MonsterDefinition {
  readonly name: string;
  readonly letter: string;
  /** The first and last level it is normally met on. */
  readonly band: readonly [number, number];
  readonly biome: string;
  readonly behaviour: Behaviour;
  readonly size: Size;
  readonly toughness: Toughness;
  readonly attack: AttackWord;
  readonly defence: DefenceWord;
  readonly damage: DamageWord;
  readonly kind: DamageKind;
  readonly speed: SpeedWord;
  readonly pack: PackWord;
  readonly specials: readonly Special[];
  /** The model's id in the model catalogue. */
  readonly model: string;
  /** The monster this is a variant of, if any. */
  readonly variantOf?: string;
  readonly note?: string;
}

/** The numbers a monster fights with, at one level. */
export interface MonsterStats {
  readonly level: number;
  readonly attackBase: number;
  readonly attackLearned: number;
  readonly defenceBase: number;
  readonly defenceLearned: number;
  readonly health: number;
  /** Damage per hit: so many dice of so many sides, plus a bonus. */
  readonly damage: { readonly dice: number; readonly sides: number; readonly bonus: number };
  readonly speed: number;
  /** How many come together, least and most. */
  readonly pack: readonly [number, number];
  readonly experience: number;
}

/** Every monster, by id. The data file's own shape is checked by the unit tests. */
export const MONSTERS = monsterData.monsters as unknown as Readonly<Record<string, MonsterDefinition>>;

/** What each special means, in words. */
export const SPECIALS: Readonly<Record<string, string>> = scales.specials;

/** The level a monster's numbers are worked out for: where it is met, held inside its band. */
export function levelWithin(monster: MonsterDefinition, dungeonLevel: number): number {
  const [first, last] = monster.band;
  return Math.min(last, Math.max(first, dungeonLevel));
}

/** Work out a monster's numbers for the level it is met on. */
export function monsterStats(monster: MonsterDefinition, dungeonLevel: number): MonsterStats {
  const level = levelWithin(monster, dungeonLevel);
  const toughness = scales.health.toughness[monster.toughness];
  const damage = scales.damage.words[monster.damage];
  const [least, most] = scales.pack.words[monster.pack] as [number, number];
  const extra = least === most ? 0 : Math.floor((level - monster.band[0]) / scales.pack.levelsPerExtra);
  return {
    level,
    attackBase: Math.round(scales.attack.core + scales.attack.perLevel * level + scales.attack.words[monster.attack]),
    attackLearned: Math.round(scales.attack.learnedPerLevel * level),
    defenceBase: Math.round(scales.defence.core + scales.defence.perLevel * level + scales.defence.words[monster.defence]),
    defenceLearned: Math.round(scales.defence.learnedPerLevel * level),
    health: Math.max(1, Math.round(scales.health.size[monster.size] * toughness * (1 + scales.health.growthPerLevel * level))),
    damage: {
      dice: damage.dice,
      sides: damage.sides,
      bonus: damage.dice === 0 ? 0 : Math.floor(level / scales.damage.levelsPerBonus),
    },
    speed: scales.speed.words[monster.speed],
    pack: [least + extra, most + extra],
    experience: Math.round(
      scales.experience.perLevel * level * toughness + scales.experience.specialBonus * monster.specials.length,
    ),
  };
}

/** A monster summed up in a few words, as Monster Lore might give it. */
export function inWords(monster: MonsterDefinition): string {
  const parts = [`${monster.size}`, monster.toughness, `${monster.attack} attack`, `${monster.defence} defence`];
  if (monster.speed !== 'normal') parts.push(monster.speed);
  if (monster.pack !== 'alone') parts.push(`in a ${monster.pack}`);
  return parts.join(', ');
}
