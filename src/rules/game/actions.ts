import { DIRECTIONS, type Direction, STEP, add, isDiagonal, key, type Point } from '../grid';
import type { Action } from './action';
import { ARMOUR, ITEMS, PROSPECTOR, SKILL_NAMES, STAT_NAMES, weapon } from './data';
import { chance, roll } from './dice';
import { prospectorMeleeStrike, prospectorStrikes, removeFromBag } from './fight';
import type { Game } from './game';
import { type Item, isCursed, stacks } from './items';
import type { BlockReason } from './events';
import { RULES } from './monster';
import { bagSlots, heldShield, item as bagItem, skillTotal, slotLetter, stat, wieldedWeapon, wielding } from './prospector';
import { drink, fire, read, throwItem, zap } from './use';

/**
 * What the prospector's actions do. Each returns its cost in actions: 1 for
 * most, 5 for putting on or taking off armour, and 0 for anything that could
 * not be done, which takes no time.
 */

export function perform(game: Game, action: Action): number {
  switch (action.kind) {
    case 'move':
      return move(game, action.direction);
    case 'attack':
      return attack(game, action.direction);
    case 'wait':
      // Waiting is searching. It does not heal and never snores.
      game.spot(skillTotal(game.prospector, 'intuition') + PROSPECTOR.skills.searchBonus, 'search');
      return 1;
    case 'rest':
      // The game runs a rest itself, as it takes several turns.
      return 0;
    case 'pickUp':
      return pickUp(game, action.item, action.auto);
    case 'drop':
      return drop(game, action.item, action.count);
    case 'wield':
      return wield(game, action.item);
    case 'wear':
      return wearItem(game, action.item);
    case 'takeOff':
      return takeOff(game, action.item);
    case 'putOn':
      return putOn(game, action.item);
    case 'remove':
      return removeRing(game, action.item);
    case 'drink':
      return drink(game, action.item);
    case 'read':
      return read(game, action.item, action.target);
    case 'zap':
      return zap(game, action.item, action.aim);
    case 'throw':
      return throwItem(game, action.item, action.direction);
    case 'fire':
      return fire(game, action.direction, action.item);
    case 'descend':
      return descend(game);
    case 'climb':
      return climb(game);
    case 'readObelisk':
      return readObelisk(game);
    case 'drinkWell':
      return drinkWell(game);
    case 'dig':
      return dig(game, action.direction);
    case 'call':
      return call(game, action.item, action.name);
  }
}

/** Whether a step breaks the doorway rule: nothing moves diagonally into or out of a doorway. */
export function doorwayBlocks(game: Game, from: Point, to: Point): boolean {
  const step = { x: to.x - from.x, y: to.y - from.y };
  if (!isDiagonal(step)) return false;
  return game.level.square(from) === 'door' || game.level.square(to) === 'door';
}

export function blocked(game: Game, why: BlockReason, at?: Point): number {
  game.emit({ kind: 'blocked', why, at });
  return 0;
}

