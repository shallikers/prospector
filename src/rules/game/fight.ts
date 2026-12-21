import { type Direction, STEP, add, isDiagonal, type Point } from '../grid';
import { type Creature, helpless } from './creature';
import { type CriticalEffect, criticalEffect, criticalMultiplier, exchange, type Exchange, finalDamage, type Side } from './combat';
import { ARMOUR, type ArmourId, COMBAT, type CriticalLevel, type DamageKind, WEAPONS } from './data';
import { chance, roll, tenth } from './dice';
import type { Game } from './game';
import type { Item } from './items';
import { canFlee, has, type Monster, monsterAttackBase, RULES } from './monster';
import {
  armourReduction,
  attackNumbers,
  blockChance,
  defenceNumbers,
  strengthDamage,
  wieldedWeapon,
  wielding,
  wornArmour,
} from './prospector';

/**
 * Fighting: one creature strikes another with the opposed d100 roll, and the
 * result is applied, criticals and specials included. The roll itself is in
 * combat.ts; this module decides who rolls what and what a hit does.
 */

/** "a hill orc", "an owlbear". */
export function aName(name: string): string {
  if (/^the /i.test(name)) return name;
  return /^[aeiou]/i.test(name) ? `an ${name}` : `a ${name}`;
}

/** What strikes: the roll's numbers, the damage, and what the weapon's stats add to a critical. */
export interface Strike {
  readonly with: string;
  readonly attack: Side;
  /** Rolls the damage before the critical multiplier and armour. */
  readonly damage: () => number;
  readonly kind: DamageKind;
  readonly melee: boolean;
  readonly ranged: boolean;
  readonly unseen?: boolean | undefined;
  readonly criticalFrom?: number | undefined;
  readonly sharpness?: number | undefined;
  readonly weight?: number | undefined;
  readonly lightStuns?: boolean | undefined;
  readonly hardKnocksBack?: boolean | undefined;
  /** The defender rolls nothing: breath, or a strike from inside a swallower. */
  readonly defenceBaseOnly?: boolean | undefined;
  /** A shield cannot block it. */
  readonly unblockable?: boolean | undefined;
  /** No criticals: rays and breath. */
  readonly noCritical?: boolean | undefined;
}

/** The weapon the prospector strikes with in melee, as a Strike. */
export function prospectorMeleeStrike(game: Game, m: Monster): Strike {
  const p = game.prospector;
  const w = wielding(p);
  const numbers = attackNumbers(p, w);
  const unseen = !m.noticed && !has(m, 'never surprised');
  const bonus = unseen ? (w.def.unseenBonus ?? COMBAT.unseenAttackBonus) : 0;
  const sharpness = w.item?.sharpness ?? w.def.sharpness;
  const enchantment = w.item?.enchantment ?? 0;
  return {
    with: w.def.name,
    attack: { base: numbers.base + bonus, learned: numbers.learned },
    // A sling or bow used in melee only bashes.
    damage: () =>
      roll(game.random, w.def.damage ?? '1d2') +
      strengthDamage(p) +
      WEAPONS.enchantmentPerPoint.damage * enchantment +
      Math.max(0, sharpness - WEAPONS.sharpnessDamageFrom),
    kind: w.def.kind,
    melee: true,
    ranged: false,
    unseen,
    criticalFrom: w.def.criticalFrom,
    sharpness,
    weight: w.def.weight,
    lightStuns: w.def.lightStuns,
    hardKnocksBack: w.def.hardKnocksBack,
  };
}

