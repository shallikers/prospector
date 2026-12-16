import type { Point } from '../rules/grid';
import type { TileKind, TileMap } from '../rules/tileMap';

/** One solid block of wall, seen from above: its edges in world units. */
export interface WallBox {
  /** The map square the block stands on, for its light. */
  readonly cell: Point;
  readonly west: number;
  readonly east: number;
  readonly north: number;
  readonly south: number;
}

/** A wall or rock square whose wall is set back, so a strip of floor shows on it. */
export interface Ledge {
  readonly cell: Point;
  /** The kind of open square beside it, which sets the strip's colour. */
  readonly beside: TileKind;
}

/** Where every wall block goes, and which wall squares need floor under them. */
export interface WallPlan {
  readonly boxes: readonly WallBox[];
  readonly ledges: readonly Ledge[];
}

/** Squares a wall stands back from: everything with a floor, or a drop. */
const OPEN: ReadonlySet<TileKind> = new Set(['floor', 'corridor', 'door', 'stairsDown', 'chasm', 'well']);

/**
 * Lay out the walls of a level.
 *
 * Every wall square, and every rock square that touches an open square, is
 * split into three bands each way: a strip of `setback` at each edge and the
 * middle. A strip that faces an open square is left out, so the wall's face
 * stands back from the floor. The middle is always solid.
 *
 * A door counts as wall along the line of its wall, so the wall runs straight
 * into the door's frame. Rock beside a corridor becomes the corridor's walls.
 *
 * @param setback How far a wall's face stands back from the edge of its square, as a share of the square.
 */
export function planWalls(map: TileMap, setback: number): WallPlan {
  const boxes: WallBox[] = [];
  const ledges: Ledge[] = [];
  const kindAt = (x: number, y: number): TileKind => map.at({ x, y }).kind;
  const open = (x: number, y: number): boolean => OPEN.has(kindAt(x, y));
  // A door beside a wall continues the wall's line, so the wall does not stand back from it.
  const openFace = (x: number, y: number): boolean => open(x, y) && kindAt(x, y) !== 'door';
  // The three bands across a square, from its west or north edge.
  const bands: readonly (readonly [number, number])[] = [
    [-0.5, -0.5 + setback],
    [-0.5 + setback, 0.5 - setback],
    [0.5 - setback, 0.5],
  ];

  for (const [cell, tile] of map.each()) {
    if (tile.kind !== 'wall' && tile.kind !== 'rock') continue;
    const { x, y } = cell;
    let touchesOpen = false;
    let beside: TileKind | null = null;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx !== 0 || dy !== 0) && open(x + dx, y + dy)) {
          touchesOpen = true;
          // Prefer the colour of a square straight beside the wall over one at a corner.
          if (beside === null || dx === 0 || dy === 0) beside = kindAt(x + dx, y + dy);
        }
      }
    }
    // Rock buried in rock, or a wall with nothing open around it, is never seen.
    if (!touchesOpen || beside === null) continue;

    // solid(i, j): band i across (west to east), band j down (north to south). 0 and 2 are edge strips.
    const solid = (i: number, j: number): boolean => {
      const dx = i - 1;
      const dy = j - 1;
      if (dx === 0 && dy === 0) return true;
      if (dx === 0 || dy === 0) return !openFace(x + dx, y + dy);
      // A corner strip goes when any square around that corner is open.
      return !(open(x + dx, y) || open(x, y + dy) || open(x + dx, y + dy));
    };

    let setBack = false;
    for (let j = 0; j < 3; j++) {
      // Join the solid strips of each band into as few blocks as possible.
      let start = -1;
      for (let i = 0; i <= 3; i++) {
        const isSolid = i < 3 && solid(i, j);
        if (i < 3 && !isSolid) setBack = true;
        if (isSolid && start < 0) start = i;
        if (!isSolid && start >= 0) {
          const [west] = bands[start] ?? [0, 0];
          const [, east] = bands[i - 1] ?? [0, 0];
          const [north, south] = bands[j] ?? [0, 0];
          boxes.push({ cell, west: x + west, east: x + east, north: y + north, south: y + south });
          start = -1;
        }
      }
    }
    if (setBack) ledges.push({ cell, beside });
  }
  return { boxes, ledges };
}
