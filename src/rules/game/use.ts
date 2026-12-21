import { type Direction, STEP, add, key, stepsBetween, type Point } from '../grid';
import type { Aim } from './action';
import { blocked, inUse, mapLevel } from './actions';
import { exchange } from './combat';
import { type Creature, helpless } from './creature';
import { ARMOUR, COMBAT, ITEMS, KNOWN_FROM_START, type PotionId, PROSPECTOR, statBonus, WEAPONS, weapon } from './data';
import { chance, roll, tenth } from './dice';
import { aName, afterWound, creatureAt, monsterDamage, prospectorStrikes, provoke, removeFromBag, type Strike, strikeProspector, traceLine } from './fight';
import type { Game } from './game';
import { type Item, isCursed, type PotionItem, type WandItem } from './items';
import { has, type Monster, pickMonsterKind } from './monster';
import { item as bagItem, stat, strengthDamage, wieldedWeapon, wielding, wornArmour, heldShield, defenceNumbers } from './prospector';

/**
 * Using things: drinking, reading, zapping, throwing and firing. Each
 * returns its cost in actions, or 0 if it could not be done.
 */

/** Take one of a stack out of the bag, as its own item. */
function takeOne(game: Game, it: Item): Item {
  if (it.count <= 1) {
    removeFromBag(game, it, 1);
    it.count = 1;
    return it;
  }
  it.count--;
  return { ...it, uid: game.factory.uid(), count: 1 };
}

// ---- Potions ----

export function drink(game: Game, uid: number): number {
  const it = bagItem(game.prospector, uid);
  if (!it || it.kind !== 'potion') return blocked(game, 'noItem');
  const name = game.name(it);
  takeOne(game, it);
  game.emit({ kind: 'used', item: name, how: 'drink' });
  if (potionOnProspector(game, it.type)) game.identify(it, 'drinking it', true);
  return 1;
}

/** A potion's effect on the prospector. Returns whether the effect was obvious. */
function potionOnProspector(game: Game, type: PotionId): boolean {
  const p = game.prospector;
  const def = ITEMS.potions[type] as { heal?: string; overheal?: number; stat?: 'strength' | 'dexterity'; amount?: number; turns?: number | string };
  const turns = (): number => (typeof def.turns === 'string' ? roll(game.random, def.turns) : (def.turns ?? 0));
  const set = (condition: 'confused' | 'asleep' | 'blind' | 'hallucinating' | 'levitating', name: Parameters<typeof conditionEvent>[2]): boolean => {
    const t = turns();
    p.conditions[condition] = Math.max(p.conditions[condition], t);
    conditionEvent(game, p, name, t, 'a potion');
    return true;
  };
  switch (type) {
    case 'healing':
    case 'greaterHealing': {
      const amount = roll(game.random, def.heal!);
      const missing = p.maxHealth - p.health;
      if (amount > missing) {
        p.maxHealth = tenth(p.maxHealth + def.overheal!);
        game.emit({ kind: 'effect', code: 'maxHealthUp', who: 'prospector', value: def.overheal });
      }
      game.heal(p, amount, 'a potion');
      if (p.conditions.bleeds.length > 0) {
        p.conditions.bleeds = [];
        game.emit({ kind: 'recovered', who: 'prospector', condition: 'bleeding' });
      }
      return true;
    }
    case 'strength':
    case 'dexterity':
      p.boosts.push({ source: `potion of ${type}`, stat: def.stat!, amount: def.amount!, turns: turns() });
      game.emit({ kind: 'statChanged', stat: def.stat!, by: def.amount!, why: 'a potion' });
      return true;
    case 'speed':
      p.speedBoost = turns();
      conditionEvent(game, p, 'hasted', p.speedBoost, 'a potion');
      return true;
    case 'nightSight':
      p.nightSight = turns();
      conditionEvent(game, p, 'nightSight', p.nightSight, 'a potion');
      return true;
    case 'detectMonsters': {
      game.monstersDetected = true;
      const count = game.level.monsters.filter((m) => m.alive).length;
      game.emit({ kind: 'effect', code: 'detectMonsters', value: count });
      return count > 0;
    }
    case 'detectGems': {
      let count = 0;
      for (const [at, items] of game.level.items) {
        if (items.some((i) => i.kind === 'gem' || i.kind === 'glass')) {
          game.level.detectedStones.add(at);
          count++;
        }
      }
      game.emit({ kind: 'effect', code: 'detectGems', value: count });
      return count > 0;
    }
    case 'levitation':
      return set('levitating', 'levitating');
    case 'poison':
      game.poison('a potion of poison', null);
      return true;
    case 'confusion':
      return set('confused', 'confused');
    case 'sleep':
      return set('asleep', 'asleep');
    case 'blindness':
      return set('blind', 'blind');
    case 'hallucination':
      return set('hallucinating', 'hallucinating');
  }
}

