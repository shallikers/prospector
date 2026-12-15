/**
 * Points and directions on the grid. x runs east, y runs south, as on a
 * map read from the top.
 */

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** The eight ways the prospector can step, named by compass point. */
export type Direction = 'north' | 'south' | 'east' | 'west' | 'northeast' | 'northwest' | 'southeast' | 'southwest';

/** How far one step in each direction moves. */
export const STEP: Readonly<Record<Direction, Point>> = {
  north: { x: 0, y: -1 },
  south: { x: 0, y: 1 },
  east: { x: 1, y: 0 },
  west: { x: -1, y: 0 },
  northeast: { x: 1, y: -1 },
  northwest: { x: -1, y: -1 },
  southeast: { x: 1, y: 1 },
  southwest: { x: -1, y: 1 },
};

export const DIRECTIONS = Object.keys(STEP) as readonly Direction[];

export function add(a: Point, b: Point): Point {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

/** Whether a step changes both x and y. */
export function isDiagonal(step: Point): boolean {
  return step.x !== 0 && step.y !== 0;
}

/** Steps between two points when diagonal moves count as one, as in Hack. */
export function stepsBetween(a: Point, b: Point): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** Straight-line distance, used for the lantern's round pool of light. */
export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The direction of a step to a neighbouring point, or null if it is not a neighbour. */
export function directionTo(from: Point, to: Point): Direction | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  for (const direction of DIRECTIONS) {
    const step = STEP[direction];
    if (step.x === dx && step.y === dy) return direction;
  }
  return null;
}

/** A key for a point, for use in sets and maps. */
export function key(point: Point): string {
  return `${point.x},${point.y}`;
}