function move(game: Game, wanted: Direction): number {
  const p = game.prospector;
  const level = game.level;
  const swallower = game.monster(p.conditions.swallowedBy);
  if (swallower) {
    prospectorStrikes(game, swallower, prospectorMeleeStrike(game, swallower));
    return 1;
  }
  const stumbled = p.conditions.confused > 0 && chance(game.random, ITEMS.potions.confusion.randomShare);
  const direction = stumbled ? DIRECTIONS[game.random.int(0, DIRECTIONS.length - 1)]! : wanted;
  const to = add(p.pos, STEP[direction]);
  const m = level.monsterAt(to);
  // A confused stumble into a wall still takes the turn, so there is no free retry.
  const lost = stumbled ? 1 : 0;
  if (doorwayBlocks(game, p.pos, to)) return blocked(game, 'doorway', to) + lost;
  if (m) {
    if (m.hidden) {
      game.reveal(m);
      return 1;
    }
    prospectorStrikes(game, m, prospectorMeleeStrike(game, m));
    return 1;
  }
  if (p.conditions.heldBy) return struggle(game);
  // Climbing out of a pit: each try takes a turn and counts down.
  if (p.conditions.inPit > 0) {
    p.conditions.inPit--;
    game.emit({ kind: 'blocked', why: 'pit' });
    if (p.conditions.inPit === 0) game.emit({ kind: 'recovered', who: 'prospector', condition: 'inPit' });
    return 1;
  }
  const square = level.square(to);
  if (square === 'lever') return pullLever(game, to);
  if (square === 'portcullis' && !level.walkable(to)) return blocked(game, 'gateDown', to) + lost;
  const levitating = p.conditions.levitating > 0;
  if (square === 'chasm' && !levitating) {
    stepTo(game, to);
    fall(game, 'fell');
    return 1;
  }
  if (!level.walkable(to) && !(square === 'chasm' && levitating)) return blocked(game, 'wall', to) + lost;
  stepTo(game, to);
  enter(game, to);
  return 1;
}

/**
 * Pull a lever: its portcullis goes up if it was down, and down if it was
 * up. A gate will not come down on anyone standing under it.
 */
function pullLever(game: Game, at: Point): number {
  const level = game.level;
  const gates = (level.levers.get(key(at)) ?? []).map((k) => {
    const [x, y] = k.split(',').map(Number) as [number, number];
    return { x, y };
  });
  if (gates.length === 0) return blocked(game, 'wall', at);
  const open = !(level.gates.get(key(gates[0]!))?.open ?? false);
  if (!open && gates.some((g) => level.monsterAt(g) || game.isProspectorAt(g))) return blocked(game, 'gateBlocked', at);
  for (const g of gates) level.gates.set(key(g), { open });
  game.emit({ kind: 'leverPulled', at, gates, open });
  return 1;
}

function stepTo(game: Game, to: Point): void {
  const p = game.prospector;
  game.emit({ kind: 'moved', who: 'prospector', from: { ...p.pos }, to });
  p.pos = { ...to };
}

/** Held by a monster or a web: each try to move has a chance of 4% per point of Strength to break free. */
function struggle(game: Game): number {
  const p = game.prospector;
  if (chance(game.random, Math.min(RULES.struggle.most, RULES.struggle.perStrength * stat(p, 'strength')) / 100)) {
    if (p.conditions.heldBy === 'web') game.level.webs.delete(key(p.pos));
    p.conditions.heldBy = null;
    game.emit({ kind: 'recovered', who: 'prospector', condition: 'held' });
  } else {
    game.emit({ kind: 'blocked', why: 'held' });
  }
  return 1;
}

/** What happens on stepping onto a square: traps, webs, dug pits and the portal. */
function enter(game: Game, at: Point): void {
  const p = game.prospector;
  const level = game.level;
  const levitating = p.conditions.levitating > 0;
  if (level.webs.has(key(at)) && !levitating) {
    p.conditions.heldBy = 'web';
    game.emit({ kind: 'condition', who: 'prospector', condition: 'held', turns: 0, cause: 'a web' });
  }
  const trap = level.traps.get(key(at));
  if (trap && !levitating) {
    trap.found = true;
    game.emit({ kind: 'trapSprung', trap: trap.kind, at, who: 'prospector' });
    const def = ITEMS.traps[trap.kind] as { damage?: string; stuck?: string; poison?: boolean; wakeRange?: number };
    if (trap.kind === 'pit') {
      p.conditions.inPit = roll(game.random, def.stuck!);
      game.emit({ kind: 'condition', who: 'prospector', condition: 'inPit', turns: p.conditions.inPit, cause: 'a pit' });
      game.hurtProspector(roll(game.random, def.damage!), 'a fall into a pit', null);
    } else if (trap.kind === 'dart') {
      game.hurtProspector(roll(game.random, def.damage!), 'a dart trap', null);
      if (!game.ending && def.poison) game.poison('a poisoned dart', null);
    } else if (trap.kind === 'alarm') {
      game.emit({ kind: 'effect', code: 'alarm' });
      game.wakeAround(at, def.wakeRange ?? 20, 'an alarm');
    }
  }
  const dug = level.digs.get(key(at)) ?? 0;
  if (dug > 0 && dug < 3 && !levitating) {
    p.conditions.inPit = dug;
    game.emit({ kind: 'condition', who: 'prospector', condition: 'inPit', turns: dug, cause: 'a dug pit' });
  } else if (dug >= 3 && !levitating) {
    fall(game, 'dug');
    return;
  }
  if (level.square(at) === 'portal' && game.amuletTaken && p.bag.some((i) => i.kind === 'amulet')) game.win();
}