function conditionEvent(game: Game, who: Creature, condition: Parameters<Game['emit']>[0] extends infer E ? (E extends { kind: 'condition'; condition: infer C } ? C : never) : never, turns: number, cause: string): void {
  game.emit({ kind: 'condition', who: who.id as Monster['id'] | 'prospector', condition, turns, cause });
}

/** A potion shattering on a monster. Returns whether the effect was seen. */
function potionOnMonster(game: Game, m: Monster, potion: PotionItem): boolean {
  const def = ITEMS.potions[potion.type] as { heal?: string; turns?: number | string; damage?: string };
  const turns = (): number => (typeof def.turns === 'string' ? roll(game.random, def.turns) : (def.turns ?? 0));
  switch (potion.type) {
    case 'healing':
    case 'greaterHealing':
      game.heal(m, roll(game.random, def.heal!), 'a potion');
      return true;
    case 'poison':
      game.hurtMonster(m, roll(game.random, def.damage!), 'a potion of poison', true);
      return true;
    case 'sleep':
      if (has(m, 'ignores sleep and slow')) return false;
      m.conditions.asleep = Math.max(m.conditions.asleep, turns());
      conditionEvent(game, m, 'asleep', m.conditions.asleep, 'a potion');
      return true;
    case 'confusion':
      m.conditions.confused = turns();
      conditionEvent(game, m, 'confused', m.conditions.confused, 'a potion');
      return true;
    case 'blindness':
      m.conditions.blind = turns();
      conditionEvent(game, m, 'blind', m.conditions.blind, 'a potion');
      return true;
    case 'speed':
      m.speed = m.speed * 2;
      game.emit({ kind: 'effect', code: 'monsterFaster', who: m.id });
      return true;
    default:
      return false;
  }
}

// ---- Scrolls ----

export function read(game: Game, uid: number, target?: number): number {
  const p = game.prospector;
  const it = bagItem(p, uid);
  if (!it || it.kind !== 'scroll') return blocked(game, 'noItem');
  if (p.conditions.blind > 0) return blocked(game, 'cannot');
  const name = game.name(it);
  takeOne(game, it);
  game.emit({ kind: 'used', item: name, how: 'read' });
  if (scroll(game, it.type, target)) game.identify(it, 'reading it', true);
  return 1;
}

