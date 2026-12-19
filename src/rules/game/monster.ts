import type { SeededRandom } from '../../core/random';
import type { Point } from '../grid';
import scales from '../../data/monsterScales.json';
import { type Behaviour, type MonsterDefinition, MONSTERS, type MonsterStats, monsterStats, type Special } from '../monsterStats';
import { type Creature, freshConditions } from './creature';
import { chance, roll } from './dice';
import type { Item } from './items';

/**
 * A monster in play: its definition in words, its numbers at the level it
 * was met on, and what it is doing. Monsters fight by exactly the same rules
 * as the prospector.
 */

export interface Monster extends Creature {
  readonly id: `monster-${number}`;
  readonly kind: string;
  readonly def: MonsterDefinition;
  readonly stats: MonsterStats;
  alive: boolean;
  /** Has it noticed the prospector? Until then, attacks on it are unseen attacks. */
  noticed: boolean;
  /** Hostile: false for neutral and friendly monsters until they are attacked. */
  hostile: boolean;
  /** Its group, so packs move together and leaders can lead. */
  readonly group: number;
  /** Where it guards, for hoarders. */
  home: Point;
  /** Things it carries: gems, stolen items, swallowed things. */
  readonly carried: Item[];
  /** Throws left, for throwers. */
  throws: number;
  /** Countdown timers for breath, webs, summons, healing and spreading. */
  readonly timers: Record<string, number>;
  /** Downed by regeneration: turns until it gets up. */
  downed: number;
  /** Summoned so far. */
  summoned: number;
  /** Hidden: drops from the ceiling, or poses as floor or an item, until found. */
  hidden: boolean;
  /** Its speed before wands changed it. */
  readonly baseSpeed: number;
  /** Turns of scattering. */
  scattering: number;
  /** Attacked by the prospector: loners and friendly monsters fight back from then on. */
  provoked: boolean;
  /** Where it last saw or heard the prospector. */
  lastSeen: Point | null;
  /** Whether Monster Lore told the prospector about it: null until first looked at. */
  lore: boolean | null;
  /** A monster that dropped from the ceiling gets a bonus on its first strike. */
  ambush: boolean;
}

export function has(m: Monster, special: Special): boolean {
  return m.def.specials.includes(special);
}

/** Monsters that wait for stage 1. */
export const NOT_IN_STAGE_0: ReadonlySet<string> = new Set(scales.placement.notInStage0);

/** Monsters that can turn up in stage 0, by id. */
export const STAGE_0_MONSTERS = Object.entries(MONSTERS).filter(([id]) => !NOT_IN_STAGE_0.has(id));

/** Make a monster of a kind, met on a dungeon level. */
export function makeMonster(random: SeededRandom, serial: number, kind: string, depth: number, at: Point, group: number): Monster {
  const def = MONSTERS[kind];
  if (!def) throw new Error(`No monster called ${kind}`);
  const stats = monsterStats(def, depth);
  const hidden = def.specials.some((s) => s === 'drops from ceiling' || s === 'poses as floor' || s === 'poses as item' || s === 'swallows');
  const m: Monster = {
    id: `monster-${serial}`,
    kind,
    def,
    stats,
    pos: { ...at },
    health: stats.health,
    maxHealth: stats.health,
    speed: stats.speed,
    baseSpeed: stats.speed,
    actionPoints: 0,
    conditions: freshConditions(),
    alive: true,
    noticed: false,
    hostile: !def.specials.includes('neutral') && def.behaviour !== 'friendly',
    group,
    home: { ...at },
    carried: [],
    throws: def.specials.includes('throws') || def.behaviour === 'thrower' ? roll(random, '1d4+2') : 0,
    timers: {},
    downed: 0,
    summoned: 0,
    hidden,
    scattering: 0,
    provoked: false,
    lastSeen: null,
    lore: null,
    ambush: def.specials.includes('drops from ceiling'),
  };
  if (has(m, 'fire breath') || has(m, 'cold breath') || has(m, 'lightning breath')) m.timers.breath = roll(random, '1d6+4');
  if (has(m, 'webs')) m.timers.web = 10;
  if (has(m, 'summons')) m.timers.summon = 10;
  if (has(m, 'heals others')) m.timers.heal = 3;
  if (has(m, 'spreads')) m.timers.spread = 50;
  // Guardians wait behind locked doors until the amulet is taken.
  if (has(m, 'guardian')) m.conditions.asleep = Number.POSITIVE_INFINITY;
  else if (chance(random, scales.placement.asleepChance)) m.conditions.asleep = Number.POSITIVE_INFINITY;
  return m;
}

/**
 * A monster kind for a depth: one whose band holds the depth, from those in
 * stage 0. Guardians are never picked. With deeperChance, one from up to 3
 * levels deeper, as in Hack.
 */
export function pickMonsterKind(random: SeededRandom, depth: number, deeperChance = 0): string {
  const at = chance(random, deeperChance) ? depth + random.int(1, 3) : depth;
  const usable = STAGE_0_MONSTERS.filter(([, d]) => !d.specials.includes('guardian'));
  let options = usable.filter(([, d]) => d.band[0] <= at && at <= d.band[1]);
  if (options.length === 0) {
    const gap = (d: MonsterDefinition): number => (at < d.band[0] ? d.band[0] - at : at - d.band[1]);
    const nearest = Math.min(...usable.map(([, d]) => gap(d)));
    options = usable.filter(([, d]) => gap(d) === nearest);
  }
  return options[random.int(0, options.length - 1)]![0];
}

/** Whether a monster runs away when badly hurt. Traps, berserkers and guardians never do. */
export function canFlee(m: Monster): boolean {
  return m.def.behaviour !== 'trap' && !has(m, 'berserk') && !has(m, 'guardian');
}

/** A monster's attack base, with any bonuses from its condition and its leader. */
export function monsterAttackBase(m: Monster, led: boolean): number {
  let base = m.stats.attackBase;
  if (led) base += 10;
  if (has(m, 'berserk')) base += 10 * Math.floor(((m.maxHealth - m.health) / m.maxHealth) * 4);
  return base;
}

export function behaviour(m: Monster): Behaviour {
  return m.def.behaviour;
}

export type { Special };