/** The prospector strikes a monster. Returns the exchange. */
export function prospectorStrikes(game: Game, m: Monster, s: Strike, thrown?: Item): Exchange {
  const p = game.prospector;
  const swallowed = p.conditions.swallowedBy === m.id;
  const ex = exchange(
    game.random,
    s.attack,
    { base: m.stats.defenceBase, learned: m.stats.defenceLearned },
    { helpless: helpless(m) || m.downed > 0 || swallowed || s.defenceBaseOnly === true, melee: s.melee, criticalFrom: s.criticalFrom },
  );
  const critical = s.noCritical ? null : ex.critical;
  game.emit({ kind: 'attacked', attacker: 'prospector', defender: m.id, with: s.with, exchange: { ...ex, critical }, unseen: s.unseen === true, ranged: s.ranged, from: { ...p.pos }, to: { ...m.pos } });
  game.fightAt(p.pos);
  provoke(game, m);
  if (ex.selfHit) {
    game.hurtProspector(tenth(s.damage() / 2), 'their own blow', null);
    if (game.ending) return ex;
  }
  if (!ex.hit) return ex;
  const effect = critical ? criticalEffect(s.kind, critical) : {};
  let rolled = s.damage();
  const weapon = s.melee ? wieldedWeapon(p) : thrown?.kind === 'weapon' ? thrown : undefined;
  if (weapon?.baneOf === m.kind) rolled *= 2;
  const damage = finalDamage(rolled, criticalMultiplier(critical), 0, 0);
  const metal = weapon ? isMetal(weapon) : false;
  game.hurtMonster(m, damage, `${s.with}`, true);
  if (m.alive && critical) applyCritical(game, p, m, s, critical, effect);
  // What a hit teaches.
  const w = wielding(p);
  if (s.melee) {
    game.tick(w.def.family);
    if (w.def.suits === 'strength') p.strengthHits++;
    else p.dexterityHits++;
  } else {
    p.dexterityHits++;
  }
  if (s.melee) hitSpecials(game, m, metal);
  if (m.alive) afterWound(game, m);
  return ex;
}

/** What a monster's specials do to someone who hits it in melee. */
function hitSpecials(game: Game, m: Monster, metal: boolean): void {
  const p = game.prospector;
  if (has(m, 'paralysing gaze') && p.conditions.blind === 0) {
    const turns = roll(game.random, RULES.paralysingGaze);
    p.conditions.paralysed = Math.max(p.conditions.paralysed, turns);
    game.emit({ kind: 'condition', who: 'prospector', condition: 'paralysed', turns, cause: `the gaze of ${aName(m.def.name)}` });
  }
  if (has(m, 'stinging touch')) game.hurtProspector(roll(game.random, RULES.stingingTouch), `touching ${aName(m.def.name)}`, m.kind);
  const weapon = wieldedWeapon(p);
  if (has(m, 'corrodes weapons') && weapon && metal && chance(game.random, RULES.corrodeChance)) wear(game, weapon, 'corroded');
  if (has(m, 'splits') && metal && m.alive && m.health >= 2) {
    const at = game.freeNeighbour(m.pos);
    if (at) {
      m.health = tenth(m.health / 2);
      const copy = game.spawn(m.kind, at, m.group, true);
      copy.health = m.health;
      copy.noticed = true;
      copy.lastSeen = { ...p.pos };
      game.emit({ kind: 'appeared', who: copy.id, at, why: 'split' });
    }
  }
}

/** Rust or corrosion: −1 enchantment, down to −3. */
export function wear(game: Game, item: Item, how: 'rusted' | 'corroded'): void {
  if (item.kind !== 'weapon' && item.kind !== 'armour' && item.kind !== 'shield') return;
  const floor = WEAPONS.enchantmentRange[0]!;
  if (item.enchantment <= floor) return;
  item.enchantment--;
  game.emit({ kind: 'effect', code: how, detail: game.name(item).shown, value: item.enchantment });
}

function isMetal(item: Item): boolean {
  if (item.kind === 'weapon') return (WEAPONS.weapons[item.type] as { metal: boolean }).metal;
  if (item.kind === 'armour') return armourMetal(item.type);
  return false;
}

function armourMetal(type: ArmourId): boolean {
  return ARMOUR.armour[type].metal;
}

