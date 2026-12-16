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

/** A strip of floor in front of a set-back wall: its edges in world units, like a wall block's. */
export interface Strip extends WallBox {
  /** The kind of open square beside it. */
  readonly beside: TileKind;
}

/**
 * Where every wall block goes, which wall squares need floor under them, and the strips of floor themselves.
 * `headers` are the walls over doorways, set in from both faces of the wall; they stand above the lintel.
 */
export interface WallPlan {
  readonly boxes: readonly WallBox[];
  readonly headers: readonly WallBox[];
  readonly ledges: readonly Ledge[];
  readonly strips: readonly Strip[];
}

/** Squares a wall stands back from: everything with a floor, or a drop. */
const OPEN: ReadonlySet<TileKind> = new Set(['floor', 'corridor', 'door', 'stairsDown', 'chasm', 'well', 'pillar']);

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
 * Over each door the wall carries on as a header, `doorInset` further in from
 * each face than the wall itself.
 *
 * @param setback How far a wall's face stands back from the edge of its square, as a share of the square.
 * @param doorInset How much further in a door's header stands, on each side.
 */
export function planWalls(map: TileMap, setback: number, doorInset = 0): WallPlan {
  const boxes: WallBox[] = [];
  const headers: WallBox[] = [];
  const ledges: Ledge[] = [];
  const strips: Strip[] = [];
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
    if (tile.kind === 'door') {
      const { x, y } = cell;
      const half = 0.5 - setback - doorInset;
      headers.push(
        doorRunsNorthSouth(map, cell)
          ? { cell, west: x - 0.5, east: x + 0.5, north: y - half, south: y + half }
          : { cell, west: x - half, east: x + half, north: y - 0.5, south: y + 0.5 },
      );
      continue;
    }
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
      // Join the solid strips of each band into as few blocks as possible, and the open ones into strips of floor.
      const [north, south] = bands[j] ?? [0, 0];
      for (const wanted of [true, false]) {
        let start = -1;
        for (let i = 0; i <= 3; i++) {
          const matches = i < 3 && solid(i, j) === wanted;
          if (i < 3 && !solid(i, j)) setBack = true;
          if (matches && start < 0) start = i;
          if (!matches && start >= 0) {
            const [west] = bands[start] ?? [0, 0];
            const [, east] = bands[i - 1] ?? [0, 0];
            const edges = { cell, west: x + west, east: x + east, north: y + north, south: y + south };
            if (wanted) boxes.push(edges);
            else strips.push({ ...edges, beside });
            start = -1;
          }
        }
      }
    }
    if (setBack) ledges.push({ cell, beside });
  }
  return { boxes, headers, ledges, strips };
}

/**
 * The open squares a wall square takes its light from, so that the light on
 * a wall changes where the light on the floor in front of it changes, and a
 * seen square's walls show as soon as the square is seen. These are the open
 * squares beside it, and a diagonal one only at an inside corner, where both
 * squares between are solid, so walls never run on past the last seen square.
 * A door counts as wall here, for the header over it. Any other square takes
 * only its own light, so it has none.
 */
export function lightSources(map: TileMap, point: Point): Point[] {
  const kind = map.at(point).kind;
  if (kind !== 'wall' && kind !== 'rock' && kind !== 'door') return [];
  const solid = (x: number, y: number): boolean => {
    const there = map.at({ x, y }).kind;
    return there === 'wall' || there === 'rock';
  };
  const sources: Point[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const x = point.x + dx;
      const y = point.y + dy;
      if (solid(x, y)) continue;
      if (dx !== 0 && dy !== 0 && !(solid(x, point.y) && solid(point.x, y))) continue;
      sources.push({ x, y });
    }
  }
  return sources;
}

/** A door with wall to its east or west has its passage running north to south. */
export function doorRunsNorthSouth(map: TileMap, point: Point): boolean {
  const wallTo = (dx: number): boolean => map.at({ x: point.x + dx, y: point.y }).kind === 'wall';
  return wallTo(-1) || wallTo(1);
}

/**
 * A test for whether a point, in world units, is open floor: an open square,
 * or a strip of floor in front of a set-back wall.
 */
