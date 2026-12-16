import type { Point } from './grid';

/** What a square of the map is made of. */
/** A pillar stands on a square of its own: it blocks the way, but not the view. */
export type TileKind = 'rock' | 'wall' | 'floor' | 'corridor' | 'door' | 'stairsDown' | 'chasm' | 'well' | 'pillar';

/** Where a square's baked light comes from: a lit room, a dark room, or a corridor. */
export type Area = 'litRoom' | 'darkRoom' | 'corridor' | 'none';

export interface Tile {
  readonly kind: TileKind;
  /** Baked light: true for every square of a lit room, including its walls, door and features. */
  readonly lit: boolean;
  /** The kind of place the square belongs to, for the ambient light and the messages. */
  readonly area: Area;
}

/**
 * The map's letters, close to Hack's. Walls are - and |, a lit room's floor
 * is a full stop and a dark room's is a comma.
 */
const LEGEND: Readonly<Record<string, TileKind>> = {
  ' ': 'rock',
  '-': 'wall',
  '|': 'wall',
  '.': 'floor',
  ',': 'floor',
  '#': 'corridor',
  '+': 'door',
  '>': 'stairsDown',
  ':': 'chasm',
  '{': 'well',
  I: 'pillar',
};

const WALKABLE: ReadonlySet<TileKind> = new Set(['floor', 'corridor', 'door', 'stairsDown']);
const OPAQUE: ReadonlySet<TileKind> = new Set(['rock', 'wall']);

/** Whether the prospector or a monster can stand on a kind of square. */
export function isWalkable(kind: TileKind): boolean {
  return WALKABLE.has(kind);
}

/** Whether a kind of square blocks sight. */
export function isOpaque(kind: TileKind): boolean {
  return OPAQUE.has(kind);
}

const OUTSIDE: Tile = { kind: 'rock', lit: false, area: 'none' };

/**
 * The map of a level: a grid of tiles, with each square's light baked in
 * when the map is made. It holds no drawing.
 */
export class TileMap {
  readonly width: number;
  readonly height: number;
  readonly #tiles: Tile[];

  constructor(width: number, height: number, tiles: Tile[]) {
    if (tiles.length !== width * height) throw new Error('A tile map needs one tile for every square');
    this.width = width;
    this.height = height;
    this.#tiles = tiles;
  }

  /**
   * Make a map from rows of letters, as written in a data file. A full stop
   * is lit floor and a comma is dark floor. Walls, doors and features take
   * the light of a lit room next to them.
   */
  static parse(rows: readonly string[]): TileMap {
    const height = rows.length;
    const width = Math.max(0, ...rows.map((row) => row.length));
    const letterAt = (x: number, y: number): string => rows[y]?.[x] ?? ' ';
    const tiles: Tile[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const letter = letterAt(x, y);
        const kind = LEGEND[letter];
        if (!kind) throw new Error(`Unknown map letter "${letter}" at ${x},${y}`);
        tiles.push(bakeTile(kind, letter, x, y, letterAt));
      }
    }
    return new TileMap(width, height, tiles);
  }

  inBounds(point: Point): boolean {
    return point.x >= 0 && point.y >= 0 && point.x < this.width && point.y < this.height;
  }

  /** The tile at a point. Outside the map is solid rock. */
  at(point: Point): Tile {
    if (!this.inBounds(point)) return OUTSIDE;
    return this.#tiles[point.y * this.width + point.x] ?? OUTSIDE;
  }

  /** Every point on the map with its tile, row by row. */
  *each(): Generator<[Point, Tile]> {
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) yield [{ x, y }, this.at({ x, y })];
    }
  }
}

/** Work out a square's baked light and area from its letter and its neighbours. */
function bakeTile(kind: TileKind, letter: string, x: number, y: number, letterAt: (x: number, y: number) => string): Tile {
  if (letter === '.') return { kind, lit: true, area: 'litRoom' };
  if (letter === ',') return { kind, lit: false, area: 'darkRoom' };
  if (letter === '#') return { kind, lit: false, area: 'corridor' };
  if (letter === ' ') return { kind, lit: false, area: 'none' };
  // Walls, doors and features belong to the room beside them. A lit room lights its own edges.
  let nearDark = false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const near = letterAt(x + dx, y + dy);
      if (near === '.') return { kind, lit: true, area: 'litRoom' };
      if (near === ',') nearDark = true;
    }
  }
  return { kind, lit: false, area: nearDark ? 'darkRoom' : 'corridor' };
}
