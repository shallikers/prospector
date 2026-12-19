import type { SeededRandom } from '../../core/random';
import type { Creature } from './creature';
import { freshConditions } from './creature';
import {
  ARMOUR,
  ITEMS,
  PROSPECTOR,
  type SkillName,
  SKILL_NAMES,
  STAT_NAMES,
  type StatName,
  statBonus,
  WEAPONS,
  weapon,
  type WeaponDefinition,
} from './data';
import { lerpTable, roll } from './dice';
import type { ArmourItem, Item, RingItem, ShieldItem, WeaponItem } from './items';

/**
 * The prospector: five stats, fourteen skills, an experience level, a bag,
 * and what is worn and wielded. The numbers the combat rules need are worked
 * out here from those parts.
 */

export interface Skill {
  base: number;
  learned: number;
  /** Used since the last roll for growth. */
  ticked: boolean;
}

/** A stat change that wears off, such as a potion of strength. */
export interface Boost {
  readonly source: string;
  readonly stat: StatName;
  readonly amount: number;
  turns: number;
}

export interface Prospector extends Creature {
  readonly id: 'prospector';
  /** Each stat as rolled, plus gains from use and obelisks. */
  readonly stats: Record<StatName, number>;
  /** The stats as first rolled. */
  readonly rolled: Readonly<Record<StatName, number>>;
  /** Gains from use so far, which stop at 16 with the roll. */
  readonly useGains: Record<StatName, number>;
  readonly boosts: Boost[];
  readonly skills: Record<SkillName, Skill>;
  experience: number;
  level: number;
  readonly bag: Item[];
  wielded: number | null;
  armour: number | null;
  shield: number | null;
  readonly rings: [number | null, number | null];
  /** Hits landed with strength and dexterity weapons since the last level up. */
  strengthHits: number;
  dexterityHits: number;
  /** Waits in a row, for snoring. */
  waits: number;
  /** Turns of resting counted towards the next point of health. */
  regenCounter: number;
  nightSight: number;
  speedBoost: number;
  deepest: number;
  /** Squares a monster dims the lantern from; recomputed each turn. */
  lanternDimmed: boolean;
}

export function rollStats(random: SeededRandom): Record<StatName, number> {
  return Object.fromEntries(STAT_NAMES.map((name) => [name, roll(random, PROSPECTOR.stats.roll)])) as Record<StatName, number>;
}

export function newProspector(random: SeededRandom, stats = rollStats(random)): Prospector {
  const skills = Object.fromEntries(
    SKILL_NAMES.map((name) => {
      const [base, learned] = PROSPECTOR.skills.start[name] as [number, number];
      return [name, { base, learned, ticked: false }];
    }),
  ) as Record<SkillName, Skill>;
  const health = PROSPECTOR.health.startBase + stats.constitution;
  return {
    id: 'prospector',
    pos: { x: 0, y: 0 },
    health,
    maxHealth: health,
    speed: PROSPECTOR.speed,
    actionPoints: 1,
    conditions: freshConditions(),
    stats,
    rolled: { ...stats },
    useGains: Object.fromEntries(STAT_NAMES.map((n) => [n, 0])) as Record<StatName, number>,
    boosts: [],
    skills,
    experience: 0,
    level: 1,
    bag: [],
    wielded: null,
    armour: null,
    shield: null,
    rings: [null, null],
    strengthHits: 0,
    dexterityHits: 0,
    waits: 0,
    regenCounter: 0,
    nightSight: 0,
    speedBoost: 0,
    deepest: 1,
    lanternDimmed: false,
  };
}

export function item(p: Prospector, uid: number | null): Item | undefined {
  return uid === null ? undefined : p.bag.find((i) => i.uid === uid);
}

export function wieldedWeapon(p: Prospector): WeaponItem | undefined {
  const it = item(p, p.wielded);
  return it?.kind === 'weapon' ? it : undefined;
}

export function wornArmour(p: Prospector): ArmourItem | undefined {
  const it = item(p, p.armour);
  return it?.kind === 'armour' ? it : undefined;
}

export function heldShield(p: Prospector): ShieldItem | undefined {
  const it = item(p, p.shield);
  return it?.kind === 'shield' ? it : undefined;
}

export function wornRings(p: Prospector): RingItem[] {
  return p.rings.map((uid) => item(p, uid)).filter((i): i is RingItem => i?.kind === 'ring');
}

/** A stat's total: its roll and gains, plus boosts and rings. Never below 3, and no ceiling. */
export function stat(p: Prospector, name: StatName): number {
  let total = p.stats[name];
  for (const b of p.boosts) if (b.stat === name) total += b.amount;
  for (const r of wornRings(p)) if ((r.type === 'strength' || r.type === 'dexterity') && r.type === name) total += r.amount;
  return Math.max(PROSPECTOR.stats.floor, total);
}

export function skillTotal(p: Prospector, name: SkillName): number {
  const s = p.skills[name];
  let total = s.base + s.learned;
  if (name === 'intuition') for (const r of wornRings(p)) if (r.type === 'searching') total += ITEMS.rings.searching.amount;
  return total;
}

/** Bag slots: 16 + Strength. */
export function bagSlots(p: Prospector): number {
  return PROSPECTOR.bag.baseSlots + stat(p, 'strength');
}