/** Fall to the level below: 1d6 damage, onto a random free square. */
export function fall(game: Game, how: 'fell' | 'dug'): void {
  if (game.depth >= 20) return;
  game.changeLevel(game.depth + 1, how);
  game.hurtProspector(roll(game.random, PROSPECTOR.fallDamage), 'a fall', null);
}

/** Attack without moving. A spear reaches a monster 2 squares away in a straight line. */
function attack(game: Game, direction: Direction): number {
  const p = game.prospector;
  const step = STEP[direction];
  const near = add(p.pos, step);
  if (doorwayBlocks(game, p.pos, near)) return blocked(game, 'doorway', near);
  const m = game.level.monsterAt(near);
  if (m) {
    if (m.hidden) game.reveal(m);
    prospectorStrikes(game, m, prospectorMeleeStrike(game, m));
    return 1;
  }
  const reach = wielding(p).def.reach ?? 1;
  if (reach >= 2 && game.level.walkable(near)) {
    const far = add(near, step);
    const target = game.level.monsterAt(far);
    if (target && game.sees(target) && !doorwayBlocks(game, near, far)) {
      prospectorStrikes(game, target, prospectorMeleeStrike(game, target));
      return 1;
    }
  }
  return blocked(game, 'nothingHere', near);
}

// ---- The bag ----

/** Put an item in the bag. Returns its letter, or null if the bag is full. */
export function addToBag(game: Game, it: Item): string | null {
  const p = game.prospector;
  const stack = p.bag.find((b) => stacks(b, it));
  if (stack) {
    it.dropped = false;
    stack.count += it.count;
    return slotLetter(p.bag.indexOf(stack));
  }
  // A full bag leaves the item on the floor as it was, dropped or not.
  if (p.bag.length >= bagSlots(p)) return null;
  it.dropped = false;
  p.bag.push(it);
  return slotLetter(p.bag.length - 1);
}

/**
 * Pick up one thing, or everything here; or, for autopickup, everything the
 * prospector did not drop. Autopickup is part of the step that stopped
 * here, so it takes no time of its own, as in Hack.
 */
function pickUp(game: Game, uid?: number, auto = false): number {
  const p = game.prospector;
  if (p.conditions.levitating > 0) return blocked(game, 'levitating');
  const here = game.level.itemsAt(p.pos);
  const chosen = auto ? here.filter((i) => !i.dropped) : uid === undefined ? [...here] : here.filter((i) => i.uid === uid);
  if (chosen.length === 0) return blocked(game, 'nothingHere');
  let took = 0;
  for (const it of chosen) {
    const name = game.name(it);
    const letter = addToBag(game, it);
    if (!letter) {
      game.emit({ kind: 'blocked', why: 'bagFull' });
      break;
    }
    game.level.removeItem(p.pos, it);
    took++;
    const held = p.bag.find((b) => b.uid === it.uid) ?? p.bag.find((b) => stacks(b, it))!;
    game.emit({ kind: 'pickedUp', item: name, count: it.count, letter });
    judge(game, held);
    if (it.kind === 'amulet') game.takeAmulet();
  }
  return took > 0 && !auto ? 1 : 0;
}