/** Attacking a monster wakes it, makes it notice, and turns it and its kin hostile. */
export function provoke(game: Game, m: Monster): void {
  game.wake(m, 'it was attacked');
  m.noticed = true;
  m.lastSeen = { ...game.prospector.pos };
  m.provoked = true;
  m.hostile = true;
  if (has(m, 'warns kin') || m.def.behaviour === 'friendly') {
    for (const kin of game.level.monsters) {
      if (kin !== m && kin.alive && kin.kind === m.kind && Math.max(Math.abs(kin.pos.x - m.pos.x), Math.abs(kin.pos.y - m.pos.y)) <= RULES.warnsKinRange) {
        game.wake(kin, 'its kin was attacked');
        kin.hostile = true;
        kin.provoked = true;
        kin.noticed = true;
        kin.lastSeen = { ...game.prospector.pos };
      }
    }
  }
}

/** After a wound: monsters flee, teleport or scatter as their nature says. */
export function afterWound(game: Game, m: Monster): void {
  if (m.health <= 0) return;
  if (has(m, 'teleports') && m.health < m.maxHealth * RULES.teleportBelow) {
    const to = game.randomFreeSquare();
    if (to) {
      m.pos = to;
      game.emit({ kind: 'teleported', who: m.id, to });
    }
  }
  if (has(m, 'scatters') && m.health < m.maxHealth * RULES.scatterBelow && m.timers.scattered === undefined) {
    m.scattering = RULES.scatterTurns;
    m.timers.scattered = Number.POSITIVE_INFINITY;
  }
  const fleeAt = m.def.behaviour === 'clever' ? RULES.cleverRetreatBelow : RULES.fleeBelow;
  if (canFlee(m) && m.health < m.maxHealth * fleeAt && m.conditions.fleeing === 0) {
    m.conditions.fleeing = Number.POSITIVE_INFINITY;
    game.emit({ kind: 'fled', who: m.id });
  }
}

/** Whether the monster's group has a living leader other than itself. */
export function isLed(game: Game, m: Monster): boolean {
  return game.level.monsters.some((o) => o !== m && o.alive && o.group === m.group && has(o, 'leads'));
}

/** A monster's own damage roll. */
export function monsterDamage(game: Game, m: Monster): number {
  const d = m.stats.damage;
  if (d.dice === 0) return 0;
  return roll(game.random, `${d.dice}d${d.sides}`) + d.bonus;
}

/** A monster strikes the prospector in melee, or with a thrown missile. */
export function monsterStrikes(game: Game, m: Monster, how: 'melee' | 'throw'): Exchange {
  const ambush = m.ambush ? RULES.ambushBonus : 0;
  m.ambush = false;
  const strike: Strike = {
    with: how === 'throw' ? 'a thrown missile' : m.def.name,
    attack: { base: monsterAttackBase(m, isLed(game, m)) + ambush, learned: m.stats.attackLearned },
    damage: () => monsterDamage(game, m),
    kind: m.def.kind,
    melee: how === 'melee',
    ranged: how === 'throw',
    unseen: ambush > 0,
  };
  return strikeProspector(game, m, strike);
}

/** Any strike on the prospector by a monster: melee, thrown or breath. */
export function strikeProspector(game: Game, m: Monster, s: Strike): Exchange {
  const p = game.prospector;
  const defence = defenceNumbers(p);
  const ex = exchange(game.random, s.attack, defence, {
    helpless: helpless(p) || s.defenceBaseOnly === true,
    melee: s.melee,
  });
  const critical = s.noCritical ? null : ex.critical;
  game.emit({ kind: 'attacked', attacker: m.id, defender: 'prospector', with: s.with, exchange: { ...ex, critical }, unseen: s.unseen === true, ranged: s.ranged, from: { ...m.pos }, to: { ...p.pos } });
  game.fightAt(m.pos);
  if (ex.selfHit) game.hurtMonster(m, tenth(Math.max(1, s.damage()) / 2), 'its own blow', false);
  if (!ex.hit || !m.alive) return ex;
  if (!s.unblockable) {
    const block = blockChance(p);
    if (block > 0 && chance(game.random, block / 100)) {
      game.emit({ kind: 'shieldBlocked', who: 'prospector', chance: block });
      game.tick('shields');
      return ex;
    }
  }
  const effect = critical ? criticalEffect(s.kind, critical) : {};
  const damage = finalDamage(Math.max(0, s.damage()), criticalMultiplier(critical), armourReduction(p), effect.armourIgnored ?? 0);
  game.hurtProspector(damage, aName(m.def.name), m.kind);
  if (game.ending) return ex;
  if (critical) applyCritical(game, m, p, s, critical, effect);
  if (has(m, 'drains health')) game.heal(m, damage, 'draining health');
  if (s.melee) touchSpecials(game, m);
  return ex;
}