/** A scroll's effect. Returns whether it was obvious. */
function scroll(game: Game, type: Item['type'], target?: number): boolean {
  const p = game.prospector;
  const level = game.level;
  const s = ITEMS.scrolls;
  switch (type) {
    case 'identify': {
      const unknown = (i: Item): boolean =>
        ((i.kind === 'weapon' || i.kind === 'armour' || i.kind === 'shield') && !i.known) ||
        (['potion', 'scroll', 'wand', 'ring', 'gem', 'glass'].includes(i.kind) && !game.isKnown(i));
      const learn = (i: Item): void => {
        if (i.kind === 'weapon' || i.kind === 'armour' || i.kind === 'shield') {
          i.known = true;
          game.emit({ kind: 'identified', what: game.name(i).shown, how: 'a scroll of identify' });
        } else game.identify(i, 'a scroll of identify');
      };
      if (chance(game.random, s.identify.allChance)) p.bag.filter(unknown).forEach(learn);
      else {
        const chosen = (target !== undefined ? p.bag.find((i) => i.uid === target && unknown(i)) : undefined) ?? p.bag.find(unknown);
        if (chosen) learn(chosen);
      }
      return true;
    }
    case 'light':
      lightAround(game, p.pos, s.light.radius);
      return true;
    case 'mapping':
      mapLevel(game);
      game.emit({ kind: 'effect', code: 'mapped' });
      return true;
    case 'teleport': {
      const to = game.randomFreeSquare();
      if (to) {
        p.pos = to;
        p.conditions.heldBy = null;
        p.conditions.inPit = 0;
        if (p.conditions.swallowedBy) {
          p.conditions.swallowedBy = null;
          game.emit({ kind: 'recovered', who: 'prospector', condition: 'swallowed' });
        }
        game.emit({ kind: 'teleported', who: 'prospector', to });
      }
      return true;
    }
    case 'scareMonsters':
      for (const m of level.monsters) {
        if (m.alive && stepsBetween(m.pos, p.pos) <= s.scareMonsters.radius && m.def.behaviour !== 'trap') {
          m.conditions.fleeing = Math.max(m.conditions.fleeing, s.scareMonsters.turns);
          game.emit({ kind: 'fled', who: m.id });
        }
      }
      return true;
    case 'removeCurse': {
      for (const uid of [p.wielded, p.armour, p.shield, ...p.rings]) {
        const i = bagItem(p, uid);
        if (!i) continue;
        // The curse lifts; a negative enchantment stays.
        if (i.kind === 'weapon' || i.kind === 'armour' || i.kind === 'shield' || i.kind === 'ring') i.cursed = false;
      }
      game.emit({ kind: 'effect', code: 'cursesLifted' });
      return true;
    }
    case 'enchantWeapon': {
      const w = wieldedWeapon(p);
      if (!w) return false;
      improve(game, w, 'enchantment');
      return true;
    }
    case 'honing':
    case 'balancing': {
      const w = wieldedWeapon(p);
      if (!w) return false;
      const field = type === 'honing' ? 'sharpness' : 'balance';
      const most = type === 'honing' ? WEAPONS.maxSharpness : WEAPONS.maxBalance;
      if (w[field] < most) w[field]++;
      game.emit({ kind: 'effect', code: type, detail: game.name(w).shown, value: w[field] });
      return true;
    }
    case 'enchantArmour': {
      const a = wornArmour(p) ?? heldShield(p);
      if (!a) return false;
      improve(game, a, 'enchantment');
      return true;
    }
    case 'recharging': {
      const wand = (target !== undefined ? p.bag.find((i) => i.uid === target && i.kind === 'wand') : undefined) ?? p.bag.find((i) => i.kind === 'wand');
      if (!wand || wand.kind !== 'wand') return true;
      if (wand.recharged >= 1) {
        removeFromBag(game, wand, 1);
        game.emit({ kind: 'effect', code: 'wandExploded', detail: game.name(wand).shown });
        game.hurtProspector(roll(game.random, s.recharging.explode), 'an exploding wand', null);
      } else {
        wand.charges += roll(game.random, s.recharging.charges);
        wand.recharged++;
        wand.wrested = false;
        game.emit({ kind: 'effect', code: 'recharged', detail: game.name(wand).shown, value: wand.charges });
      }
      return true;
    }
    case 'aggravateMonsters':
      for (const m of level.monsters) {
        if (!m.alive || has(m, 'guardian')) continue;
        game.wake(m, 'a scroll of aggravate monsters');
        m.noticed = true;
        m.lastSeen = { ...p.pos };
      }
      return true;
    case 'summonMonster': {
      const count = roll(game.random, s.summonMonster.count);
      const group = game.newGroup();
      for (let n = 0; n < count; n++) {
        const at = game.freeNeighbour(p.pos);
        if (!at) break;
        const m = game.spawn(pickMonsterKind(game.random, game.depth), at, group, true);
        m.noticed = true;
        m.lastSeen = { ...p.pos };
        game.emit({ kind: 'appeared', who: m.id, at, why: 'summoned' });
      }
      return true;
    }
    case 'fire': {
      const damage = (): number => roll(game.random, s.fire.damage);
      game.hurtProspector(damage(), 'a scroll of fire', null);
      for (const m of [...level.monsters]) {
        if (m.alive && stepsBetween(m.pos, p.pos) <= 1) {
          provoke(game, m);
          game.hurtMonster(m, damage(), 'fire', true);
        }
      }
      return true;
    }
    case 'amnesia': {
      level.seen.clear();
      // Kinds known from the start, such as the scroll of identify, are never forgotten.
      const known = [...game.known].filter((k) => !k.startsWith('gem:') && !k.startsWith('glass:') && !KNOWN_FROM_START.has(k));
      const forget = known[game.random.int(0, known.length - 1)];
      if (forget && forget !== 'scroll:amnesia') game.known.delete(forget);
      game.emit({ kind: 'effect', code: 'amnesia' });
      return true;
    }
    default:
      return false;
  }
}

