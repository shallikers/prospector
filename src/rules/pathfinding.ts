import { DIRECTIONS, STEP, add, key, samePoint, type Point } from './grid';

/**
 * Find the shortest walk from one square to another, by breadth-first search:
 * spread outwards one step at a time until the goal is reached. Every step
 * costs the same, diagonals included, as in Hack.
 *
 * @param canStep Whether a single step from one square to its neighbour is allowed.
 * @param limit The most squares to search, so a click on an unreachable square stays cheap.
 * @returns The squares to walk through, not counting the start, or null if there is no way.
 */
export function findPath(start: Point, goal: Point, canStep: (from: Point, to: Point) => boolean, limit = 4000): Point[] | null {
  if (samePoint(start, goal)) return [];
  const cameFrom = new Map<string, Point>();
  const queue: Point[] = [start];
  const seen = new Set([key(start)]);
  for (let head = 0; head < queue.length && seen.size <= limit; head++) {
    const here = queue[head];
    if (!here) break;
    for (const direction of DIRECTIONS) {
      const next = add(here, STEP[direction]);
      const nextKey = key(next);
      if (seen.has(nextKey) || !canStep(here, next)) continue;
      seen.add(nextKey);
      cameFrom.set(nextKey, here);
      if (samePoint(next, goal)) return walkBack(start, next, cameFrom);
      queue.push(next);
    }
  }
  return null;
}

function walkBack(start: Point, goal: Point, cameFrom: Map<string, Point>): Point[] {
  const path: Point[] = [];
  let at: Point | undefined = goal;
  while (at && !samePoint(at, start)) {
    path.push(at);
    at = cameFrom.get(key(at));
  }
  return path.reverse();
}