/**
 * What the prospector learns on picking something up: Gem Knowledge or the
 * touchstone sorts stones, Smithing judges weapons and armour.
 */
function judge(game: Game, it: Item): void {
  const p = game.prospector;
  const hasTouchstone = p.bag.some((b) => b.kind === 'touchstone');
  if (it.kind === 'touchstone') {
    for (const stone of p.bag) if (stone.kind === 'gem' || stone.kind === 'glass') sortStone(game, stone, 'touchstone');
  } else if (it.kind === 'gem' || it.kind === 'glass') {
    if (hasTouchstone) sortStone(game, it, 'touchstone');
    else if (!game.isKnown(it) && chance(game.random, skillTotal(p, 'gemKnowledge') / 100)) {
      sortStone(game, it, 'gemKnowledge');
      game.tick('gemKnowledge');
    }
  } else if ((it.kind === 'weapon' || it.kind === 'armour' || it.kind === 'shield') && !it.known) {
    if (chance(game.random, skillTotal(p, 'smithing') / 100)) {
      it.known = true;
      game.tick('smithing');
      game.emit({ kind: 'identified', what: game.name(it).shown, how: 'smithing' });
    }
  }
}

function sortStone(game: Game, stone: Item, how: 'touchstone' | 'gemKnowledge'): void {
  if (game.isKnown(stone)) return;
  game.identify(stone, how === 'touchstone' ? 'the touchstone' : 'gem knowledge');
  game.emit({ kind: 'gemSorted', item: game.name(stone), real: stone.kind === 'gem', how });
}

function drop(game: Game, uid: number, count?: number): number {
  const p = game.prospector;
  const it = bagItem(p, uid);
  if (!it) return blocked(game, 'noItem');
  if (inUse(game, it) && isCursed(it)) {
    game.emit({ kind: 'cursedStuck', item: game.name(it) });
    return 0;
  }
  const n = Math.min(it.count, count ?? it.count);
  const name = game.name(it);
  let dropped: Item;
  if (n >= it.count) {
    removeFromBag(game, it, it.count);
    it.count = n;
    dropped = it;
  } else {
    it.count -= n;
    dropped = { ...it, uid: game.factory.uid(), count: n };
  }
  dropped.dropped = true;
  game.level.addItem(p.pos, dropped);
  game.emit({ kind: 'dropped', item: name, count: n });
  return 1;
}

export function inUse(game: Game, it: Item): boolean {
  const p = game.prospector;
  return p.wielded === it.uid || p.armour === it.uid || p.shield === it.uid || p.rings.includes(it.uid);
}

// ---- Wielding and wearing ----

function wield(game: Game, uid: number | null): number {
  const p = game.prospector;
  const current = wieldedWeapon(p);
  if (current && current.uid === uid) return blocked(game, 'cannot');
  if (current && isCursed(current)) {
    game.emit({ kind: 'cursedStuck', item: game.name(current) });
    return 0;
  }
  if (uid === null) {
    p.wielded = null;
    return 1;
  }
  const it = bagItem(p, uid);
  if (!it || it.kind !== 'weapon') return blocked(game, 'noItem');
  const def = weapon(it.type);
  if ((def.hands >= 2 || def.fires === 'arrow') && heldShield(p)) return blocked(game, 'twoHanded');
  p.wielded = it.uid;
  game.emit({ kind: 'equipped', item: game.name(it), how: 'wield' });
  if (!it.known) {
    it.known = true;
    game.emit({ kind: 'identified', what: game.name(it).shown, how: 'wielding it' });
  }
  return 1;
}