/** What a monster's specials do when it hits the prospector in melee. */
function touchSpecials(game: Game, m: Monster): void {
  const p = game.prospector;
  const who = aName(m.def.name);
  if (has(m, 'poison')) game.poison(`${who}'s poison`, m.kind);
  if (game.ending) return;
  if (has(m, 'fire touch')) game.hurtProspector(roll(game.random, RULES.fireTouch), `${who}'s fiery touch`, m.kind);
  if (game.ending) return;
  if (has(m, 'sleep bite') && !game.resists()) {
    const turns = roll(game.random, RULES.sleepBite);
    p.conditions.asleep = Math.max(p.conditions.asleep, turns);
    game.emit({ kind: 'condition', who: 'prospector', condition: 'asleep', turns, cause: `${who}'s bite` });
  }
  if ((has(m, 'sticky') || has(m, 'grabs')) && !p.conditions.heldBy) {
    p.conditions.heldBy = m.id;
    game.emit({ kind: 'condition', who: 'prospector', condition: 'held', turns: 0, cause: who });
  }
  if ((has(m, 'engulfs') || has(m, 'swallows')) && !p.conditions.swallowedBy) {
    p.conditions.swallowedBy = m.id;
    p.conditions.heldBy = null;
    p.pos = { ...m.pos };
    game.emit({ kind: 'condition', who: 'prospector', condition: 'swallowed', turns: 0, cause: who });
  }
  if (has(m, 'drains memory')) {
    const level = game.level;
    for (const at of [...level.seen]) {
      const [x, y] = at.split(',').map(Number) as [number, number];
      if (Math.max(Math.abs(x - p.pos.x), Math.abs(y - p.pos.y)) <= RULES.drainMemoryRange) level.seen.delete(at);
    }
    game.emit({ kind: 'effect', code: 'memoryDrained', who: m.id });
  }
  if (has(m, 'rusts metal') && chance(game.random, RULES.rustChance)) {
    const armour = wornArmour(p);
    const weapon = wieldedWeapon(p);
    if (armour && armourMetal(armour.type)) wear(game, armour, 'rusted');
    else if (!armour && weapon && isMetal(weapon)) wear(game, weapon, 'rusted');
  }
  if (has(m, 'eats gems')) {
    const gems = p.bag.filter((i) => i.kind === 'gem');
    const gem = gems[game.random.int(0, gems.length - 1)];
    if (gem) {
      const name = game.name(gem);
      removeFromBag(game, gem, 1);
      game.emit({ kind: 'stolen', by: m.id, item: name });
    }
  }
  if (has(m, 'steals gems') || has(m, 'steals items')) steal(game, m);
}

/** A thief takes a stack of gems, or one item not wielded or worn, then teleports away. */
function steal(game: Game, m: Monster): void {
  const p = game.prospector;
  const inUse = new Set([p.wielded, p.armour, p.shield, ...p.rings]);
  const options = has(m, 'steals gems') ? p.bag.filter((i) => i.kind === 'gem' || i.kind === 'glass') : p.bag.filter((i) => !inUse.has(i.uid));
  const item = options[game.random.int(0, options.length - 1)];
  if (!item) return;
  const name = game.name(item);
  p.bag.splice(p.bag.indexOf(item), 1);
  m.carried.push(item);
  game.emit({ kind: 'stolen', by: m.id, item: name });
  if (item.kind === 'amulet') game.amuletTaken = true;
  const to = game.randomFreeSquare();
  if (to) {
    m.pos = to;
    game.emit({ kind: 'teleported', who: m.id, to });
  }
}

