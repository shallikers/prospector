import { DIRECTIONS, type Direction, STEP, add, directionTo, isDiagonal, key, samePoint, stepsBetween, type Point } from '../grid';
import { findPath } from '../pathfinding';
import { canAct } from './creature';
import { COMBAT } from './data';
import { chance, roll } from './dice';
import { monsterDamage, monsterStrikes } from './fight';
import type { Game } from './game';
import { has, type Monster, RULES } from './monster';
import { lanternRadius } from './prospector';
import { breathe, monsterThrows } from './use';

/**
 * Monster behaviour. Each monster has one behaviour from the spec (section
 * 9.3), so a player can learn it, and its specials add to that. A monster
 * acts once for each whole action point it has.
 */

export function monsterTurn(game: Game, m: Monster): void {
  if (!canAct(m) || m.downed > 0) return;
  const p = game.prospector;
  const distance = stepsBetween(m.pos, p.pos);

  // Hidden monsters wait. Those that drop or rise on their prey strike when it comes next to them.
  if (m.hidden) {
    if (distance <= 1 && (has(m, 'drops from ceiling') || has(m, 'swallows'))) {
      game.reveal(m);
      monsterStrikes(game, m, 'melee');
    }
    return;
  }

  // A swallower digests; the game's turn handles the damage. Nothing else can reach a swallowed prospector.
  if (p.conditions.swallowedBy === m.id) return;
  const reachable = p.conditions.swallowedBy === null;

  timedSpecials(game, m);
  if (!m.alive || game.ending) return;

  // Neutral and friendly monsters, and loners, go their own way until attacked.
  if (!m.hostile || (m.def.behaviour === 'loner' && !m.provoked)) {
    if (m.def.behaviour === 'loner' && chance(game.random, RULES.lonerRestChance)) return;
    wander(game, m);
    return;
  }

  if (!m.noticed || !m.lastSeen || !reachable) {
    if (has(m, 'wanders') || chance(game.random, RULES.wanderChance)) wander(game, m);
    return;
  }

  // In a pit: each turn spent climbing counts down. It can still strike from there.
  if (m.conditions.inPit > 0) {
    m.conditions.inPit--;
    if (distance <= 1 && mayStrike(game, m, p.pos)) monsterStrikes(game, m, 'melee');
    return;
  }

  // Held prey: a grabber does its damage again, with no roll.
  if (p.conditions.heldBy === m.id && has(m, 'grabs') && distance <= 1) {
    game.hurtProspector(Math.max(1, monsterDamage(game, m)), `the grip of ${m.def.name}`, m.kind);
    return;
  }

  // Running away: from wounds, a scroll, or scattering.
  if (m.conditions.fleeing > 0 || m.scattering > 0) {
    if (!stepAway(game, m) && distance <= 1 && mayStrike(game, m, p.pos)) monsterStrikes(game, m, 'melee');
    return;
  }

  const seesNow = game.lineOfSight.has(key(m.pos)) && distance <= RULES.noticeRange;

  // Breath, when the prospector is in a straight line within 8 and the way is clear.
  if ((m.timers.breath ?? 1) <= 0 && seesNow) {
    const d = straightLine(m.pos, p.pos);
    if (d && distance <= COMBAT.breath.length && lineClear(game, m.pos, p.pos)) {
      breathe(game, m, d);
      m.timers.breath = roll(game.random, COMBAT.breath.every);
      return;
    }
  }

  // Throwers keep their distance and throw while they have something to throw.
  const throws = (m.def.behaviour === 'thrower' || has(m, 'throws')) && m.throws > 0;
  if (throws && seesNow && distance >= 2 && distance <= RULES.throwRange && straightLine(m.pos, p.pos) && lineClear(game, m.pos, p.pos)) {
    monsterThrows(game, m);
    return;
  }
  if (m.def.behaviour === 'thrower' && m.throws > 0 && distance < RULES.throwerKeepsAway) {
    if (stepAway(game, m)) return;
  }

  if (distance <= 1) {
    if (mayStrike(game, m, p.pos)) {
      monsterStrikes(game, m, 'melee');
      return;
    }
  }

  if (m.def.behaviour === 'trap' || m.stats.damage.dice === 0 && m.def.behaviour !== 'thrower') {
    return;
  }

  // Clever monsters wait out of sight at doors and corners rather than chase blind.
  if (m.def.behaviour === 'clever' && !seesNow) return;

  // Erratic movers go astray one move in three.
  if (has(m, 'erratic') && chance(game.random, RULES.erraticChance)) {
    wander(game, m);
    return;
  }

  let target = seesNow ? p.pos : m.lastSeen;
  // A pack surrounds: each member heads for a free square next to the prospector.
  if (m.def.behaviour === 'pack' && seesNow && distance > 1) {
    const free = DIRECTIONS.map((d) => add(p.pos, STEP[d])).filter((at) => mayEnter(game, m, at, at) && game.level.walkable(at));
    free.sort((a, b) => stepsBetween(m.pos, a) - stepsBetween(m.pos, b));
    if (free[0]) target = free[0];
  }
  if (samePoint(m.pos, target) && !seesNow) {
    m.lastSeen = null;
    m.noticed = false;
    return;
  }
  // Hoarders and hoard guards stay within 5 squares of home.
  const tethered = m.def.behaviour === 'hoarder' || has(m, 'guards hoard');
  approach(game, m, target, tethered ? m.home : null);
}