/** +1 enchantment. At +5 or more, a 1 in 3 chance of destroying it instead. */
function improve(game: Game, it: Item, _field: 'enchantment'): void {
  if (it.kind !== 'weapon' && it.kind !== 'armour' && it.kind !== 'shield') return;
  const top = WEAPONS.enchantmentRange[1]!;
  if (it.enchantment >= top && chance(game.random, WEAPONS.overEnchantBreak)) {
    const name = game.name(it);
    removeFromBag(game, it, 1);
    game.emit({ kind: 'effect', code: 'destroyed', detail: name.shown });
    return;
  }
  it.enchantment++;
  game.emit({ kind: 'effect', code: 'enchanted', detail: game.name(it).shown, value: it.enchantment });
}

/** Light the room the point is in, or a radius around it in a passage. */
function lightAround(game: Game, at: Point, radius: number): void {
  const level = game.level;
  const room = level.room(at);
  if (room >= 0) {
    for (const sq of level.every((_, pt) => level.room(pt) === room)) {
      level.setLit(sq, true);
      for (const d of Object.values(STEP)) level.setLit(add(sq, d), true);
    }
  } else {
    for (const sq of level.every((_, pt) => stepsBetween(pt, at) <= radius)) level.setLit(sq, true);
  }
  game.emit({ kind: 'effect', code: 'lit' });
}

// ---- Wands ----

export function zap(game: Game, uid: number, aim: Aim): number {
  const p = game.prospector;
  const it = bagItem(p, uid);
  if (!it || it.kind !== 'wand') return blocked(game, 'noItem');
  const name = game.name(it);
  game.emit({ kind: 'used', item: name, how: 'zap' });
  if (it.charges <= 0) {
    const works = chance(game.random, COMBAT.wands.emptyZapChance);
    removeFromBag(game, it, 1);
    game.emit({ kind: 'effect', code: 'wandCrumbles', detail: name.shown });
    if (!works) return 1;
  } else {
    it.charges--;
  }
  const misfire = Math.max(COMBAT.wands.misfireMin, COMBAT.wands.misfireBase - stat(p, 'intelligence'));
  if (chance(game.random, misfire / 100)) {
    game.emit({ kind: 'effect', code: 'misfire', value: misfire });
    return 1;
  }
  if (wand(game, it, aim)) game.identify(it, 'zapping it', true);
  return 1;
}