export function openTest(map: TileMap, plan: WallPlan): (wx: number, wz: number) => boolean {
  const boxesAt = new Map<string, WallBox[]>();
  for (const box of plan.boxes) {
    const key = `${box.cell.x},${box.cell.y}`;
    boxesAt.set(key, [...(boxesAt.get(key) ?? []), box]);
  }
  return (wx, wz) => {
    const cell = { x: Math.round(wx), y: Math.round(wz) };
    if (OPEN.has(map.at(cell).kind)) return true;
    const boxes = boxesAt.get(`${cell.x},${cell.y}`);
    return boxes !== undefined && !boxes.some((b) => wx > b.west && wx < b.east && wz > b.north && wz < b.south);
  };
}

/**
 * A fine map of the level, `perSquare` samples to a square each way, saying
 * how far each point lies inside a wall. Open floor, including the strip in
 * front of a set-back wall, is 0. Inside a wall, or under the header over a
 * door, it is the distance to the nearest open floor, in squares. Rock with no wall in it is `VOID`.
 *
 * The wall shader reads it to paint faces that look into rock black, and to
 * fade a wall's top as it runs back into the dark.
 */
export interface OpenField {
  readonly width: number;
  readonly height: number;
  readonly perSquare: number;
  /** Row by row, from the map's north-west corner. */
  readonly distance: Float32Array;
}

/** The field's value for rock with no wall in it: far from anything. */
export const VOID = 1e9;

/** A wall sample before its distance is known. */
export const UNKNOWN = 1e8;

export function openField(map: TileMap, plan: WallPlan, perSquare: number): OpenField {
  const width = map.width * perSquare;
  const height = map.height * perSquare;
  const distance = new Float32Array(width * height);
  const boxesAt = new Map<string, WallBox[]>();
  // A door's header counts as wall, so the tops either side fade straight across it.
  for (const box of [...plan.boxes, ...plan.headers]) {
    const key = `${box.cell.x},${box.cell.y}`;
    boxesAt.set(key, [...(boxesAt.get(key) ?? []), box]);
  }
  const step = 1 / perSquare;
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      // The sample's centre in world units. Square x spans x - 0.5 to x + 0.5.
      const wx = (i + 0.5) * step - 0.5;
      const wz = (j + 0.5) * step - 0.5;
      const cell = { x: Math.round(wx), y: Math.round(wz) };
      const boxes = boxesAt.get(`${cell.x},${cell.y}`);
      let value: number;
      const kind = map.at(cell).kind;
      if (OPEN.has(kind) && kind !== 'door') value = 0;
      else if (!boxes) value = kind === 'door' ? 0 : VOID;
      else value = boxes.some((b) => wx > b.west && wx < b.east && wz > b.north && wz < b.south) ? UNKNOWN : 0;
      distance[j * width + i] = value;
    }
  }
  sweepDistance(distance, width, height, step);
  return { width, height, perSquare, distance };
}

/**
 * Two sweeps of a distance transform, in place: each wall sample takes the
 * nearest open sample's distance, in world units. Open samples hold 0, wall
 * samples `UNKNOWN`, and samples of rock with no wall `VOID`, which stay as
 * they are. A diagonal step costs the same as a straight one, so distance is
 * measured square-wise and a fade turns an inside corner at a right angle,
 * as the stone does, rather than in a curve.
 */
export function sweepDistance(distance: Float32Array, width: number, height: number, step: number): void {
  const relax = (i: number, j: number, di: number, dj: number): void => {
    const ni = i + di;
    const nj = j + dj;
    if (ni < 0 || nj < 0 || ni >= width || nj >= height) return;
    const here = j * width + i;
    const there = distance[nj * width + ni] ?? VOID;
    if (there === VOID) return;
    const current = distance[here] ?? VOID;
    if (there + 1 < current) distance[here] = there + 1;
  };
  const isWall = (i: number, j: number): boolean => {
    const value = distance[j * width + i] ?? VOID;
    return value > 0 && value < VOID;
  };
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      if (!isWall(i, j)) continue;
      relax(i, j, -1, 0);
      relax(i, j, 0, -1);
      relax(i, j, -1, -1);
      relax(i, j, 1, -1);
    }
  }
  for (let j = height - 1; j >= 0; j--) {
    for (let i = width - 1; i >= 0; i--) {
      if (!isWall(i, j)) continue;
      relax(i, j, 1, 0);
      relax(i, j, 0, 1);
      relax(i, j, 1, 1);
      relax(i, j, -1, 1);
    }
  }
  for (let k = 0; k < distance.length; k++) {
    const value = distance[k] ?? VOID;
    if (value > 0 && value < VOID) distance[k] = value * step;
  }
}