function wearItem(game: Game, uid: number): number {
  const p = game.prospector;
  const it = bagItem(p, uid);
  if (!it || (it.kind !== 'armour' && it.kind !== 'shield')) return blocked(game, 'noItem');
  if (it.kind === 'armour') {
    if (p.armour !== null) return blocked(game, 'cannot');
    p.armour = it.uid;
  } else {
    if (p.shield !== null) return blocked(game, 'cannot');
    const w = wielding(p).def;
    if (w.hands >= 2 || w.fires === 'arrow') return blocked(game, 'twoHanded');
    p.shield = it.uid;
  }
  game.emit({ kind: 'equipped', item: game.name(it), how: 'wear' });
  if (!it.known) {
    it.known = true;
    game.emit({ kind: 'identified', what: game.name(it).shown, how: 'wearing it' });
  }
  return it.kind === 'armour' ? ARMOUR.donTurns : 1;
}

function takeOff(game: Game, uid: number): number {
  const p = game.prospector;
  const it = bagItem(p, uid);
  if (!it || (p.armour !== uid && p.shield !== uid)) return blocked(game, 'noItem');
  if (isCursed(it)) {
    game.emit({ kind: 'cursedStuck', item: game.name(it) });
    return 0;
  }
  if (p.armour === uid) p.armour = null;
  else p.shield = null;
  game.emit({ kind: 'equipped', item: game.name(it), how: 'takeOff' });
  return it.kind === 'armour' ? ARMOUR.donTurns : 1;
}

function putOn(game: Game, uid: number): number {
  const p = game.prospector;
  const it = bagItem(p, uid);
  if (!it || it.kind !== 'ring') return blocked(game, 'noItem');
  if (p.rings.includes(uid)) return blocked(game, 'cannot');
  const free = p.rings.indexOf(null);
  if (free < 0) return blocked(game, 'cannot');
  p.rings[free] = uid;
  game.emit({ kind: 'equipped', item: game.name(it), how: 'putOn' });
  // Rings that change a number the prospector can see make themselves known.
  if (it.type === 'strength' || it.type === 'dexterity' || it.type === 'protection') game.identify(it, 'wearing it', true);
  return 1;
}

function removeRing(game: Game, uid: number): number {
  const p = game.prospector;
  const it = bagItem(p, uid);
  const slot = p.rings.indexOf(uid);
  if (!it || slot < 0) return blocked(game, 'noItem');
  if (isCursed(it)) {
    game.emit({ kind: 'cursedStuck', item: game.name(it) });
    return 0;
  }
  p.rings[slot] = null;
  game.emit({ kind: 'equipped', item: game.name(it), how: 'remove' });
  return 1;
}

// ---- The dungeon ----

function descend(game: Game): number {
  const p = game.prospector;
  if (game.level.square(p.pos) !== 'stairsDown') return blocked(game, 'notHere');
  if (p.conditions.levitating > 0) return blocked(game, 'levitating');
  game.changeLevel(game.depth + 1, 'stairs', p.pos);
  return 1;
}

function climb(game: Game): number {
  const p = game.prospector;
  if (game.level.square(p.pos) !== 'stairsUp') return blocked(game, 'notHere');
  if (game.depth === 1) return blocked(game, 'sealed');
  game.changeLevel(game.depth - 1, 'stairs', p.pos);
  return 1;
}

/** A feature of a kind next to the prospector. */
function nextTo(game: Game, kind: 'obelisk' | 'well'): Point | null {
  const p = game.prospector;
  for (const d of DIRECTIONS) {
    const at = add(p.pos, STEP[d]);
    if (game.level.square(at) === kind) return at;
  }
  return null;
}

/**
 * Read an obelisk: a skill (60%), a stat (25%) or knowledge (15%). Wisdom
 * multiplies the skill gift, and raises the stat gift's chance from the
 * skill share.
 */