/** Whether a monster may strike a neighbouring square: not diagonally through a doorway, and not diagonally at all if it moves only in straight lines. */
function mayStrike(game: Game, m: Monster, at: Point): boolean {
  const step = { x: at.x - m.pos.x, y: at.y - m.pos.y };
  if (isDiagonal(step) && has(m, 'straight lines only')) return false;
  if (isDiagonal(step) && (game.level.square(m.pos) === 'door' || game.level.square(at) === 'door')) return false;
  return m.stats.damage.dice > 0 || m.def.specials.length > 0;
}

/** Whether a monster may step from one square to the next. */
export function mayEnter(game: Game, m: Monster, from: Point, to: Point, digging = false): boolean {
  const level = game.level;
  if (!level.inside(to) || game.isProspectorAt(to) || level.monsterAt(to)) return false;
  const step = { x: to.x - from.x, y: to.y - from.y };
  if (isDiagonal(step)) {
    if (has(m, 'straight lines only')) return false;
    if (level.square(from) === 'door' || level.square(to) === 'door') return false;
  }
  const square = level.square(to);
  let ok = level.walkable(to);
  if (square === 'chasm' && has(m, 'flies')) ok = true;
  if (digging && (has(m, 'through rock') || has(m, 'digs')) && level.diggable(to)) ok = true;
  if (!ok) return false;
  if (m.def.behaviour === 'dark dweller' && level.lit(to) && !level.lit(from)) return false;
  if (has(m, 'shuns light')) {
    const p = game.prospector;
    if (level.lit(to) || stepsBetween(to, p.pos) <= lanternRadius(p)) return false;
  }
  return true;
}

/** A digger that leaves a passage: it takes RULES.digTurns turns for each square of rock or wall. */
function slowDigger(m: Monster): boolean {
  return has(m, 'digs') && !has(m, 'through rock');
}

function moveTo(game: Game, m: Monster, to: Point): void {
  const level = game.level;
  if (!level.diggable(to)) m.digging = null;
  else if (slowDigger(m)) {
    // Digging takes time: the first turn starts it, and the digger breaks through after RULES.digTurns turns in all.
    const going = m.digging && samePoint(m.digging.at, to) ? m.digging : null;
    if (!going) {
      m.digging = { at: { ...to }, left: RULES.digTurns - 1 };
      game.emit({ kind: 'digging', who: m.id, at: { ...to } });
    } else going.left -= 1;
    if (m.digging!.left > 0) return;
    m.digging = null;
    level.setSquare(to, level.square(to) === 'rock' ? 'corridor' : 'door');
  }
  const from = { ...m.pos };
  m.pos = { ...to };
  game.emit({ kind: 'moved', who: m.id, from, to: { ...to } });
  // A half-dug pit trips a monster that walks into it.
  const dug = level.digs.get(key(to)) ?? 0;
  if (dug > 0 && !has(m, 'flies')) {
    m.conditions.inPit = dug;
    game.emit({ kind: 'trapSprung', trap: 'pit', at: { ...to }, who: m.id });
  }
}

