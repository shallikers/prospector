import type { Point } from '../../../grid';
import { isWalkable, type Ground, type LevelBuilder, type Made, type Rect } from '../../level';

/**
 * Digging tools for the Old Mine and the Mine Town. Miners cut straight
 * runs with few bends, and keep solid rock on both sides of a passage: a
 * new passage pays extra to run beside open ground, so it never opens up
 * against a room or another passage along its length.
 */

const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
];

const DIAGONALS: readonly Point[] = [
  { x: 1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: -1, y: -1 },
];

export interface CutOptions {
  /** What the new passage is: corridor, or built floor for a paved lane. */
  readonly ground?: Ground;
  readonly made?: Made;
  readonly lit?: boolean;
  /** The extra cost of each bend. High values give straight runs. */
  readonly bend: number;
  /** The extra cost of each open square beside a new square, so passages keep rock on both sides. */
  readonly beside: number;
  /** The extra cost of open ground two squares to the side, so passages keep a thick band of rock between them. */
  readonly near?: number;
  /** Random cost added to each square, so the way is not always the same. */
  readonly wander: number;
  /** Wall squares the passage may break through, as doors. */
  readonly doorways?: ReadonlySet<number>;
  /** The cost of crossing an existing passage; Infinity forbids it. */
  readonly cross?: number;
  /** Ground the passage may cross, at the `cross` cost. */
  readonly crossable?: ReadonlySet<Ground>;
  /** The longest passage worth cutting; a longer way is left uncut. */
  readonly longest?: number;
  /** How many squares from the map's edge the passage keeps; 1, the default, lets it run beside the outer rock. */
  readonly margin?: number;
  /** Only search inside this rectangle: quick for short passages on a big map. */
  readonly within?: Rect;
}

const OPEN_FOR_SIDE = (g: Ground): boolean => g !== 'rock' && g !== 'wall';

/**
 * Cut a passage from any of the `from` squares to any of the `to` squares,
 * through rock. Returns the squares it cut, or null if there is no way.
 */
export function cut(b: LevelBuilder, from: readonly Point[], to: readonly Point[], options: CutOptions): Point[] | null {
  const w = b.width;
  const size = w * b.height;
  const goals = new Set(to.map((p) => p.y * w + p.x));
  const starts = new Set(from.map((p) => p.y * w + p.x));
  const doorways = options.doorways ?? new Set<number>();
  const crossable = options.crossable ?? new Set<Ground>();
  const cross = options.cross ?? Infinity;
  const margin = options.margin ?? 1;
  const within = options.within;
  // Each square's random cost is drawn the first time the search reaches it.
  const noise = new Float64Array(size).fill(-1);
  const noiseAt = (k: number): number => {
    let n = noise[k] ?? 0;
    if (n < 0) {
      n = b.random.next() * options.wander;
      noise[k] = n;
    }
    return n;
  };
  // States are a square and the way the passage was heading into it.
  const cost = new Float64Array(size * 4).fill(Infinity);
  const back = new Int32Array(size * 4).fill(-1);
  const heap = new Heap();
  let goalX = 0;
  let goalY = 0;
  if (to.length > 0) {
    goalX = to.reduce((s, p) => s + p.x, 0) / to.length;
    goalY = to.reduce((s, p) => s + p.y, 0) / to.length;
  }
  for (const k of starts) {
    for (let d = 0; d < 4; d++) {
      cost[k * 4 + d] = 0;
      heap.push(k * 4 + d, 0);
    }
  }
  let found = -1;
  while (heap.size > 0) {
    const state = heap.pop();
    const k = state >> 2;
    const dir = state & 3;
    const here = cost[state] ?? Infinity;
    if (goals.has(k) && !starts.has(k)) {
      found = state;
      break;
    }
    const hx = k % w;
    const hy = Math.floor(k / w);
    for (let d = 0; d < 4; d++) {
      const s = SIDES[d]!;
      const x = hx + s.x;
      const y = hy + s.y;
      if (!b.interior(x, y)) continue;
      if (within && (x < within.x || y < within.y || x >= within.x + within.width || y >= within.y + within.height)) continue;
      const nk = y * w + x;
      if (starts.has(nk)) continue;
      if ((x < margin || y < margin || x >= w - margin || y >= b.height - margin) && !goals.has(nk)) continue;
      const g = b.ground(x, y);
      let step: number;
      if (goals.has(nk)) step = 1;
      else if (g === 'rock') step = 1 + noiseAt(nk) + besideCost(b, x, y, hx, hy, goals, options.beside, options.near ?? 0);
      else if (g === 'wall' && doorways.has(nk)) step = 3;
      else if (crossable.has(g) && Number.isFinite(cross)) step = cross;
      else continue;
      // Leaving a start square counts as no bend: any way out is fine.
      const bend = starts.has(k) || d === dir ? 0 : options.bend;
      const next = here + step + bend;
      const ns = nk * 4 + d;
      if (next < (cost[ns] ?? Infinity)) {
        cost[ns] = next;
        back[ns] = state;
        heap.push(ns, next + Math.abs(x - goalX) + Math.abs(y - goalY));
      }
    }
  }
  if (found < 0) return null;
  const path: Point[] = [];
  for (let s = back[found] ?? -1; s !== -1; s = back[s] ?? -1) {
    const k = s >> 2;
    if (starts.has(k)) break;
    path.push({ x: k % w, y: Math.floor(k / w) });
  }
  if (options.longest !== undefined && path.length > options.longest) return null;
  for (const p of path) {
    const g = b.ground(p.x, p.y);
    if (g === 'rock') b.set(p.x, p.y, options.ground ?? 'corridor', options.made ?? 'dug', options.lit ?? false);
    else if (g === 'wall') b.set(p.x, p.y, 'door');
  }
  // A doorway into the goal, where the goal is a room's wall.
  const end = found >> 2;
  const ex = end % w;
  const ey = Math.floor(end / w);
  if (b.ground(ex, ey) === 'wall') b.set(ex, ey, 'door');
  return path;
}