/** The wand's bolt: Intelligence's bonus + 40, learned 0. */
function boltSide(game: Game): { base: number; learned: number } {
  return { base: statBonus(stat(game.prospector, 'intelligence')) + COMBAT.wands.boltBase, learned: 0 };
}

/** A wand's effect. Returns whether it was seen. */
function wand(game: Game, it: WandItem, aim: Aim): boolean {
  const p = game.prospector;
  const def = ITEMS.wands[it.type] as { shape: string; damage?: string; length?: number; slowTurns?: number; bounces?: boolean; blind?: string; sleep?: string; radius?: number };
  const label = `wand of ${it.type}`;
  if (def.shape === 'self') {
    lightAround(game, p.pos, def.radius ?? 5);
    return true;
  }
  if (def.shape === 'dig') return digWand(game, aim, def.length ?? 8);
  if (aim === 'down') return false;
  if (def.shape === 'bolt') {
    const line = traceLine(game, p.pos, aim, 8);
    const m = line.map((at) => game.level.monsterAt(at)).find((x): x is Monster => x !== undefined);
    if (!m) return false;
    const seen = game.sees(m);
    const defenceless = helpless(m) || m.downed > 0;
    provoke(game, m);
    switch (it.type) {
      case 'striking': {
        const ex = exchange(game.random, boltSide(game), { base: m.stats.defenceBase, learned: m.stats.defenceLearned }, { helpless: defenceless });
        game.emit({ kind: 'attacked', attacker: 'prospector', defender: m.id, with: label, exchange: ex, unseen: false, ranged: true });
        if (!ex.hit) return false;
        game.hurtMonster(m, roll(game.random, def.damage!), 'a force bolt', true);
        afterWound(game, m);
        return seen;
      }
      case 'teleportOther': {
        const to = game.randomFreeSquare();
        if (to) {
          m.pos = to;
          game.emit({ kind: 'teleported', who: m.id, to });
        }
        return seen;
      }
      case 'slowMonster':
        if (has(m, 'ignores sleep and slow')) return false;
        m.speed = m.speed / 2;
        game.emit({ kind: 'condition', who: m.id, condition: 'slowed', turns: 0, cause: label });
        return seen;
      case 'speedMonster':
        m.speed = m.speed * 2;
        game.emit({ kind: 'condition', who: m.id, condition: 'hasted', turns: 0, cause: label });
        return seen;
      default:
        return false;
    }
  }
  // Rays: every creature along the line.
  const line = traceLine(game, p.pos, aim, def.length ?? 8, def.bounces === true || it.type === 'lightning');
  const hit = new Set<string>();
  for (const at of line) {
    if (it.type === 'fire') burnScrolls(game, at);
    const c = creatureAt(game, at);
    if (!c || hit.has(c.id)) continue;
    hit.add(c.id);
    rayHits(game, c, it.type, def, label);
    if (game.ending) break;
  }
  return true;
}

function burnScrolls(game: Game, at: Point): void {
  const items = game.level.itemsAt(at).filter((i) => i.kind === 'scroll');
  for (const s of items) game.level.removeItem(at, s);
  if (items.length > 0) game.emit({ kind: 'effect', code: 'scrollsBurnt', value: items.length });
}

