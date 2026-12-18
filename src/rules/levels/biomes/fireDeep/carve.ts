import type { Point } from '../../../grid';
import type { LevelBuilder, Made, Rect } from '../../level';

/**
 * Carving tools for the Fire Deep: small chambers that know their own
 * squares, and passages that find their way through the rock without ever
 * running along another chamber, so every passage has rock on both sides.
 */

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
export const SIDES: readonly Point[] = NEIGHBOURS.slice(0, 4);

/** What sort of space a chamber is, which sets how passages to it are cut. */
export type SpaceKind = 'natural' | 'dug' | 'built' | 'set-piece' | 'shop' | 'landing';

export interface Space {
  readonly id: number;
  readonly kind: SpaceKind;
  /** The rectangle it was carved in. For built rooms, the floor inside the walls. */
  readonly rect: Rect;
  /** Doors on built rooms, so a second passage can share one. */
  readonly doors: Point[];
}

/** The chambers of a level and which squares each one owns. */
export class Spaces {
  readonly list: Space[] = [];
  readonly #owner: Int16Array;
  readonly #b: LevelBuilder;

  constructor(b: LevelBuilder) {
    this.#b = b;
    this.#owner = new Int16Array(b.width * b.height).fill(-1);
  }

  /** Which chamber owns a square, or -1. */
  owner(x: number, y: number): number {
    if (!this.#b.inside(x, y)) return -1;
    return this.#owner[y * this.#b.width + x] ?? -1;
  }

  add(kind: SpaceKind, rect: Rect): Space {
    const space: Space = { id: this.list.length, kind, rect, doors: [] };
    this.list.push(space);
    // Built rooms own their wall ring too.
    const ring = kind === 'built' || kind === 'shop' ? 1 : 0;
    for (let y = rect.y - ring; y < rect.y + rect.height + ring; y++) {
      for (let x = rect.x - ring; x < rect.x + rect.width + ring; x++) {
        if (ring > 0 || this.#b.ground(x, y) !== 'rock') this.#owner[y * this.#b.width + x] = space.id;
      }
    }
    return space;
  }

  /** The open squares of a chamber. */
  squares(space: Space): Point[] {
    const points: Point[] = [];
    const r = space.rect;
    for (let y = r.y - 1; y <= r.y + r.height; y++) {
      for (let x = r.x - 1; x <= r.x + r.width; x++) {
        if (this.owner(x, y) === space.id && this.#b.ground(x, y) !== 'rock' && this.#b.ground(x, y) !== 'wall') points.push({ x, y });
      }
    }
    return points;
  }

  /** Whether a rectangle and a margin of rock round it are clear of every chamber and passage. */
  clear(rect: Rect, margin: number): boolean {
    return this.#b.isClear(rect, margin);
  }
}

/**
 * A rough blob of floor in a rectangle: an ellipse with a ragged edge,
 * keeping only its largest joined part. Returns the number of squares.
 */
export function blob(b: LevelBuilder, rect: Rect, roughness: number, made: Made, lit = false): number {
  const cx = rect.x + (rect.width - 1) / 2;
  const cy = rect.y + (rect.height - 1) / 2;
  const rx = rect.width / 2;
  const ry = rect.height / 2;
  const open = new Set<number>();
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d <= 1 - roughness * b.random.next()) open.add(y * b.width + x);
    }
  }
  // Keep the largest joined part, so the chamber is one space.
  let best: number[] = [];
  const seen = new Set<number>();
  for (const k of open) {
    if (seen.has(k)) continue;
    const part = [k];
    seen.add(k);
    for (let i = 0; i < part.length; i++) {
      const here = part[i] ?? 0;
      for (const s of SIDES) {
        const n = here + s.y * b.width + s.x;
        if (open.has(n) && !seen.has(n)) {
          seen.add(n);
          part.push(n);
        }
      }
    }
    if (part.length > best.length) best = part;
  }
  for (const k of best) b.set(k % b.width, Math.floor(k / b.width), 'floor', made, lit);
  return best.length;
}

export interface BurrowOptions {
  /** Random cost added to each square, so the way bends. */
  readonly wander: number;
  /** Extra cost for each turn, so dug galleries run straight. */
  readonly turnCost: number;
  readonly made: Made;
}

/**
 * Cut a one-wide passage from one square to another through the rock.
 * It never runs beside a chamber other than the two it joins, and it does
 * not like running beside other passages, so each passage keeps rock on
 * both sides. It may join an existing passage, and it never crosses lava.
 * Returns the squares it cut, in order, or null, cutting nothing, when
 * there is no such way.
 */
