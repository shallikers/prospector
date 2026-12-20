import type { Game } from '../rules/game/game';
import { DIRECTIONS, type Direction, STEP, add, key, type Point } from '../rules/grid';

/**
 * Finding a way across the squares the prospector knows: for walking to a
 * tapped square, and for the bots. Only seen squares are used, so a path
 * never gives away what the prospector has not seen.
 */

/** Whether a step breaks the doorway rule: nothing moves diagonally into or out of a doorway. */
export function doorwayBlocks(game: Game, from: Point, to: Point): boolean {
  if (from.x === to.x || from.y === to.y) return false;
  return game.level.square(from) === 'door' || game.level.square(to) === 'door';
}

/** Whether the prospector would walk on a square: seen, walkable, no found trap, and no monster in sight on it. */
export function knownWalkable(game: Game, at: Point): boolean {
  const level = game.level;
  const k = key(at);
  if (!level.seen.has(k) || !level.walkable(at)) return false;
  if (level.traps.get(k)?.found) return false;
  const m = level.monsterAt(at);
  return !(m && game.sees(m));
}

/**
 * The first step of a shortest known path to any goal square, or null if
 * none can be reached. Extra tests can rule out more squares. Goals must
 * pass the tests too, unless goalMayBeBlocked is set: then a goal ends the
 * path even if it cannot be walked on, as a tapped monster can.
 */
export function firstStep(
  game: Game,
  goals: ReadonlySet<string>,
  passable: (at: Point) => boolean = (at) => knownWalkable(game, at),
  goalMayBeBlocked = false,
): Direction | null {
  if (goals.size === 0) return null;
  const start = game.prospector.pos;
  const startKey = key(start);
  const first = new Map<string, Direction>();
  const queue: Point[] = [start];
  const visited = new Set([startKey]);
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]!;
    const k = key(at);
    for (const d of DIRECTIONS) {
      const n = add(at, STEP[d]);
      const nk = key(n);
      if (visited.has(nk) || doorwayBlocks(game, at, n)) continue;
      visited.add(nk);
      const step = k === startKey ? d : first.get(k)!;
      if (goalMayBeBlocked && goals.has(nk)) return step;
      if (!passable(n)) continue;
      if (goals.has(nk)) return step;
      first.set(nk, step);
      queue.push(n);
    }
  }
  return null;
}

/**
 * The one of the eight directions that points most nearly at a square, for
 * throwing or zapping at a tapped target. Null for the prospector's own square.
 */
export function aimAt(from: Point, to: Point): Direction | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return null;
  let best: Direction = DIRECTIONS[0]!;
  let bestScore = -Infinity;
  const length = Math.hypot(dx, dy);
  for (const d of DIRECTIONS) {
    const s = STEP[d];
    const score = (s.x * dx + s.y * dy) / (Math.hypot(s.x, s.y) * length);
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}