function rayHits(game: Game, c: Creature, type: WandItem['type'], def: { damage?: string; slowTurns?: number; blind?: string; sleep?: string }, label: string): void {
  const p = game.prospector;
  if (type === 'sleep') {
    const turns = roll(game.random, def.sleep!);
    if (c === p) {
      p.conditions.asleep = Math.max(p.conditions.asleep, turns);
      conditionEvent(game, p, 'asleep', turns, label);
    } else if (!has(c as Monster, 'ignores sleep and slow')) {
      c.conditions.asleep = Math.max(c.conditions.asleep, turns);
      conditionEvent(game, c, 'asleep', turns, label);
    }
    return;
  }
  if (c === p) {
    const d = defenceNumbers(p);
    const ex = exchange(game.random, boltSide(game), d, { helpless: helpless(p) });
    game.emit({ kind: 'attacked', attacker: 'prospector', defender: 'prospector', with: label, exchange: ex, unseen: false, ranged: true });
    if (!ex.hit) return;
    game.hurtProspector(roll(game.random, def.damage!), `their own ${label}`, null);
    if (type === 'lightning' && def.blind && !game.ending) {
      const t = roll(game.random, def.blind);
      p.conditions.blind = Math.max(p.conditions.blind, t);
      conditionEvent(game, p, 'blind', t, label);
    }
    return;
  }
  const m = c as Monster;
  const defenceless = helpless(m) || m.downed > 0;
  provoke(game, m);
  const ex = exchange(game.random, boltSide(game), { base: m.stats.defenceBase, learned: m.stats.defenceLearned }, { helpless: defenceless });
  game.emit({ kind: 'attacked', attacker: 'prospector', defender: m.id, with: label, exchange: { ...ex, critical: null }, unseen: false, ranged: true });
  if (!ex.hit) return;
  game.hurtMonster(m, roll(game.random, def.damage!), label, true);
  if (m.alive && type === 'cold' && !has(m, 'ignores sleep and slow')) {
    m.timers.slowed = def.slowTurns ?? 10;
    m.speed = m.baseSpeed / 2;
    conditionEvent(game, m, 'slowed', m.timers.slowed, label);
  }
  if (m.alive) afterWound(game, m);
}

/** A wand of digging: a tunnel 8 squares long, or one stage down. */
function digWand(game: Game, aim: Aim, length: number): boolean {
  const p = game.prospector;
  const level = game.level;
  if (aim === 'down') {
    if (level.noDigging || level.noDiggingDown || game.depth >= 20) {
      game.emit({ kind: 'blocked', why: 'cannotDig' });
      return true;
    }
    const at = key(p.pos);
    const stage = (level.digs.get(at) ?? 0) + 1;
    level.digs.set(at, stage);
    game.emit({ kind: 'dug', at: { ...p.pos }, turns: stage });
    if (stage >= 4) {
      level.digs.delete(at);
      game.changeLevel(game.depth + 1, 'dug');
      game.hurtProspector(roll(game.random, PROSPECTOR.fallDamage), 'a fall', null);
    }
    return true;
  }
  let at = p.pos;
  for (let n = 0; n < length; n++) {
    at = add(at, STEP[aim]);
    if (level.diggable(at)) {
      level.setSquare(at, level.square(at) === 'rock' ? 'corridor' : 'door');
      game.emit({ kind: 'dug', at, turns: 0 });
    } else if (!level.walkable(at)) break;
  }
  return true;
}

// ---- Throwing and firing ----