export function burrow(b: LevelBuilder, spaces: Spaces, from: Point, to: Point, ends: readonly number[], options: BurrowOptions): Point[] | null {
  const w = b.width;
  const size = w * b.height;
  const goal = to.y * w + to.x;
  const start = from.y * w + from.x;
  // The cost of stepping onto a square, or Infinity where the passage may not go.
  const price = new Float64Array(size).fill(Infinity);
  for (let y = 1; y < b.height - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const k = y * w + x;
      const g = b.ground(x, y);
      if (g === 'corridor') {
        price[k] = 0.5;
        continue;
      }
      if (g !== 'rock') continue;
      let cost = 1 + b.random.next() * options.wander * 2;
      let ok = true;
      for (const n of NEIGHBOURS) {
        const nx = x + n.x;
        const ny = y + n.y;
        const ng = b.ground(nx, ny);
        if (ng === 'rock') continue;
        const owner = spaces.owner(nx, ny);
        if (owner >= 0) {
          if (!ends.includes(owner)) {
            ok = false;
            break;
          }
          // Hugging the chamber it joins: allowed only at the mouth.
          cost += 3;
        } else if (ng === 'corridor') cost += 1.2;
        else if (ng === 'lava' || ng === 'bridge') cost += 1.5;
      }
      if (ok) price[k] = cost;
    }
  }
  // The mouth squares beside each end are cheap, so the passage meets the chamber head on.
  for (const end of [from, to]) {
    for (const s of SIDES) {
      const k = (end.y + s.y) * w + end.x + s.x;
      const p = price[k] ?? Infinity;
      if (Number.isFinite(p)) price[k] = Math.max(1, p - 3);
    }
  }
  price[goal] = 1;
  // A* over square and heading, so turns can cost extra.
  const states = size * 5;
  const cost = new Float64Array(states).fill(Infinity);
  const back = new Int32Array(states).fill(-1);
  const heap = new Heap();
  cost[start * 5 + 4] = 0;
  heap.push(start * 5 + 4, 0);
  let reached = -1;
  while (heap.size > 0) {
    const state = heap.pop();
    const k = Math.floor(state / 5);
    const heading = state % 5;
    if (k === goal) {
      reached = state;
      break;
    }
    const x = k % w;
    const y = Math.floor(k / w);
    for (let d = 0; d < 4; d++) {
      const s = SIDES[d] ?? { x: 0, y: 0 };
      const n = (y + s.y) * w + x + s.x;
      const p = price[n] ?? Infinity;
      if (!Number.isFinite(p)) continue;
      const next = (cost[state] ?? Infinity) + p + (heading !== 4 && heading !== d ? options.turnCost : 0);
      const ns = n * 5 + d;
      if (next < (cost[ns] ?? Infinity)) {
        cost[ns] = next;
        back[ns] = state;
        heap.push(ns, next + 0.5 * (Math.abs(x + s.x - to.x) + Math.abs(y + s.y - to.y)));
      }
    }
  }
  if (reached < 0) return null;
  const route: Point[] = [];
  for (let s = reached; s !== -1; s = back[s] ?? -1) {
    const k = Math.floor(s / 5);
    route.push({ x: k % w, y: Math.floor(k / w) });
  }
  route.reverse();
  const cut: Point[] = [];
  for (const p of route) {
    if (b.ground(p.x, p.y) !== 'rock') continue;
    b.set(p.x, p.y, 'corridor', options.made, false);
    cut.push(p);
  }
  return cut;
}

/**
 * Widen a passage just cut: `widthAt` gives the width wanted at each square
 * of the run, 1 to 3. A second square goes on one side, a third on the
 * other. It only cuts rock, and never beside a chamber other than the ends.
 */
export function widen(b: LevelBuilder, spaces: Spaces, run: readonly Point[], ends: readonly number[], widthAt: (i: number) => number, made: Made): void {
  const side = b.random.chance(0.5) ? 1 : -1;
  const cuts: Point[] = [];
  for (let i = 0; i < run.length; i++) {
    const p = run[i] as Point;
    const q = run[i + 1] ?? p;
    const o = run[i - 1] ?? p;
    let dx = q.x - o.x;
    let dy = q.y - o.y;
    if (Math.abs(dx) + Math.abs(dy) === 0) continue;
    // Along a bend the heading is diagonal; widen along the main axis.
    if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
    else dx = 0;
    const px = -Math.sign(dy) * side;
    const py = Math.sign(dx) * side;
    const width = widthAt(i);
    if (width >= 2) cuts.push({ x: p.x + px, y: p.y + py });
    if (width >= 3) cuts.push({ x: p.x - px, y: p.y - py });
  }
  for (const c of cuts) {
    if (c.x < 2 || c.y < 2 || c.x > b.width - 3 || c.y > b.height - 3) continue;
    if (b.ground(c.x, c.y) !== 'rock' || spaces.owner(c.x, c.y) >= 0) continue;
    const ok = NEIGHBOURS.every((n) => {
      const owner = spaces.owner(c.x + n.x, c.y + n.y);
      if (owner >= 0 && !ends.includes(owner)) return false;
      const g = b.ground(c.x + n.x, c.y + n.y);
      return g !== 'door' && g !== 'wall';
    });
    if (ok) b.set(c.x, c.y, 'corridor', made, false);
  }
}

/**
 * A dead-end side passage off an existing passage: a few squares into the
 * rock, straight for dug ones, bending for natural ones. Returns its far
 * end, or null if there was no room.
 */
