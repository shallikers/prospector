import type { Point } from '../grid';

/**
 * What the prospector and the monsters share: a place, health, speed and the
 * conditions that come and go. Monsters use exactly the same rules as the
 * prospector.
 */

/** A bleed from one critical: damage a turn, for so many turns. Bleeds add up. */
export interface Bleed {
  amount: number;
  turns: number;
  /** Caused by the prospector, so a death by bleeding is the prospector's kill. */
  byProspector: boolean;
}

/** Conditions, each counted in turns left. Zero means not affected. */
export interface Conditions {
  asleep: number;
  paralysed: number;
  stunned: number;
  confused: number;
  blind: number;
  hallucinating: number;
  fleeing: number;
  levitating: number;
  /** Held by a sticky monster, a grab or a web. */
  heldBy: string | null;
  /** Inside a monster that swallowed it. */
  swallowedBy: string | null;
  /** Stuck in a pit for so many turns. */
  inPit: number;
  bleeds: Bleed[];
}

export function freshConditions(): Conditions {
  return {
    asleep: 0,
    paralysed: 0,
    stunned: 0,
    confused: 0,
    blind: 0,
    hallucinating: 0,
    fleeing: 0,
    levitating: 0,
    heldBy: null,
    swallowedBy: null,
    inPit: 0,
    bleeds: [],
  };
}

export interface Creature {
  readonly id: string;
  pos: Point;
  /** Held to one decimal place. Shown rounded up. Death comes at 0 or below. */
  health: number;
  maxHealth: number;
  speed: number;
  /** Action points: each turn a creature gains its speed and acts once for each whole point. */
  actionPoints: number;
  readonly conditions: Conditions;
}

/** Whether a creature can do nothing to defend itself, so its defence is base only. */
export function helpless(creature: Creature): boolean {
  const c = creature.conditions;
  return c.asleep > 0 || c.paralysed > 0 || c.stunned > 0 || c.heldBy !== null;
}

/** Whether a creature can act this turn. */
export function canAct(creature: Creature): boolean {
  const c = creature.conditions;
  return c.asleep === 0 && c.paralysed === 0 && c.stunned === 0;
}

/** The health shown on screen: rounded up, so 0.4 shows as 1 and is still alive. */
export function shownHealth(health: number): number {
  return Math.max(0, Math.ceil(health - 1e-9));
}