export function throwItem(game: Game, uid: number, direction: Direction): number {
  const p = game.prospector;
  const it = bagItem(p, uid);
  if (!it) return blocked(game, 'noItem');
  if (inUse(game, it)) {
    if (isCursed(it)) {
      game.emit({ kind: 'cursedStuck', item: game.name(it) });
      return 0;
    }
    if (p.armour === it.uid || p.shield === it.uid || p.rings.includes(it.uid)) return blocked(game, 'cannot');
  }
  if (it.kind === 'amulet') return blocked(game, 'cannot');
  const name = game.name(it);
  const one = takeOne(game, it);
  game.emit({ kind: 'used', item: name, how: 'throw' });
  const isWeapon = one.kind === 'weapon';
  const def = isWeapon ? weapon(one.type) : undefined;
  const range = COMBAT.ranged.thrownRange;
  launch(game, one, direction, range, (m, distance) => {
    const unseen = !m.noticed && !has(m, 'never surprised');
    const longRange = distance > range / 2 && !def?.noThrowPenalty ? COMBAT.ranged.longRangePenalty : 0;
    const skill = p.skills.throwing;
    const shield = heldShield(p);
    let base = statBonus(stat(p, 'dexterity')) + skill.base - longRange - (shield ? ARMOUR.shields[shield.type].attackPenalty : 0);
    let learned = skill.learned;
    if (unseen) base += def?.unseenBonus ?? COMBAT.unseenAttackBonus;
    let damage = (): number => roll(game.random, '1d2');
    let kind: Strike['kind'] = 'crush';
    if (one.kind === 'weapon' && def) {
      base += WEAPONS.balancePerPoint * (one.balance - WEAPONS.balanceFrom);
      // A weapon too heavy for the thrower's Strength loses accuracy, as in melee.
      const short = WEAPONS.strengthNeedBase + WEAPONS.strengthNeedPerWeight * def.weight - stat(p, 'strength');
      if (short > 0) base -= short * WEAPONS.strengthShortPenalty;
      learned += WEAPONS.quality[one.quality] + WEAPONS.enchantmentPerPoint.attackLearned * one.enchantment;
      if (def.throwable) {
        damage = () =>
          roll(game.random, def.damage ?? '1d2') +
          strengthDamage(p) +
          WEAPONS.enchantmentPerPoint.damage * one.enchantment +
          Math.max(0, one.sharpness - WEAPONS.sharpnessDamageFrom);
        kind = def.kind;
      }
    } else if (one.kind === 'rock' || one.kind === 'gem' || one.kind === 'glass') {
      damage = () => roll(game.random, WEAPONS.rock.damage) + strengthDamage(p);
    } else if (one.kind === 'potion') {
      damage = () => 1;
    }
    return { with: name.shown, attack: { base, learned }, damage, kind, melee: false, ranged: true, unseen, sharpness: one.kind === 'weapon' ? one.sharpness : 0, weight: def?.weight };
  }, 'throwing');
  return 1;
}

/** Whether an item can be shot from a launcher: arrows from a bow; shot, rocks, glass or gems from a sling. */
export function fitsLauncher(fires: 'shot' | 'arrow', i: Item): boolean {
  return fires === 'arrow' ? i.kind === 'ammo' && i.type === 'arrow' : (i.kind === 'ammo' && i.type === 'shot') || i.kind === 'rock' || i.kind === 'glass' || i.kind === 'gem';
}

export function fire(game: Game, direction: Direction, uid?: number): number {
  const p = game.prospector;
  const w = wielding(p);
  const fires = w.def.fires;
  if (!fires || !w.item) return blocked(game, 'cannot');
  const fits = (i: Item): boolean => fitsLauncher(fires, i);
  const ammo =
    uid !== undefined
      ? p.bag.find((i) => i.uid === uid && fits(i))
      : (p.bag.find((i) => i.kind === 'ammo' && (fires === 'arrow' ? i.type === 'arrow' : i.type === 'shot')) ?? (fires === 'shot' ? p.bag.find((i) => i.kind === 'rock') : undefined));
  if (!ammo) return blocked(game, 'noAmmo');
  const name = game.name(ammo);
  const one = takeOne(game, ammo);
  game.emit({ kind: 'used', item: name, how: 'fire' });
  const range = w.def.range ?? (fires === 'arrow' ? COMBAT.ranged.bowRange : COMBAT.ranged.slingRange);
  const launcher = w.item;
  launch(game, one, direction, range, (m, distance) => {
    const unseen = !m.noticed && !has(m, 'never surprised');
    const skill = p.skills.missiles;
    let base = statBonus(stat(p, 'dexterity')) + skill.base + WEAPONS.balancePerPoint * (launcher.balance - WEAPONS.balanceFrom);
    if (distance > range / 2) base -= COMBAT.ranged.longRangePenalty;
    if (unseen) base += COMBAT.unseenAttackBonus;
    const learned = skill.learned + WEAPONS.quality[launcher.quality] + WEAPONS.enchantmentPerPoint.attackLearned * launcher.enchantment;
    const shot = one.kind === 'ammo' ? WEAPONS.ammunition[one.type] : WEAPONS.ammunition.shot;
    return {
      with: name.shown,
      attack: { base, learned },
      damage: () => roll(game.random, shot.damage) + WEAPONS.enchantmentPerPoint.damage * launcher.enchantment,
      kind: shot.kind as Strike['kind'],
      melee: false,
      ranged: true,
      unseen,
    };
  }, 'missiles');
  return 1;
}