/**
 * Head for a point, staying near home if tethered. With a clear line, a
 * step straight towards it does; otherwise it finds a way round.
 */
function approach(game: Game, m: Monster, target: Point, home: Point | null): void {
  const now = stepsBetween(m.pos, target);
  let next: Point | null = null;
  if (lineClear(game, m.pos, target)) {
    // With a clear line a walking step exists, so a slow digger does not start on a wall beside it.
    next = bestStep(game, m, (at) => -stepsBetween(at, target), !slowDigger(m));
    if (next && stepsBetween(next, target) >= now) next = null;
  }
  if (!next) {
    const path = slowDigger(m) ? diggerPath(game, m, target) : findPath(m.pos, target, (from, to) => samePoint(to, target) || mayEnter(game, m, from, to, true), 400);
    const first = path?.[0];
    if (first && samePoint(first, target)) return;
    // With no route found, a slow digger still prefers a walking step to a square of rock.
    const score = slowDigger(m) ? (at: Point): number => -stepsBetween(at, target) - (game.level.diggable(at) ? 0.5 : 0) : (at: Point): number => -stepsBetween(at, target);
    next = first ?? bestStep(game, m, score, true);
  }
  if (next && slowDigger(m)) next = keepDigging(game, m, next, target);
  if (!next) return;
  if (home && stepsBetween(next, home) > RULES.hoardRange) return;
  moveTo(game, m, next);
}

/**
 * A slow digger's way to a point. It walks round when it can, and digs
 * only when no way round exists, or the way round is longer than the
 * digging would take.
 */
function diggerPath(game: Game, m: Monster, target: Point): Point[] | null {
  const level = game.level;
  const route = (digging: boolean): Point[] | null =>
    findPath(m.pos, target, (from, to) => samePoint(to, target) || mayEnter(game, m, from, to, digging), 400);
  const walk = route(false);
  const dig = route(true);
  let path = walk;
  if (dig && !walk) path = dig;
  else if (dig && walk) {
    const digTime = dig.length + dig.filter((at) => level.diggable(at)).length * (RULES.digTurns - 1);
    if (digTime < walk.length) path = dig;
  }
  return path;
}

/**
 * A slow digger about to dig a square carries on with the square it has
 * begun instead, if that one is still next to it, still rock or wall, and
 * no further from the target. So the count is not lost to a choice
 * between equally good squares.
 */
function keepDigging(game: Game, m: Monster, next: Point, target: Point): Point {
  const level = game.level;
  const started = m.digging;
  if (!started || !level.diggable(next) || samePoint(next, started.at)) return next;
  const fit = level.diggable(started.at) && stepsBetween(m.pos, started.at) <= 1 && mayEnter(game, m, m.pos, started.at, true);
  return fit && stepsBetween(started.at, target) <= stepsBetween(next, target) ? started.at : next;
}

/** The neighbouring square it may enter that scores highest, or null. Ties are broken at random. */
function bestStep(game: Game, m: Monster, score: (at: Point) => number, digging = false): Point | null {
  let best: Point[] = [];
  let top = Number.NEGATIVE_INFINITY;
  for (const d of DIRECTIONS) {
    const at = add(m.pos, STEP[d]);
    if (!mayEnter(game, m, m.pos, at, digging)) continue;
    const s = score(at);
    if (s > top) {
      top = s;
      best = [at];
    } else if (s === top) best.push(at);
  }
  return best.length > 0 ? best[game.random.int(0, best.length - 1)]! : null;
}

/** Step away from the prospector. Returns false if cornered. */
function stepAway(game: Game, m: Monster): boolean {
  const p = game.prospector;
  const now = stepsBetween(m.pos, p.pos);
  const next = bestStep(game, m, (at) => stepsBetween(at, p.pos));
  if (!next || stepsBetween(next, p.pos) < now) return false;
  moveTo(game, m, next);
  return true;
}