export function spur(b: LevelBuilder, spaces: Spaces, from: Point, length: number, made: Made, bendChance: number): Point | null {
  const dirs = b.random.shuffle([...SIDES]);
  for (const first of dirs) {
    const path: Point[] = [];
    let heading = first;
    let here = from;
    for (let i = 0; i < length; i++) {
      if (i > 1 && b.random.chance(bendChance)) {
        const turns = SIDES.filter((s) => s.x !== -heading.x || s.y !== -heading.y);
        heading = b.random.pick(turns);
      }
      const next = { x: here.x + heading.x, y: here.y + heading.y };
      // The first step may sit beside the passage it leaves.
      const beside = i === 0 ? NEIGHBOURS.map((n) => ({ x: from.x + n.x, y: from.y + n.y })).filter((q) => b.ground(q.x, q.y) === 'corridor') : [];
      if (!solidAround(b, spaces, next, [here, from, ...path, ...beside])) break;
      path.push(next);
      here = next;
    }
    if (path.length < Math.min(3, length)) continue;
    for (const p of path) b.set(p.x, p.y, 'corridor', made, false);
    return path[path.length - 1] ?? null;
  }
  return null;
}

/** Whether a rock square has only rock round it, apart from the given squares. */
function solidAround(b: LevelBuilder, spaces: Spaces, p: Point, allowed: readonly Point[]): boolean {
  if (!b.interior(p.x, p.y) || p.x < 2 || p.y < 2 || p.x > b.width - 3 || p.y > b.height - 3) return false;
  if (b.ground(p.x, p.y) !== 'rock' || spaces.owner(p.x, p.y) >= 0) return false;
  for (const n of NEIGHBOURS) {
    const x = p.x + n.x;
    const y = p.y + n.y;
    if (b.ground(x, y) === 'rock') continue;
    if (allowed.some((a) => a.x === x && a.y === y)) continue;
    return false;
  }
  return true;
}

/** The open square of a chamber nearest a point: where a passage toward that point leaves it. */
export function portToward(b: LevelBuilder, spaces: Spaces, space: Space, toward: Point): Point | null {
  if (space.kind === 'built' || space.kind === 'shop') return doorToward(b, space, toward);
  let best: Point | null = null;
  let bestDistance = Infinity;
  for (const p of spaces.squares(space)) {
    if (b.ground(p.x, p.y) !== 'floor') continue;
    // Only edge squares, with rock beside them to leave through.
    if (!SIDES.some((s) => b.ground(p.x + s.x, p.y + s.y) === 'rock')) continue;
    const d = Math.hypot(p.x - toward.x, p.y - toward.y) + b.random.next() * 0.5;
    if (d < bestDistance) {
      bestDistance = d;
      best = p;
    }
  }
  return best;
}

/**
 * A door in a built room's wall on the side facing a point: a wall square,
 * not a corner, with floor inside it. The square outside becomes the
 * passage's first square. Returns the square outside.
 */
function doorToward(b: LevelBuilder, space: Space, toward: Point): Point | null {
  const r = space.rect;
  const candidates: { door: Point; out: Point }[] = [];
  for (let x = r.x; x < r.x + r.width; x++) {
    candidates.push({ door: { x, y: r.y - 1 }, out: { x, y: r.y - 2 } });
    candidates.push({ door: { x, y: r.y + r.height }, out: { x, y: r.y + r.height + 1 } });
  }
  if (space.kind !== 'shop') {
    for (let y = r.y; y < r.y + r.height; y++) {
      candidates.push({ door: { x: r.x - 1, y }, out: { x: r.x - 2, y } });
      candidates.push({ door: { x: r.x + r.width, y }, out: { x: r.x + r.width + 1, y } });
    }
  }
  const inside = (c: { door: Point; out: Point }): Point => ({ x: 2 * c.door.x - c.out.x, y: 2 * c.door.y - c.out.y });
  const usable = candidates.filter((c) => {
    const i = inside(c);
    return b.ground(i.x, i.y) === 'floor' && (b.ground(c.out.x, c.out.y) === 'rock' || b.ground(c.out.x, c.out.y) === 'corridor') && b.interior(c.out.x, c.out.y);
  });
  // Reuse a door already on the right side if there is one.
  const score = (c: { door: Point; out: Point }): number => Math.hypot(c.out.x - toward.x, c.out.y - toward.y);
  usable.sort((p, q) => score(p) - score(q));
  const chosen = usable[0];
  if (!chosen) return null;
  const existing = space.doors.find((d) => Math.abs(d.x - chosen.door.x) + Math.abs(d.y - chosen.door.y) <= 2 && (d.x === chosen.door.x || d.y === chosen.door.y));
  const door = existing ?? chosen.door;
  const out = existing ? (usable.find((c) => c.door.x === existing.x && c.door.y === existing.y)?.out ?? chosen.out) : chosen.out;
  if (!existing) {
    b.set(door.x, door.y, 'door', 'built', b.at(door.x, door.y).lit);
    space.doors.push(door);
  }
  if (b.ground(out.x, out.y) === 'rock') b.set(out.x, out.y, 'corridor', 'dug', false);
  return out;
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