/** Take some of a bag stack away. */
export function removeFromBag(game: Game, item: Item, count: number): void {
  const p = game.prospector;
  item.count -= count;
  if (item.count <= 0) {
    p.bag.splice(p.bag.indexOf(item), 1);
    if (p.wielded === item.uid) p.wielded = null;
    if (p.armour === item.uid) p.armour = null;
    if (p.shield === item.uid) p.shield = null;
    p.rings.forEach((uid, i) => {
      if (uid === item.uid) p.rings[i] = null;
    });
  }
}

/** What a critical does beyond the multiplier: bleeding, stuns and knockback. */
export function applyCritical(game: Game, attacker: Creature, defender: Creature, s: Strike, level: CriticalLevel, effect: CriticalEffect): void {
  const who = defender.id as Monster['id'] | 'prospector';
  const extraBleed = Math.max(0, (s.sharpness ?? 0) - COMBAT.sharpnessBleedFrom);
  const extraStun = Math.max(0, (s.weight ?? 0) - COMBAT.weightStunFrom);
  let knockback = effect.knockback ?? 0;
  let stun = effect.stun ?? 0;
  if (s.lightStuns && level === 'light') {
    knockback = 0;
    stun = 1;
  }
  if (s.hardKnocksBack && level === 'hard') knockback = 1;
  if (effect.bleed) {
    const [amount, turns] = effect.bleed;
    const total = turns + extraBleed;
    defender.conditions.bleeds.push({ amount, turns: total, byProspector: attacker.id === 'prospector' });
    game.emit({ kind: 'condition', who, condition: 'bleeding', turns: total, cause: `a ${level} critical` });
  }
  if (knockback > 0) {
    const step = { x: Math.sign(defender.pos.x - attacker.pos.x), y: Math.sign(defender.pos.y - attacker.pos.y) };
    const to = add(defender.pos, step);
    if (game.level.walkable(to) && !game.level.monsterAt(to) && !game.isProspectorAt(to)) {
      defender.pos = to;
      game.emit({ kind: 'knockedBack', who, to });
    } else if (effect.stunIfNoRoom) {
      stun = Math.max(stun, effect.stunIfNoRoom);
    }
  }
  if (stun > 0) {
    const turns = stun + extraStun;
    defender.conditions.stunned = Math.max(defender.conditions.stunned, turns);
    game.emit({ kind: 'condition', who, condition: 'stunned', turns, cause: `a ${level} critical` });
  }
}

/**
 * The squares a bolt, ray or missile passes through, from the square after
 * the start. It stops at a wall, or bounces back off one.
 */
export function traceLine(game: Game, from: Point, direction: Direction, length: number, bounces = false): Point[] {
  const out: Point[] = [];
  let step = STEP[direction];
  let at = from;
  let bounced = 0;
  while (out.length < length) {
    const next = add(at, step);
    if (game.level.opaque(next) || game.level.square(next) === 'rock') {
      if (!bounces || bounced > 3) break;
      step = { x: -step.x, y: -step.y };
      bounced++;
      continue;
    }
    // Missiles cannot slip diagonally through a doorway.
    if (isDiagonal(step) && (game.level.square(at) === 'door' || game.level.square(next) === 'door') && !bounces) break;
    out.push(next);
    at = next;
  }
  return out;
}

/** The creature standing on a square, if any. */
export function creatureAt(game: Game, at: Point): Creature | undefined {
  if (game.isProspectorAt(at) && !game.prospector.conditions.swallowedBy) return game.prospector;
  return game.level.monsterAt(at);
}