/** The cost of open squares beside a rock square, other than the one the passage came from. */
function besideCost(b: LevelBuilder, x: number, y: number, fromX: number, fromY: number, goals: ReadonlySet<number>, beside: number, near: number): number {
  let n = 0;
  let far = 0;
  // Two squares out on either side of the way the passage is heading.
  const across = { x: y - fromY, y: x - fromX };
  for (const sign of [1, -1]) {
    const nx = x + across.x * 2 * sign;
    const ny = y + across.y * 2 * sign;
    if (!goals.has(ny * b.width + nx) && OPEN_FOR_SIDE(b.ground(nx, ny))) far += 1;
  }
  for (const s of SIDES) {
    const nx = x + s.x;
    const ny = y + s.y;
    if (nx === fromX && ny === fromY) continue;
    if (goals.has(ny * b.width + nx)) continue;
    if (OPEN_FOR_SIDE(b.ground(nx, ny))) n += 1;
  }
  for (const s of DIAGONALS) {
    const nx = x + s.x;
    const ny = y + s.y;
    // A diagonal that touches where the passage came from is part of the way in.
    if (Math.abs(nx - fromX) + Math.abs(ny - fromY) === 1) continue;
    if (goals.has(ny * b.width + nx)) continue;
    if (OPEN_FOR_SIDE(b.ground(nx, ny))) n += 0.5;
  }
  return n * beside + far * near;
}

/** The squares of a rectangle. */
export function squaresOf(rect: Rect): Point[] {
  const out: Point[] = [];
  for (let y = rect.y; y < rect.y + rect.height; y++) for (let x = rect.x; x < rect.x + rect.width; x++) out.push({ x, y });
  return out;
}

/** The wall squares of a built room that may take a door: its sides, not its corners. */
export function doorwaysOf(b: LevelBuilder, rect: Rect): Set<number> {
  const out = new Set<number>();
  for (let x = rect.x; x < rect.x + rect.width; x++) {
    out.add((rect.y - 1) * b.width + x);
    out.add((rect.y + rect.height) * b.width + x);
  }
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    out.add(y * b.width + rect.x - 1);
    out.add(y * b.width + rect.x + rect.width);
  }
  return out;
}

/**
 * A dead-end drift: a straight run from an open square into solid rock,
 * perhaps with one bend, stopping before it would open onto anything.
 * Returns its last square, or null when it could not go at least `least` squares.
 */
export function drift(b: LevelBuilder, start: Point, heading: Point, length: number, least: number, made: Made = 'dug', bendChance = 0.4): Point | null {
  const carved: Point[] = [];
  let dir = heading;
  let { x, y } = start;
  const bendAt = b.random.chance(bendChance) ? b.random.int(2, Math.max(2, length - 2)) : -1;
  for (let i = 0; i < length; i++) {
    if (i === bendAt) {
      const turned = b.random.chance(0.5) ? { x: dir.y, y: dir.x } : { x: -dir.y, y: -dir.x };
      if (solidAhead(b, x, y, turned)) dir = turned;
    }
    if (!solidAhead(b, x, y, dir)) break;
    x += dir.x;
    y += dir.y;
    carved.push({ x, y });
    b.set(x, y, 'corridor', made, false);
  }
  if (carved.length < least) {
    for (const p of carved) b.set(p.x, p.y, 'rock', 'natural', false);
    return null;
  }
  return carved[carved.length - 1] ?? null;
}

/** Whether a step that way leads into rock with rock on both sides and ahead. */
function solidAhead(b: LevelBuilder, x: number, y: number, dir: Point): boolean {
  const nx = x + dir.x;
  const ny = y + dir.y;
  const side = { x: dir.y, y: dir.x };
  const checks = [
    { x: nx, y: ny },
    { x: nx + dir.x, y: ny + dir.y },
    { x: nx + side.x, y: ny + side.y },
    { x: nx - side.x, y: ny - side.y },
    { x: nx + dir.x + side.x, y: ny + dir.y + side.y },
    { x: nx + dir.x - side.x, y: ny + dir.y - side.y },
  ];
  return checks.every((p) => b.interior(p.x, p.y) && b.ground(p.x, p.y) === 'rock');
}

/** Steps along walkable ground between two squares, or Infinity; the search gives up past `most` steps. */
export function walkDistance(b: LevelBuilder, from: Point, to: Point, most = Infinity): number {
  const w = b.width;
  const goal = to.y * w + to.x;
  const seen = new Map<number, number>([[from.y * w + from.x, 0]]);
  const queue = [from.y * w + from.x];
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i]!;
    const d = seen.get(here) ?? 0;
    if (here === goal) return d;
    if (d >= most) continue;
    const x = here % w;
    const y = Math.floor(here / w);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const k = (y + dy) * w + x + dx;
        if (seen.has(k) || !b.inside(x + dx, y + dy) || !isWalkable(b.ground(x + dx, y + dy))) continue;
        seen.set(k, d + 1);
        queue.push(k);
      }
    }
  }
  return Infinity;
}

/** A small priority queue, cheapest first. */
class Heap {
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
