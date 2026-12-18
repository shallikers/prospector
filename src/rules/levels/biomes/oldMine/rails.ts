import type { Point } from '../../../grid';
import type { LevelBuilder } from '../../level';

/**
 * The Old Mine's rail line: track laid square by square along a dug way.
 * A rail-section model runs north to south; a quarter turn lays it east to
 * west. Where the line bends, the piece follows the way it leaves the bend.
 */

/** The quarter turn that lays a rail piece from one square towards the next. */
export function railTurn(from: Point, to: Point): number {
  return from.y === to.y ? 1 : 0;
}

/**
 * Lay rail pieces on each square of a line, given in order. Squares that are
 * not plain floor or passage, such as stairs, are skipped. Returns the keys
 * of the squares that took a rail.
 */
export function layRails(b: LevelBuilder, line: readonly Point[]): Set<number> {
  const laid = new Set<number>();
  for (let i = 0; i < line.length; i++) {
    const p = line[i]!;
    const g = b.ground(p.x, p.y);
    if (g !== 'corridor' && g !== 'floor') continue;
    const next = line[i + 1];
    const previous = line[i - 1];
    const turn = next ? railTurn(p, next) : previous ? railTurn(previous, p) : 0;
    b.feature('rail-section', p.x, p.y, false, turn);
    laid.add(p.y * b.width + p.x);
  }
  return laid;
}

/**
 * Carry a line on into a chamber: from its last square, straight on in the
 * way it was heading, while the ground is floor. Returns the squares added.
 */
export function runOn(b: LevelBuilder, line: readonly Point[], most: number): Point[] {
  const last = line[line.length - 1];
  const before = line[line.length - 2];
  if (!last || !before) return [];
  const dir = { x: last.x - before.x, y: last.y - before.y };
  const out: Point[] = [];
  let { x, y } = last;
  for (let i = 0; i < most; i++) {
    x += dir.x;
    y += dir.y;
    if (b.ground(x, y) !== 'floor') break;
    // Stop one short of the far wall, so the cart is not jammed against it.
    if (b.ground(x + dir.x, y + dir.y) !== 'floor' && out.length > 0) break;
    out.push({ x, y });
  }
  return out;
}