/** The letter for a bag slot: a to z, then A to Z. */
export function slotLetter(index: number): string {
  if (index < 26) return String.fromCharCode(97 + index);
  if (index < 52) return String.fromCharCode(65 + index - 26);
  return `#${index + 1}`;
}

/** The weapon the prospector fights with, or bare hands as a 1d2 crush. */
export interface Wielding {
  readonly def: WeaponDefinition;
  readonly item: WeaponItem | undefined;
}

const FISTS: WeaponDefinition = {
  name: 'bare hands',
  family: 'macesAndHammers',
  hands: 1,
  kind: 'crush',
  suits: 'strength',
  damage: '1d2',
  weight: 0,
  sharpness: 0,
  balance: 2,
  firstFound: 99,
  howCommon: 0,
  metal: false,
};

export function wielding(p: Prospector): Wielding {
  const it = wieldedWeapon(p);
  return it ? { def: weapon(it.type), item: it } : { def: FISTS, item: undefined };
}

/**
 * Attack numbers with a weapon. Base: the suited stat's bonus + the weapon
 * skill's base + balance, less any Strength shortfall and the heavy shield.
 * Learned: the skill's learned value + quality + enchantment.
 */
export function attackNumbers(p: Prospector, w: Wielding, skillOverride?: SkillName): { base: number; learned: number } {
  const skillName = skillOverride ?? w.def.family;
  const skill = p.skills[skillName];
  const sharpBalance = w.item?.balance ?? w.def.balance;
  let base = statBonus(stat(p, w.def.suits)) + skill.base + WEAPONS.balancePerPoint * (sharpBalance - WEAPONS.balanceFrom);
  const need = WEAPONS.strengthNeedBase + WEAPONS.strengthNeedPerWeight * w.def.weight;
  const short = need - stat(p, 'strength');
  if (short > 0 && w.item) base -= short * WEAPONS.strengthShortPenalty;
  const shield = heldShield(p);
  if (shield) base -= ARMOUR.shields[shield.type].attackPenalty;
  let learned = skill.learned;
  if (w.item) learned += WEAPONS.quality[w.item.quality] + WEAPONS.enchantmentPerPoint.attackLearned * w.item.enchantment;
  return { base, learned };
}

/**
 * Defence numbers. Base: 10 + Dexterity's bonus + armour + shield + staff +
 * protection rings. Learned: half the wielded weapon's skill learned, plus
 * Shields learned while a shield is held.
 */
export function defenceNumbers(p: Prospector): { base: number; learned: number } {
  let base = PROSPECTOR.defenceCore + statBonus(stat(p, 'dexterity'));
  const armour = wornArmour(p);
  if (armour) base += ARMOUR.armour[armour.type].defence + ARMOUR.enchantmentDefence * armour.enchantment;
  const shield = heldShield(p);
  if (shield) base += ARMOUR.shields[shield.type].defence + ARMOUR.enchantmentDefence * shield.enchantment;
  const w = wielding(p);
  base += w.def.defenceBonus ?? 0;
  for (const r of wornRings(p)) if (r.type === 'protection') base += r.amount;
  let learned = Math.floor(p.skills[w.def.family].learned / 2);
  if (shield) learned += p.skills.shields.learned;
  return { base, learned };
}

/** Damage reduction from worn armour. */
export function armourReduction(p: Prospector): number {
  const armour = wornArmour(p);
  return armour ? ARMOUR.armour[armour.type].reduction : 0;
}

/** Strength's damage bonus for melee and thrown weapons: 0.4 for each point over 10. */
export function strengthDamage(p: Prospector): number {
  return Math.max(0, stat(p, 'strength') - 10) * PROSPECTOR.stats.strengthDamagePerPoint;
}

/** A shield's chance to block a blow outright, in percent. */
export function blockChance(p: Prospector): number {
  const shield = heldShield(p);
  if (!shield) return 0;
  return ARMOUR.shields[shield.type].block + skillTotal(p, 'shields') / ARMOUR.shieldSkillBlockDivisor;
}

/** How loud the worn armour is: it multiplies the Sneaking wake chance. */
export function armourNoise(p: Prospector): number {
  const armour = wornArmour(p);
  return armour ? ARMOUR.armour[armour.type].noise : 1;
}

/** Poison resistance in percent: 3 per point of Constitution, up to 95. */
export function poisonResist(p: Prospector): number {
  return Math.min(PROSPECTOR.stats.poisonResistMax, stat(p, 'constitution') * PROSPECTOR.stats.poisonResistPerConstitution);
}

/** Experience needed for a level. Hack's table to 14, then 40,000 a level. */
export function experienceFor(level: number): number {
  const table = PROSPECTOR.experience.table;
  if (level <= table.length) return table[level - 1]!;
  return table[table.length - 1]! + (level - table.length) * PROSPECTOR.experience.stepAfterTable;
}

/** Turns per point of health while resting, by experience level. */
export function regenEvery(p: Prospector): number {
  return Math.round(lerpTable(PROSPECTOR.health.regenEvery, p.level));
}

/** The lantern's reach in the dark. */
export function lanternRadius(p: Prospector): number {
  if (p.lanternDimmed) return PROSPECTOR.lantern.dimmed;
  return p.nightSight > 0 ? PROSPECTOR.lantern.nightSight : PROSPECTOR.lantern.radius;
}

export function speed(p: Prospector): number {
  return p.speedBoost > 0 ? (ITEMS.potions.speed.speed as number) : PROSPECTOR.speed;
}