/**
 * Send a missile along a line to the first monster in it. It lands where it
 * stops, hit or miss, except arrows that break on a fumble and potions that
 * shatter.
 */
function launch(game: Game, missile: Item, direction: Direction, range: number, strikeFor: (m: Monster, distance: number) => Strike, skill: 'throwing' | 'missiles'): void {
  const p = game.prospector;
  const line = traceLine(game, p.pos, direction, range);
  let landing: Point = line[line.length - 1] ?? p.pos;
  for (const [i, at] of line.entries()) {
    const m = game.level.monsterAt(at);
    if (!m) continue;
    landing = at;
    const ex = prospectorStrikes(game, m, strikeFor(m, i + 1), missile);
    if (ex.hit) game.tick(skill);
    if (missile.kind === 'potion') {
      if (ex.hit) {
        game.emit({ kind: 'effect', code: 'shattered', who: m.id, detail: game.name(missile).shown });
        if (m.alive && potionOnMonster(game, m, missile) && game.sees(m)) game.identify(missile, 'throwing it', true);
        return;
      }
    }
    if (missile.kind === 'ammo' && missile.type === 'arrow' && ex.attack.fumble) {
      game.emit({ kind: 'effect', code: 'arrowBroke' });
      return;
    }
    break;
  }
  if (missile.kind === 'potion' && line.length > 0 && !game.level.monsterAt(landing)) {
    game.emit({ kind: 'effect', code: 'shattered', detail: game.name(missile).shown });
    return;
  }
  game.level.addItem(landing, missile);
}

/** Monsters throw at the prospector with their own attack and damage. */
export function monsterThrows(game: Game, m: Monster): void {
  m.throws--;
  strikeProspector(game, m, {
    with: `${aName(m.def.name)}'s missile`,
    attack: { base: m.stats.attackBase, learned: m.stats.attackLearned },
    damage: () => Math.max(1, monsterDamage(game, m)),
    kind: m.def.kind,
    melee: false,
    ranged: true,
  });
}

/** Fire, cold or lightning breath: a line 8 long, 6d6, base 50 + 2 x level against defence base only. No shield blocks it. */
export function breathe(game: Game, m: Monster, direction: Direction): void {
  const b = COMBAT.breath;
  const kind = has(m, 'fire breath') ? 'fire' : has(m, 'cold breath') ? 'cold' : 'lightning';
  game.emit({ kind: 'effect', code: 'breath', who: m.id, detail: kind });
  const line = traceLine(game, m.pos, direction, b.length, kind === 'lightning');
  const strike: Strike = {
    with: `${kind} breath`,
    attack: { base: b.base + b.perLevel * m.stats.level, learned: 0 },
    damage: () => roll(game.random, b.damage),
    kind: 'crush',
    melee: false,
    ranged: true,
    defenceBaseOnly: true,
    unblockable: true,
    noCritical: true,
  };
  const hit = new Set<string>();
  for (const at of line) {
    if (kind === 'fire') burnScrolls(game, at);
    const c = creatureAt(game, at);
    if (!c || hit.has(c.id) || c === m) continue;
    hit.add(c.id);
    if (c === game.prospector) strikeProspector(game, m, strike);
    else {
      const other = c as Monster;
      const ex = exchange(game.random, strike.attack, { base: other.stats.defenceBase, learned: 0 }, { helpless: true });
      if (ex.hit) game.hurtMonster(other, strike.damage(), `${aName(m.def.name)}'s breath`, false);
    }
    if (game.ending) return;
  }
}