/** A random step. Loners keep away from other monsters. Hoarders stay near home. */
function wander(game: Game, m: Monster): void {
  const loner = m.def.behaviour === 'loner';
  const tethered = m.def.behaviour === 'hoarder' || has(m, 'guards hoard') || m.def.behaviour === 'trap';
  if (m.def.behaviour === 'trap') return;
  const next = bestStep(game, m, (at) => {
    let s = game.random.next();
    if (loner && game.level.monsters.some((o) => o !== m && o.alive && stepsBetween(o.pos, at) <= 1)) s -= 2;
    if (tethered && stepsBetween(at, m.home) > RULES.hoardRange) s -= 10;
    return s;
  });
  if (next && !(tethered && stepsBetween(next, m.home) > RULES.hoardRange)) moveTo(game, m, next);
}

/** Specials on timers: summoning, spreading, webs and healing allies. */
function timedSpecials(game: Game, m: Monster): void {
  const level = game.level;
  const r = RULES;
  if (has(m, 'summons') && (m.timers.summon ?? 1) <= 0) {
    m.timers.summon = r.summons.every;
    if (m.noticed && m.summoned < r.summons.most) {
      const count = Math.min(r.summons.most - m.summoned, roll(game.random, r.summons.count));
      for (let n = 0; n < count; n++) {
        const at = game.freeNeighbour(m.pos);
        if (!at) break;
        const kin = game.spawn(m.kind, at, m.group, true);
        // Called kin do not call more of their own, or numbers would grow without end.
        kin.summoned = r.summons.most;
        kin.noticed = true;
        kin.lastSeen = m.lastSeen ? { ...m.lastSeen } : null;
        m.summoned++;
        game.emit({ kind: 'appeared', who: kin.id, at, why: 'summoned' });
      }
    }
  }
  if (has(m, 'spreads') && (m.timers.spread ?? 1) <= 0) {
    m.timers.spread = r.spreads.every;
    if (chance(game.random, r.spreads.chance)) {
      const at = game.freeNeighbour(m.pos);
      if (at) {
        const copy = game.spawn(m.kind, at, m.group, true);
        // Only the first grows copies, so a patch spreads but never fills the level.
        delete copy.timers.spread;
        game.emit({ kind: 'appeared', who: copy.id, at, why: 'spread' });
      }
    }
  }
  if (has(m, 'webs') && (m.timers.web ?? 1) <= 0) {
    m.timers.web = r.webs.every;
    const at = game.freeNeighbour(m.pos);
    if (at) {
      level.webs.add(key(at));
      game.emit({ kind: 'effect', code: 'web', who: m.id, detail: key(at) });
    }
  }
  if (has(m, 'heals others') && (m.timers.heal ?? 1) <= 0) {
    m.timers.heal = r.healsOthers.every;
    const hurt = level.monsters.find(
      (o) => o !== m && o.alive && o.hostile === m.hostile && o.health < o.maxHealth && stepsBetween(o.pos, m.pos) <= r.healsOthers.range && lineClear(game, m.pos, o.pos),
    );
    if (hurt) game.heal(hurt, roll(game.random, r.healsOthers.amount), `${m.def.name}'s healing`);
  }
}

/** The direction from a to b if b lies on a straight or diagonal line from a. */
export function straightLine(a: Point, b: Point): Direction | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return null;
  if (dx !== 0 && dy !== 0 && Math.abs(dx) !== Math.abs(dy)) return null;
  return directionTo({ x: 0, y: 0 }, { x: Math.sign(dx), y: Math.sign(dy) });
}

/** Whether nothing opaque lies between two squares, by Bresenham's line. */
export function lineClear(game: Game, a: Point, b: Point): boolean {
  let x = a.x;
  let y = a.y;
  const dx = Math.abs(b.x - a.x);
  const dy = -Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1;
  const sy = a.y < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    if (x === b.x && y === b.y) return true;
    if (!(x === a.x && y === a.y) && game.level.opaque({ x, y })) return false;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}