function readObelisk(game: Game): number {
  const at = nextTo(game, 'obelisk');
  if (!at) return blocked(game, 'notHere');
  const obelisk = game.level.obelisks.get(key(at));
  if (!obelisk || obelisk.read) return blocked(game, 'alreadyRead', at);
  obelisk.read = true;
  game.record.obelisksRead++;
  const p = game.prospector;
  const o = ITEMS.obelisk;
  const wisdom = 1 + (stat(p, 'wisdom') - 10) * PROSPECTOR.stats.obeliskWisdomPerPoint;
  const statChance = o.stat * wisdom;
  const r = game.random.next();
  if (r < o.knowledge) {
    const unknown = p.bag.filter((i) => ['potion', 'scroll', 'wand', 'ring'].includes(i.kind) && !game.isKnown(i));
    if (unknown.length > 0 && chance(game.random, 0.5)) {
      const it = unknown[game.random.int(0, unknown.length - 1)]!;
      game.identify(it, 'the obelisk');
      game.emit({ kind: 'obeliskRead', gift: 'knowledge', detail: game.name(it).shown });
    } else {
      mapLevel(game);
      game.emit({ kind: 'obeliskRead', gift: 'knowledge', detail: 'the map of the level' });
    }
  } else if (r < o.knowledge + statChance) {
    const name = STAT_NAMES[game.random.int(0, STAT_NAMES.length - 1)]!;
    p.stats[name] += o.statRise;
    game.emit({ kind: 'statChanged', stat: name, by: o.statRise, why: 'the obelisk' });
    game.emit({ kind: 'obeliskRead', gift: 'stat', detail: name });
  } else {
    const name = SKILL_NAMES[game.random.int(0, SKILL_NAMES.length - 1)]!;
    const rise = Math.ceil(roll(game.random, o.skillRise) * wisdom);
    const from = p.skills[name].base;
    p.skills[name].base += rise;
    game.emit({ kind: 'skillImproved', skill: name, part: 'base', from, to: from + rise });
    game.emit({ kind: 'obeliskRead', gift: 'skill', detail: name });
  }
  game.gainExperience(PROSPECTOR.experience.obelisk, 'reading an obelisk');
  return 1;
}

/** Show the whole level, secret doors included. */
export function mapLevel(game: Game): void {
  const level = game.level;
  for (const at of level.every((sq) => sq !== 'rock')) {
    level.seen.add(key(at));
    if (level.square(at) === 'secretDoor') level.setSquare(at, 'door');
  }
}

function drinkWell(game: Game): number {
  const at = nextTo(game, 'well');
  if (!at) return blocked(game, 'notHere');
  const well = game.level.wells.get(key(at));
  if (!well || well.drinks <= 0) return blocked(game, 'dry', at);
  well.drinks--;
  const amount = roll(game.random, ITEMS.well.heal) + (ITEMS.well.plusLevel ? game.depth : 0);
  const healed = game.heal(game.prospector, amount, 'the well');
  game.emit({ kind: 'wellDrunk', healed, left: well.drinks });
  return 1;
}

/** Dig sideways with the pick through rock or wall. Takes 5 − Mining ÷ 25 turns, at least 1. */
function dig(game: Game, direction: Direction): number {
  const p = game.prospector;
  if (!wielding(p).def.digs) return blocked(game, 'cannotDig');
  const at = add(p.pos, STEP[direction]);
  if (!game.level.diggable(at)) return blocked(game, 'cannotDig', at);
  const t = PROSPECTOR.skills.miningTurns;
  const turns = Math.max(t.min, Math.ceil(t.base - skillTotal(p, 'mining') * t.perPoint));
  const square = game.level.square(at);
  game.level.setSquare(at, square === 'rock' ? 'corridor' : 'door');
  game.emit({ kind: 'dug', at, turns });
  game.tick('mining');
  return turns;
}

function call(game: Game, uid: number, name: string): number {
  const it = bagItem(game.prospector, uid);
  if (!it) return blocked(game, 'noItem');
  game.called.set(`${it.kind}:${it.type}`, name.trim().slice(0, 30));
  return 0;
}
