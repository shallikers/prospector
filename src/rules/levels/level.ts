import { SeededRandom } from '../../core/random';
import type { Point } from '../grid';

/**
 * A generated level, as plain data: the ground of every square, what stands
 * on it, and who is there. It holds no drawing. The level prototypes draw it,
 * and the game will later play on it.
 */

/** What a square's ground is. */
export type Ground =
  | 'rock'
  | 'wall'
  | 'floor'
  | 'corridor'
  | 'door'
  | 'secretDoor'
  | 'stairsUp'
  | 'stairsDown'
  | 'chasm'
  | 'shallowWater'
  | 'deepWater'
  | 'lava'
  | 'bridge'
  | 'rubble'
  | 'pillar'
  | 'web'
  | 'portcullis';

/** How a square was made: laid by builders, cut by miners, or left by nature. It sets the look. */
export type Made = 'built' | 'dug' | 'natural';

export interface Square {
  readonly ground: Ground;
  /** Baked light: true in a lit room and on its walls. */
  readonly lit: boolean;
  readonly made: Made;
}

/** Something placed on a square: a model from the catalogue, by its id. */
export interface Placed {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** Quarter turns from facing south, 0 to 3: 1 faces east, 2 north, 3 west. */
  readonly turn?: number;
}

/** A scenery piece: a placed model that may block the square. */
export interface Feature extends Placed {
  readonly blocks?: boolean;
}

/** Which level of the dungeon, or one of the extra places outside the 20. */
export type LevelId = number | 'sanctuary' | 'vault';

export interface GeneratedLevel {
  readonly id: LevelId;
  readonly biome: string;
  readonly variant: string;
  /** The seed this level was made from: the same seed always gives the same level. */
  readonly seed: number;
  readonly width: number;
  readonly height: number;
  readonly squares: readonly Square[];
  /** Where the prospector arrives: the stairs up, or the way in. */
  readonly start: Point;
  /** The stairs down, or null where there is no way on. */
  readonly exit: Point | null;
  readonly features: readonly Feature[];
  readonly monsters: readonly Placed[];
  readonly items: readonly Placed[];
  /** What is on this level, in words, for the person looking at it. */
  readonly notes: readonly string[];
}

/** Grounds the prospector can walk on without digging or swimming. */
const WALKABLE: ReadonlySet<Ground> = new Set<Ground>([
  'floor',
  'corridor',
  'door',
  'secretDoor',
  'stairsUp',
  'stairsDown',
  'shallowWater',
  'bridge',
  'web',
  'portcullis',
]);

export function isWalkable(ground: Ground): boolean {
  return WALKABLE.has(ground);
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const ROCK: Square = { ground: 'rock', lit: false, made: 'natural' };

const NEIGHBOURS: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
  { x: 1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: -1, y: -1 },
];
const SIDES = NEIGHBOURS.slice(0, 4);

/**
 * A level being built: a grid of squares with tools for carving rooms,
 * passages and caves, joining them up, and placing things. Each biome's
 * generator uses these tools, then calls finish() to get the level.
 */
export class LevelBuilder {
  readonly width: number;
  readonly height: number;
  readonly random: SeededRandom;
  readonly features: Feature[] = [];
  readonly monsters: Placed[] = [];
  readonly items: Placed[] = [];
  readonly notes: string[] = [];
  start: Point = { x: 1, y: 1 };
  exit: Point | null = null;
  readonly #squares: Square[];
  /** Squares a blocking scenery piece stands on: nobody walks through them. */
  readonly #blocked = new Set<number>();

