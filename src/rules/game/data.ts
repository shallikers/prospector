import armourData from '../../data/armour.json';
import combatData from '../../data/combat.json';
import itemData from '../../data/items.json';
import prospectorData from '../../data/prospector.json';
import weaponData from '../../data/weapons.json';

/**
 * The stage 0 data files, typed. Every tuning number the rules use comes
 * from here, so rebalancing is a change to a data file, never to code.
 */

export const COMBAT = combatData;
export const PROSPECTOR = prospectorData;
export const WEAPONS = weaponData;
export const ARMOUR = armourData;
export const ITEMS = itemData;

export type StatName = 'strength' | 'dexterity' | 'constitution' | 'intelligence' | 'wisdom';
export const STAT_NAMES = PROSPECTOR.stats.names as readonly StatName[];

export type SkillName = keyof typeof prospectorData.skills.start;
export const SKILL_NAMES = Object.keys(PROSPECTOR.skills.start) as readonly SkillName[];

export type WeaponId = keyof typeof weaponData.weapons;
export type ArmourId = keyof typeof armourData.armour;
export type ShieldId = keyof typeof armourData.shields;
export type PotionId = keyof typeof itemData.potions;
export type ScrollId = keyof typeof itemData.scrolls;
export type WandId = keyof typeof itemData.wands;
export type RingId = keyof typeof itemData.rings;
export type GemId = keyof typeof itemData.gems;
export type TrapId = keyof typeof itemData.traps;
export type Quality = keyof typeof weaponData.quality;
export type DamageKind = 'slash' | 'crush' | 'pierce';
export type CriticalLevel = 'light' | 'hard' | 'severe';

/** One weapon as weapons.json describes it. */
export interface WeaponDefinition {
  readonly name: string;
  readonly family: SkillName;
  readonly hands: number;
  readonly kind: DamageKind;
  readonly suits: StatName;
  readonly damage: string | null;
  readonly weight: number;
  readonly sharpness: number;
  readonly balance: number;
  readonly firstFound: number;
  readonly howCommon: number;
  readonly metal: boolean;
  readonly unseenBonus?: number;
  readonly throwable?: boolean;
  readonly noThrowPenalty?: boolean;
  readonly criticalFrom?: number;
  readonly digs?: boolean;
  readonly lightStuns?: boolean;
  readonly hardKnocksBack?: boolean;
  readonly reach?: number;
  readonly defenceBonus?: number;
  readonly fires?: 'shot' | 'arrow';
  readonly range?: number;
}

export function weapon(id: WeaponId): WeaponDefinition {
  return WEAPONS.weapons[id] as WeaponDefinition;
}

export const WEAPON_IDS = Object.keys(WEAPONS.weapons) as readonly WeaponId[];
export const ARMOUR_IDS = Object.keys(ARMOUR.armour) as readonly ArmourId[];
export const SHIELD_IDS = Object.keys(ARMOUR.shields) as readonly ShieldId[];
export const POTION_IDS = Object.keys(ITEMS.potions) as readonly PotionId[];
export const SCROLL_IDS = Object.keys(ITEMS.scrolls) as readonly ScrollId[];
export const WAND_IDS = Object.keys(ITEMS.wands) as readonly WandId[];
export const RING_IDS = Object.keys(ITEMS.rings) as readonly RingId[];
export const GEM_IDS = Object.keys(ITEMS.gems) as readonly GemId[];

/** A stat's bonus: (stat - 10) x 3, so 14 gives +12 and 8 gives -6. */
export function statBonus(value: number): number {
  return (value - 10) * PROSPECTOR.stats.bonusPerPoint;
}

/**
 * The kinds of magic item known from the start of every run, by type key
 * such as "scroll:identify": any potion, scroll, wand or ring marked
 * knownFromStart in items.json. They are never forgotten.
 */
export const KNOWN_FROM_START: ReadonlySet<string> = new Set(
  (['potion', 'scroll', 'wand', 'ring'] as const).flatMap((kind) =>
    Object.entries(ITEMS[`${kind}s`] as Record<string, { knownFromStart?: boolean }>)
      .filter(([, def]) => def.knownFromStart === true)
      .map(([type]) => `${kind}:${type}`),
  ),
);
