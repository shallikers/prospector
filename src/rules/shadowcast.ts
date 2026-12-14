import type { Point } from './grid';

/**
 * Line of sight by symmetric shadowcasting on the grid.
 *
 * The view is split into four quarters, north, east, south and west. Each
 * quarter is scanned row by row outwards from the viewer. A wall casts a
 * shadow, a wedge between two slopes, and later rows skip what lies in it.
 * This is the same idea roguelikes have used since the 1990s, in the
 * symmetric form described by Albert Ford: if A can see B, B can see A.
 *
 * @param origin Where the viewer stands.
 * @param blocksSight Whether a square stops sight. Squares off the map should block.
 * @param radius How many rows out to scan.
 * @returns The keys "x,y" of every square in sight, the viewer's own included.
 */
export function shadowcast(origin: Point, blocksSight: (point: Point) => boolean, radius: number): Set<string> {
  const seen = new Set<string>([`${origin.x},${origin.y}`]);
  for (const quarter of QUARTERS) {
    const toMap = (depth: number, column: number): Point => quarter(origin, depth, column);
    scanRow({ depth: 1, start: -1, end: 1 }, toMap, blocksSight, radius, seen);
  }
  return seen;
}

interface Row {
  readonly depth: number;
  /** The slopes that bound the part of the row still in light. */
  start: number;
  end: number;
}

type Quarter = (origin: Point, depth: number, column: number) => Point;

/** Turn (depth, column) in a quarter into a map point. */
const QUARTERS: readonly Quarter[] = [
  (o, d, c) => ({ x: o.x + c, y: o.y - d }),
  (o, d, c) => ({ x: o.x + d, y: o.y + c }),
  (o, d, c) => ({ x: o.x + c, y: o.y + d }),
  (o, d, c) => ({ x: o.x - d, y: o.y + c }),
];

function scanRow(
  row: Row,
  toMap: (depth: number, column: number) => Point,
  blocksSight: (point: Point) => boolean,
  radius: number,
  seen: Set<string>,
): void {
  if (row.depth > radius) return;
  let previousWasWall: boolean | null = null;
  const first = roundTiesUp(row.depth * row.start);
  const last = roundTiesDown(row.depth * row.end);
  for (let column = first; column <= last; column++) {
    const point = toMap(row.depth, column);
    const wall = blocksSight(point);
    if (wall || isSymmetric(row, column)) seen.add(`${point.x},${point.y}`);
    if (previousWasWall === true && !wall) row.start = slope(row.depth, column);
    if (previousWasWall === false && wall) {
      scanRow({ depth: row.depth + 1, start: row.start, end: slope(row.depth, column) }, toMap, blocksSight, radius, seen);
    }
    previousWasWall = wall;
  }
  if (previousWasWall === false) {
    scanRow({ depth: row.depth + 1, start: row.start, end: row.end }, toMap, blocksSight, radius, seen);
  }
}

/** The slope of a square's near edge, seen from the viewer. */
function slope(depth: number, column: number): number {
  return (2 * column - 1) / (2 * depth);
}

/** A floor square is seen only if its centre is in the light, which keeps sight symmetric. */
function isSymmetric(row: Row, column: number): boolean {
  return column >= row.depth * row.start && column <= row.depth * row.end;
}

function roundTiesUp(n: number): number {
  return Math.floor(n + 0.5);
}

function roundTiesDown(n: number): number {
  return Math.ceil(n - 0.5);
}