  constructor(width: number, height: number, seed: number) {
    this.width = width;
    this.height = height;
    this.random = new SeededRandom(seed);
    this.#squares = Array.from({ length: width * height }, () => ROCK);
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  /** Inside, and not on the outer edge, which always stays rock. */
  interior(x: number, y: number): boolean {
    return x >= 1 && y >= 1 && x < this.width - 1 && y < this.height - 1;
  }

  at(x: number, y: number): Square {
    return this.inside(x, y) ? (this.#squares[y * this.width + x] ?? ROCK) : ROCK;
  }

  ground(x: number, y: number): Ground {
    return this.at(x, y).ground;
  }

  set(x: number, y: number, ground: Ground, made: Made = this.at(x, y).made, lit: boolean = this.at(x, y).lit): void {
    if (!this.inside(x, y)) return;
    this.#squares[y * this.width + x] = { ground, made, lit };
  }

  /** Set the light of a square, keeping its ground. */
  light(x: number, y: number, lit: boolean): void {
    const square = this.at(x, y);
    this.set(x, y, square.ground, square.made, lit);
  }

  /** Fill a rectangle with one ground. */
  fill(rect: Rect, ground: Ground, made: Made, lit = false): void {
    for (let y = rect.y; y < rect.y + rect.height; y++) {
      for (let x = rect.x; x < rect.x + rect.width; x++) this.set(x, y, ground, made, lit);
    }
  }

  /** A built room: floor inside the rectangle, walls round it. The walls take the room's light. */
  room(rect: Rect, lit: boolean, made: Made = 'built'): void {
    this.fill({ x: rect.x - 1, y: rect.y - 1, width: rect.width + 2, height: rect.height + 2 }, 'wall', made, lit);
    this.fill(rect, 'floor', made, lit);
  }

  /** Whether a rectangle, with a margin of rock round it, is all rock. */
  isClear(rect: Rect, margin = 1): boolean {
    for (let y = rect.y - margin; y < rect.y + rect.height + margin; y++) {
      for (let x = rect.x - margin; x < rect.x + rect.width + margin; x++) {
        if (!this.interior(x, y) || this.ground(x, y) !== 'rock') return false;
      }
    }
    return true;
  }

  /**
   * A dug passage from one point to another: an L-shaped run, or with
   * `wander` above 0, one that drifts sideways as it goes. It only cuts
   * through rock, and turns walls it meets into doors when `doors` is set.
   */
  passage(from: Point, to: Point, options: { wander?: number; ground?: Ground; made?: Made; doors?: boolean; lit?: boolean } = {}): void {
    const ground = options.ground ?? 'corridor';
    const made = options.made ?? 'dug';
    const wander = options.wander ?? 0;
    let { x, y } = from;
    const cut = (): void => {
      const here = this.ground(x, y);
      if (here === 'rock') this.set(x, y, ground, made, options.lit ?? false);
      else if (here === 'wall' && options.doors !== false) this.set(x, y, 'door');
    };
    cut();
    const horizontalFirst = this.random.next() < 0.5;
    let guard = 0;
    while ((x !== to.x || y !== to.y) && guard++ < 4000) {
      const dx = Math.sign(to.x - x);
      const dy = Math.sign(to.y - y);
      let stepX = horizontalFirst ? dx !== 0 : dy === 0;
      if (wander > 0 && this.random.next() < wander) stepX = !stepX;
      if (stepX && dx === 0) stepX = false;
      if (!stepX && dy === 0) stepX = true;
      const nx = x + (stepX ? dx || (this.random.next() < 0.5 ? 1 : -1) : 0);
      const ny = y + (stepX ? 0 : dy || (this.random.next() < 0.5 ? 1 : -1));
      if (!this.interior(nx, ny)) continue;
      x = nx;
      y = ny;
      cut();
    }
  }

  /**
   * Natural caves in a rectangle, grown by the classic cellular rule: start
   * with rock and floor at random, then let each square follow its
   * neighbours a few times. `openness` is the starting share of floor.
   */
  caves(rect: Rect, openness: number, steps = 4, made: Made = 'natural', lit = false): void {
    const open = new Map<number, boolean>();
    const key = (x: number, y: number): number => y * this.width + x;
    for (let y = rect.y; y < rect.y + rect.height; y++) {
      for (let x = rect.x; x < rect.x + rect.width; x++) open.set(key(x, y), this.random.next() < openness);
    }
    const isOpen = (x: number, y: number): boolean => open.get(key(x, y)) ?? false;
    for (let step = 0; step < steps; step++) {
      const next = new Map<number, boolean>();
      for (let y = rect.y; y < rect.y + rect.height; y++) {
        for (let x = rect.x; x < rect.x + rect.width; x++) {
          let walls = 0;
          for (const n of NEIGHBOURS) if (!isOpen(x + n.x, y + n.y)) walls++;
          next.set(key(x, y), walls < 5 || (walls === 5 && isOpen(x, y)));
        }
      }
      for (const [k, v] of next) open.set(k, v);
    }
    for (let y = rect.y; y < rect.y + rect.height; y++) {
      for (let x = rect.x; x < rect.x + rect.width; x++) {
        if (isOpen(x, y) && this.interior(x, y)) this.set(x, y, 'floor', made, lit);
      }
    }
  }

  /** Turn rock that touches an open square into wall, so every space has an edge. */
  edgeWithWalls(made?: Made): void {
    const edges: Point[] = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.ground(x, y) !== 'rock') continue;
        if (NEIGHBOURS.some((n) => this.ground(x + n.x, y + n.y) !== 'rock' && this.ground(x + n.x, y + n.y) !== 'wall')) edges.push({ x, y });
      }
    }
    for (const { x, y } of edges) {
      const near = NEIGHBOURS.map((n) => this.at(x + n.x, y + n.y)).find((s) => s.ground !== 'rock' && s.ground !== 'wall');
      this.set(x, y, 'wall', made ?? near?.made ?? 'natural', near?.lit ?? false);
    }
  }

  /** Every walkable square, row by row. */
  walkable(): Point[] {
    const points: Point[] = [];
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) if (isWalkable(this.ground(x, y))) points.push({ x, y });
    return points;
  }

  /** Steps from a point to every walkable square it can reach, by the eight ways a prospector steps. */
  distances(from: Point): Map<number, number> {
    const seen = new Map<number, number>([[from.y * this.width + from.x, 0]]);
    const queue: Point[] = [from];
    for (let i = 0; i < queue.length; i++) {
      const here = queue[i];
      if (!here) break;
      const steps = seen.get(here.y * this.width + here.x) ?? 0;
      for (const n of NEIGHBOURS) {
        const x = here.x + n.x;
        const y = here.y + n.y;
        const k = y * this.width + x;
        if (seen.has(k) || !isWalkable(this.ground(x, y)) || this.#blocked.has(k)) continue;
        seen.set(k, steps + 1);
        queue.push({ x, y });
      }
    }
    return seen;
  }

  /** The separate walkable areas, largest first. */
  regions(): Point[][] {
    const done = new Set<number>();
    const regions: Point[][] = [];
    for (const point of this.walkable()) {
      const k = point.y * this.width + point.x;
      if (done.has(k)) continue;
      const region: Point[] = [];
      for (const key of this.distances(point).keys()) {
        done.add(key);
        region.push({ x: key % this.width, y: Math.floor(key / this.width) });
      }
      regions.push(region);
    }
    return regions.sort((a, b) => b.length - a.length);
  }

  /**
   * Join every walkable area to the largest with dug passages, so nothing is
   * cut off. Small leftovers under `dropBelow` squares are filled back in.
   */
  connect(options: { wander?: number; dropBelow?: number; made?: Made } = {}): void {
    const dropBelow = options.dropBelow ?? 0;
    for (let guard = 0; guard < 200; guard++) {
      const regions = this.regions();
      const main = regions[0];
      const other = regions[1];
      if (!main || !other) return;
      if (other.length < dropBelow) {
        for (const p of other) this.set(p.x, p.y, 'rock', 'natural', false);
        continue;
      }
      const a = this.random.pick(other);
      let best = main[0] ?? a;
      let bestDistance = Infinity;
      for (const p of main) {
        const d = Math.abs(p.x - a.x) + Math.abs(p.y - a.y);
        if (d < bestDistance) {
          bestDistance = d;
          best = p;
        }
      }
      this.tunnel(a, best, options.wander ?? 0.25, options.made ?? 'dug');
    }
  }

  /**
   * A dug passage that finds its own way through the rock from one point to
   * another, going round rooms rather than along their walls, as Hack's
   * corridors do. It prefers to follow passages already dug. `wander` adds
   * a little randomness to the cost of each square, so it bends. Returns
   * false, and digs nothing, when there is no way through the rock.
   */
  dig(from: Point, to: Point, options: { wander?: number; ground?: Ground; made?: Made; through?: readonly Ground[] } = {}): boolean {
    const ground = options.ground ?? 'corridor';
    const through = new Set<Ground>(options.through ?? ['rock', ground]);
    const wander = options.wander ?? 0.3;
    const size = this.width * this.height;
    const cost = new Float64Array(size).fill(Infinity);
    const back = new Int32Array(size).fill(-1);
    const start = from.y * this.width + from.x;
    const goal = to.y * this.width + to.x;
    const noise = new Float64Array(size);
    for (let i = 0; i < size; i++) noise[i] = this.random.next() * wander * 2;
    const heap = new MinHeap();
    cost[start] = 0;
    heap.push(start, 0);
    while (heap.size > 0) {
      const here = heap.pop();
      if (here === goal) break;
      const hx = here % this.width;
      const hy = Math.floor(here / this.width);
      for (const n of SIDES) {
        const x = hx + n.x;
        const y = hy + n.y;
        const k = y * this.width + x;
        if (k !== goal && (!this.interior(x, y) || !through.has(this.ground(x, y)))) continue;
        const step = (this.ground(x, y) === ground ? 0.6 : 1) + (noise[k] ?? 0);
        const next = (cost[here] ?? Infinity) + step;
        if (next < (cost[k] ?? Infinity)) {
          cost[k] = next;
          back[k] = here;
          heap.push(k, next + Math.abs(x - to.x) + Math.abs(y - to.y));
        }
      }
    }
    if (!Number.isFinite(cost[goal] ?? Infinity)) return false;
    for (let k = goal; k !== -1; k = back[k] ?? -1) {
      const x = k % this.width;
      const y = Math.floor(k / this.width);
      if (this.ground(x, y) === 'rock') this.set(x, y, ground, options.made ?? 'dug', false);
    }
    return true;
  }

  /** A passage that cuts through anything solid in its way, for joining areas up. */
  tunnel(from: Point, to: Point, wander: number, made: Made): void {
    let { x, y } = from;
    let guard = 0;
    while ((x !== to.x || y !== to.y) && guard++ < 4000) {
      const dx = Math.sign(to.x - x);
      const dy = Math.sign(to.y - y);
      const alongX = dx !== 0 && (dy === 0 || this.random.next() < 0.5 + (this.random.next() < wander ? 0.4 : 0));
      const nx = x + (alongX ? dx : 0);
      const ny = y + (alongX ? 0 : dy);
      if (!this.interior(nx, ny)) break;
      x = nx;
      y = ny;
      const ground = this.ground(x, y);
      if (ground === 'wall') this.set(x, y, this.at(x, y).made === 'built' ? 'door' : 'corridor');
      else if (!isWalkable(ground)) this.set(x, y, ground === 'deepWater' || ground === 'lava' || ground === 'chasm' ? 'bridge' : 'corridor', made);
    }
  }

  /** A random walkable square that nothing stands on, away from the given points, or null. */
  freeSquare(awayFrom: readonly Point[] = [], minimum = 0, grounds: readonly Ground[] = ['floor']): Point | null {
    const taken = new Set([...this.features, ...this.monsters, ...this.items].map((p) => p.y * this.width + p.x));
    // Only squares the prospector can walk to from the stairs up, so nothing is shut away by accident.
    const reachable = isWalkable(this.ground(this.start.x, this.start.y)) ? this.distances(this.start) : null;
    const choices = this.walkable().filter(
      (p) =>
        (!reachable || reachable.has(p.y * this.width + p.x)) &&
        grounds.includes(this.ground(p.x, p.y)) &&
        !taken.has(p.y * this.width + p.x) &&
        awayFrom.every((a) => Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) >= minimum),
    );
    return choices.length > 0 ? this.random.pick(choices) : null;
  }

  /** Put the stairs up and down far apart on walkable floor. Returns false if there is no room. */
  placeStairs(downToo = true): boolean {
    const floor = this.walkable().filter((p) => this.ground(p.x, p.y) === 'floor' || this.ground(p.x, p.y) === 'corridor');
    const first = floor.length > 0 ? this.random.pick(floor) : null;
    if (!first) return false;
    // The farthest square from a random one, then the farthest from that: the two ends of the level.
    const far = (from: Point): Point => {
      let best = from;
      let most = -1;
      for (const [k, steps] of this.distances(from)) {
        const p = { x: k % this.width, y: Math.floor(k / this.width) };
        const g = this.ground(p.x, p.y);
        if (steps > most && (g === 'floor' || g === 'corridor')) {
          most = steps;
          best = p;
        }
      }
      return best;
    };
    const up = far(first);
    this.start = up;
    this.set(up.x, up.y, 'stairsUp');
    if (downToo) {
      const down = far(up);
      this.exit = down;
      this.set(down.x, down.y, 'stairsDown');
    }
    return true;
  }

  /** Place a scenery piece. A blocking piece is only placed where it leaves the way open. */
  feature(id: string, x: number, y: number, blocks = false, turn = 0): boolean {
    if (blocks && !this.canBlock(x, y)) return false;
    if (blocks) this.#blocked.add(y * this.width + x);
    this.features.push({ id, x, y, blocks, turn });
    return true;
  }

  /** Whether the stairs down can be walked to from the stairs up. True while there are no stairs down. */
  stairsJoined(): boolean {
    return !this.exit || this.distances(this.start).has(this.exit.y * this.width + this.exit.x);
  }

  /**
   * Whether a square can be blocked: not stairs or a doorway, and not where
   * it would cut the stairs off from each other.
   */
  canBlock(x: number, y: number): boolean {
    const ground = this.ground(x, y);
    if (ground === 'stairsUp' || ground === 'stairsDown' || ground === 'door') return false;
    for (const n of SIDES) if (this.ground(x + n.x, y + n.y) === 'door') return false;
    const key = y * this.width + x;
    if (this.#blocked.has(key)) return false;
    this.#blocked.add(key);
    const joined = this.stairsJoined();
    this.#blocked.delete(key);
    return joined;
  }

  /**
   * Change a square's ground only if the stairs stay joined; otherwise leave
   * it. For rubble, chasms, water and anything else that could cut a level in two.
   */
  setIfSafe(x: number, y: number, ground: Ground, made?: Made): boolean {
    const before = this.at(x, y);
    this.set(x, y, ground, made ?? before.made, before.lit);
    if (this.stairsJoined()) return true;
    this.set(x, y, before.ground, before.made, before.lit);
    return false;
  }

  /** Every square, for the finished level. */
  squares(): Square[] {
    return [...this.#squares];
  }
}

/**
 * A tuning value for a level inside its biome: a plain number stays as it
 * is, and a pair grows from its first value on the biome's first level to
 * its second on the last.
 */
export function along(value: number | readonly number[], level: number, levels: readonly [number, number]): number {
  if (typeof value === 'number') return value;
  const [from = 0, to = from] = value;
  const [first, last] = levels;
  const share = last === first ? 0 : (level - first) / (last - first);
  return from + (to - from) * Math.min(1, Math.max(0, share));
}

/** A whole number between a pair's two values, chosen at random. */
export function between(random: SeededRandom, pair: readonly number[]): number {
  const [low = 0, high = low] = pair;
  return random.int(Math.round(low), Math.round(high));
}

/** The centre square of a rectangle. */
export function centreOf(rect: Rect): Point {
  return { x: rect.x + Math.floor(rect.width / 2), y: rect.y + Math.floor(rect.height / 2) };
}

/** A small priority queue of square numbers, cheapest first, for finding routes. */
class MinHeap {
  readonly #keys: number[] = [];
  readonly #costs: number[] = [];

  get size(): number {
    return this.#keys.length;
  }

  push(key: number, cost: number): void {
    const keys = this.#keys;
    const costs = this.#costs;
    let i = keys.length;
    keys.push(key);
    costs.push(cost);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if ((costs[parent] ?? 0) <= cost) break;
      keys[i] = keys[parent] ?? 0;
      costs[i] = costs[parent] ?? 0;
      i = parent;
    }
    keys[i] = key;
    costs[i] = cost;
  }

  pop(): number {
    const keys = this.#keys;
    const costs = this.#costs;
    const top = keys[0] ?? -1;
    const lastKey = keys.pop() ?? 0;
    const lastCost = costs.pop() ?? 0;
    if (keys.length === 0) return top;
    let i = 0;
    for (;;) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      let smallestCost = lastCost;
      if (left < keys.length && (costs[left] ?? 0) < smallestCost) {
        smallest = left;
        smallestCost = costs[left] ?? 0;
      }
      if (right < keys.length && (costs[right] ?? 0) < smallestCost) smallest = right;
      if (smallest === i) break;
      keys[i] = keys[smallest] ?? 0;
      costs[i] = costs[smallest] ?? 0;
      i = smallest;
    }
    keys[i] = lastKey;
    costs[i] = lastCost;
    return top;
  }
}
