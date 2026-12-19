import type { Point } from '../grid';
import { key } from '../grid';
import type { SeededRandom } from '../../core/random';
import { ITEMS, type TrapId } from './data';
import type { Item } from './items';
import type { Monster } from './monster';

/**
 * One level of the stage 0 dungeon: its squares, its light, its rooms, and
 * what lies in it. The generator (build 2) makes these; the tests make
 * small ones by hand from rows of letters.
 */

export type Square =
  | 'rock'
  | 'wall'
  | 'floor'
  | 'corridor'
  | 'door'
  | 'secretDoor'
  | 'stairsUp'
  | 'stairsDown'
  | 'well'
  | 'obelisk'
  | 'chasm'
  | 'ironDoor'
  | 'portal'
  | 'altar'
  /** An iron gate: walkable only while raised. Seen through either way. */
  | 'portcullis'
  /** A wall with a lever on it. Walking into it pulls the lever. */
  | 'lever'
  /** A piece of scenery that blocks the square but not the view, such as a statue or a brazier. */
  | 'scenery';

export interface Trap {
  readonly kind: TrapId;
  found: boolean;
}

export interface Well {
  drinks: number;
}

export interface Obelisk {
  read: boolean;
}

/** A portcullis square, raised or let down. */
export interface Gate {
  open: boolean;
}

/** A piece of scenery for the views to draw, by its model id, turned in quarter turns from facing south. */
export interface Scenery {
  readonly id: string;
  readonly turn: number;
}

const WALKABLE: ReadonlySet<Square> = new Set(['floor', 'corridor', 'door', 'stairsUp', 'stairsDown', 'portal', 'altar']);
const OPAQUE: ReadonlySet<Square> = new Set(['rock', 'wall', 'secretDoor', 'ironDoor', 'lever']);

export function walkable(square: Square): boolean {
  return WALKABLE.has(square);
}

export function opaque(square: Square): boolean {
  return OPAQUE.has(square);
}

/** The letters used to draw a level by hand in tests, close to Hack's. */
const LEGEND: Readonly<Record<string, Square>> = {
  ' ': 'rock',
  '-': 'wall',
  '|': 'wall',
  '.': 'floor',
  ',': 'floor',
  '#': 'corridor',
  '+': 'door',
  S: 'secretDoor',
  '<': 'stairsUp',
  '>': 'stairsDown',
  '{': 'well',
  '0': 'obelisk',
  ':': 'chasm',
  '=': 'ironDoor',
  O: 'portal',
  _: 'altar',
};

export class Level {
  readonly depth: number;
  readonly width: number;
  readonly height: number;
  readonly #squares: Square[];
  readonly #lit: boolean[];
  /** Which room each square belongs to, or -1 for passages and rock. */
  readonly #room: number[];
  readonly items = new Map<string, Item[]>();
  readonly traps = new Map<string, Trap>();
  readonly wells = new Map<string, Well>();
  readonly obelisks = new Map<string, Obelisk>();
  readonly monsters: Monster[] = [];
  /** Squares the prospector has seen. */
  readonly seen = new Set<string>();
  /** Where the prospector arrives from above. */
  arrival: Point;
  /** Where each stairs down leads on the level below, by the stairs' key. Unlisted stairs lead to its arrival. */
  readonly stairsLead = new Map<string, Point>();
  /** Webs spun by monsters. A web holds like a sticky monster. */
  readonly webs = new Set<string>();
  /** Holes dug down by a wand of digging: 1 a small pit, 2 a bigger pit, 3 a hole. */
  readonly digs = new Map<string, number>();
  /** Squares that cannot be dug, such as the Maze's outer walls. */
  readonly undiggable = new Set<string>();
  /** The whole level cannot be dug, as in the Temple. */
  noDigging = false;
  /** The floor cannot be dug down through, as in the Maze above the sealed Temple. */
  noDiggingDown = false;
  /** Stones found by a potion of detect gems: shown, but not which is which. */
  readonly detectedStones = new Set<string>();
  /** Every portcullis square, raised or let down. */
  readonly gates = new Map<string, Gate>();
  /** The portcullis squares each lever works, by the lever's key. */
  readonly levers = new Map<string, string[]>();
  /** Scenery the views draw, by square: statues, braziers, banners, bones. */
  readonly scenery = new Map<string, Scenery>();

  constructor(depth: number, width: number, height: number, squares: Square[], lit: boolean[], room: number[], arrival: Point) {
    if (squares.length !== width * height || lit.length !== squares.length || room.length !== squares.length) {
      throw new Error('A level needs one square, light and room for every square');
    }
    this.depth = depth;
    this.width = width;
    this.height = height;
    this.#squares = squares;
    this.#lit = lit;
    this.#room = room;
    this.arrival = arrival;
    squares.forEach((square, i) => {
      const at = key({ x: i % width, y: Math.floor(i / width) });
      if (square === 'well') this.wells.set(at, { drinks: 0 });
      if (square === 'obelisk') this.obelisks.set(at, { read: false });
    });
  }

