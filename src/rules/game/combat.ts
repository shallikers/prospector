import type { SeededRandom } from '../../core/random';
import { COMBAT, type CriticalLevel, type DamageKind } from './data';
import { tenth } from './dice';

/**
 * The opposed d100 roll (stage 0 spec, section 6). Pure functions: given the
 * two sides' numbers and a random stream, they say what happened. The game
 * applies the result.
 */

export interface Side {
  readonly base: number;
  readonly learned: number;
}

/** One side's roll, with every die shown, as the message log needs. */
export interface Roll {
  /** Each d100 rolled: one, or more for an open-ended roll. Empty if the side rolled nothing. */
  readonly dice: readonly number[];
  readonly d100: number;
  readonly scale: number;
  readonly total: number;
  readonly fumble: boolean;
  readonly openEnded: boolean;
}

export interface Exchange {
  readonly attack: Roll;
  readonly defence: Roll;
  readonly hit: boolean;
  /** Attack total less defence total. */
  readonly margin: number;
  /** A melee attacker rolled a 1: they hit themselves for half damage. */
  readonly selfHit: boolean;
  readonly critical: CriticalLevel | null;
}

export function scaleFor(learned: number): number {
  return (100 + COMBAT.learnedMultiplier * learned) / 100;
}

/** Roll a d100 with open ends: 96 or more rolls again and adds, with no limit. */
export function rollD100(random: SeededRandom): { dice: number[]; sum: number } {
  const dice = [random.int(1, 100)];
  while (dice[dice.length - 1]! >= COMBAT.openEndedMin) dice.push(random.int(1, 100));
  return { dice, sum: dice.reduce((a, b) => a + b, 0) };
}

export function rollSide(random: SeededRandom, side: Side, rollsNothing = false): Roll {
  const scale = scaleFor(side.learned);
  if (rollsNothing) return { dice: [], d100: 0, scale, total: side.base, fumble: false, openEnded: false };
  const { dice, sum } = rollD100(random);
  const fumble = dice[0]! <= COMBAT.fumbleMax;
  return { dice, d100: sum, scale, total: tenth(side.base + sum * scale), fumble, openEnded: dice.length > 1 };
}

/** The critical a winning margin gives. Some weapons start criticals lower. */
export function criticalFor(margin: number, lightFrom: number = COMBAT.criticals[0]!.margin): CriticalLevel | null {
  let found: CriticalLevel | null = null;
  for (const c of COMBAT.criticals) {
    const from = c.level === 'light' ? lightFrom : c.margin;
    if (margin >= from) found = c.level as CriticalLevel;
  }
  return found;
}

export function criticalMultiplier(level: CriticalLevel | null): number {
  if (!level) return 1;
  return COMBAT.criticals.find((c) => c.level === level)!.multiplier;
}

export interface ExchangeOptions {
  /** The defender is asleep, paralysed, stunned or held: defence is base only. */
  readonly helpless?: boolean;
  /** A melee attack, where a roll of 1 hits the attacker. */
  readonly melee?: boolean;
  /** Margin at which a light critical starts. */
  readonly criticalFrom?: number | undefined;
}

/** One attack against one defence. */
export function exchange(random: SeededRandom, attack: Side, defence: Side, options: ExchangeOptions = {}): Exchange {
  const a = rollSide(random, attack);
  let d = rollSide(random, defence, options.helpless === true);
  // A defender's fumble counts as base only, with no roll.
  if (d.fumble) d = { ...d, total: defence.base };
  const margin = tenth(a.total - d.total);
  const hit = !a.fumble && margin > 0;
  const selfHit = a.fumble && a.dice[0] === COMBAT.fumbleSelfDamageOn && options.melee === true;
  const critical = hit ? criticalFor(margin, options.criticalFrom) : null;
  return { attack: a, defence: d, hit, margin, selfHit, critical };
}

/** What a critical does beyond the multiplier, by weapon kind. */
export interface CriticalEffect {
  readonly bleed?: readonly [number, number];
  readonly stun?: number;
  readonly knockback?: number;
  readonly stunIfNoRoom?: number;
  readonly armourIgnored?: number;
}

export function criticalEffect(kind: DamageKind, level: CriticalLevel): CriticalEffect {
  return (COMBAT.effects[kind] as Record<CriticalLevel, CriticalEffect>)[level];
}

/**
 * Damage after a hit: the rolled damage and bonuses, times the critical,
 * less armour reduction (part of it ignored by a piercing critical). A hit
 * always does at least 1. Held to one decimal place.
 */
export function finalDamage(rolled: number, multiplier: number, reduction: number, armourIgnored = 0): number {
  const reduced = rolled * multiplier - reduction * (1 - armourIgnored);
  return tenth(Math.max(1, reduced));
}