  /**
   * Make a level from rows of letters. A full stop is lit floor and a comma
   * is dark floor. Each lit or dark area of floor joined together is a room.
   * The prospector arrives on the stairs up, or the first floor square.
   */
  static parse(depth: number, rows: readonly string[], random?: SeededRandom): Level {
    const height = rows.length;
    const width = Math.max(0, ...rows.map((row) => row.length));
    const squares: Square[] = [];
    const lit: boolean[] = [];
    const roomish: boolean[] = [];
    let arrival: Point | null = null;
    let firstFloor: Point | null = null;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const letter = rows[y]?.[x] ?? ' ';
        const square = LEGEND[letter];
        if (!square) throw new Error(`Unknown map letter "${letter}"`);
        squares.push(square);
        lit.push(letter === '.');
        roomish.push(letter === '.' || letter === ',');
        if (square === 'stairsUp') arrival = { x, y };
        if (!firstFloor && square === 'floor') firstFloor = { x, y };
      }
    }
    const room = new Array<number>(squares.length).fill(-1);
    let next = 0;
    for (let i = 0; i < squares.length; i++) {
      if (!roomish[i] || room[i] !== -1) continue;
      const stack = [i];
      room[i] = next;
      while (stack.length > 0) {
        const at = stack.pop()!;
        const x = at % width;
        const y = Math.floor(at / width);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const j = ny * width + nx;
          if (roomish[j] && room[j] === -1) {
            room[j] = next;
            stack.push(j);
          }
        }
      }
      next++;
    }
    // Walls, doors and features next to a lit room take its light, as in Hack.
    for (let i = 0; i < squares.length; i++) {
      if (lit[i] || squares[i] === 'corridor' || squares[i] === 'rock') continue;
      const x = i % width;
      const y = Math.floor(i / width);
      for (let dy = -1; dy <= 1 && !lit[i]; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const j = ny * width + nx;
          if (roomish[j] && rows[ny]?.[nx] === '.') {
            lit[i] = true;
            if (room[i] === -1 && squares[i] !== 'wall' && squares[i] !== 'door') room[i] = room[j]!;
            break;
          }
        }
      }
    }
    const level = new Level(depth, width, height, squares, lit, room, arrival ?? firstFloor ?? { x: 0, y: 0 });
    // Each well gets 2 to 4 drinks. Without a random stream, as in tests, it gets the middle of the range.
    const [least, most] = ITEMS.well.drinks as [number, number];
    for (const well of level.wells.values()) well.drinks = random ? random.int(least, most) : Math.round((least + most) / 2);
    return level;
  }

  inside(point: Point): boolean {
    return point.x >= 0 && point.y >= 0 && point.x < this.width && point.y < this.height;
  }

  #index(point: Point): number {
    return point.y * this.width + point.x;
  }

  square(point: Point): Square {
    return this.inside(point) ? this.#squares[this.#index(point)]! : 'rock';
  }

  setSquare(point: Point, square: Square): void {
    if (this.inside(point)) this.#squares[this.#index(point)] = square;
  }

  lit(point: Point): boolean {
    return this.inside(point) && this.#lit[this.#index(point)]!;
  }

  setLit(point: Point, value: boolean): void {
    if (this.inside(point)) this.#lit[this.#index(point)] = value;
  }

  /** The room a square belongs to, or -1 in a passage. */
  room(point: Point): number {
    return this.inside(point) ? this.#room[this.#index(point)]! : -1;
  }

  /** Whether a square can be dug through with a pick or a wand. */
  diggable(point: Point): boolean {
    const square = this.square(point);
    if (this.noDigging || this.undiggable.has(key(point)) || !this.inside(point)) return false;
    return square === 'rock' || square === 'wall' || square === 'secretDoor';
  }

  walkable(point: Point): boolean {
    const square = this.square(point);
    if (square === 'portcullis') return this.gates.get(key(point))?.open ?? false;
    return walkable(square);
  }

  opaque(point: Point): boolean {
    return opaque(this.square(point));
  }

  monsterAt(point: Point): Monster | undefined {
    return this.monsters.find((m) => m.alive && m.pos.x === point.x && m.pos.y === point.y);
  }

  itemsAt(point: Point): Item[] {
    return this.items.get(key(point)) ?? [];
  }

  addItem(point: Point, item: Item): void {
    const at = key(point);
    const list = this.items.get(at) ?? [];
    list.push(item);
    this.items.set(at, list);
  }

  removeItem(point: Point, item: Item): void {
    const at = key(point);
    const list = (this.items.get(at) ?? []).filter((i) => i !== item);
    if (list.length === 0) this.items.delete(at);
    else this.items.set(at, list);
  }

  /** Every square of a kind, such as every floor square. */
  every(test: (square: Square, point: Point) => boolean): Point[] {
    const out: Point[] = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const point = { x, y };
        if (test(this.square(point), point)) out.push(point);
      }
    }
    return out;
  }
}
