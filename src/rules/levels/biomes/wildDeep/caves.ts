import type { Point } from '../../../grid';
import type { Ground, LevelBuilder, Made, Rect, Square } from '../../level';

/**
 * Cave tools for the Wild Deep, the River Argand and the Mushroom Forest:
 * small blob-shaped chambers, and winding one-wide tunnels between them
 * that keep solid rock on both sides along their whole length.
 *
 * This file lives in a folder of its own so the generator list, which reads
 * every file directly in ./biomes, does not take it for a biome.
 */

export const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
];
export const AROUND: readonly Point[] = [...SIDES, { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 }];

/** Ground that counts as open space: anything but rock, walls and the things nobody walks on. */
const SHUT: ReadonlySet<Ground> = new Set<Ground>(['rock', 'wall', 'chasm', 'deepWater', 'lava']);
export function isOpen(ground: Ground): boolean {
  return !SHUT.has(ground);
}

/** A chamber: the rectangle it was grown in, its middle, and its floor squares. */
export interface Chamber {
  readonly rect: Rect;
  readonly centre: Point;
  squares: Point[];
  /** What the generator uses it for: plain, or a set piece. */
  kind: string;
}

/**
 * A small blob-shaped chamber grown inside a rectangle: an oval whose edge
 * waves in and out by `rough`, so its corners are round and no two are
 * alike. Only rock is carved. Returns null if nothing was opened.
 */
export function blob(b: LevelBuilder, rect: Rect, options: { made?: Made; ground?: Ground; rough?: number; kind?: string; lit?: boolean } = {}): Chamber | null {
  const made = options.made ?? 'natural';
  const ground = options.ground ?? 'floor';
  const rough = options.rough ?? 0.2;
  const cx = rect.x + (rect.width - 1) / 2;
  const cy = rect.y + (rect.height - 1) / 2;
  const rx = rect.width / 2;
  const ry = rect.height / 2;
  const waves = [2, 3, 5].map((k) => ({ k, size: b.random.range(-1, 1) * rough * (2 / k), phase: b.random.range(0, Math.PI * 2) }));
  const open = new Set<number>();
  const key = (x: number, y: number): number => y * b.width + x;
  for (let y = rect.y - 1; y <= rect.y + rect.height; y++) {
    for (let x = rect.x - 1; x <= rect.x + rect.width; x++) {
      if (!b.interior(x, y) || b.ground(x, y) !== 'rock') continue;
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const angle = Math.atan2(dy, dx);
      const reach = 1 + waves.reduce((sum, w) => sum + w.size * Math.sin(w.k * angle + w.phase), 0) + b.random.range(-rough, rough) * 0.5;
      if (dx * dx + dy * dy <= reach * reach) open.add(key(x, y));
    }
  }
  // Keep only the part joined to the middle, so the chamber is one piece.
  const middle = { x: Math.round(cx), y: Math.round(cy) };
  if (b.ground(middle.x, middle.y) === 'rock' && b.interior(middle.x, middle.y)) open.add(key(middle.x, middle.y));
  const squares: Point[] = [];
  const queue = [key(middle.x, middle.y)];
  const seen = new Set(queue);
  for (let i = 0; i < queue.length; i++) {
    const k = queue[i] ?? 0;
    if (!open.has(k)) continue;
    const p = { x: k % b.width, y: Math.floor(k / b.width) };
    squares.push(p);
    for (const s of SIDES) {
      const n = key(p.x + s.x, p.y + s.y);
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  if (squares.length === 0) return null;
  for (const p of squares) b.set(p.x, p.y, ground, made, options.lit ?? false);
  return { rect, centre: middle, squares, kind: options.kind ?? 'plain' };
}

/**
 * Lay out small chambers at random where they fit, each with at least
 * `gap` squares of rock round it, or one less if they will not all fit. Sizes are drawn from the width and height
 * pairs. Returns those made.
 */
export function layChambers(
  b: LevelBuilder,
  count: number,
  sizes: { width: readonly number[]; height: readonly number[]; gap: number; rough: number; made?: Made; area?: Rect; kind?: string },
): Chamber[] {
  const chambers: Chamber[] = [];
  const area = sizes.area ?? { x: 1, y: 1, width: b.width - 2, height: b.height - 2 };
  for (let tries = 0; tries < 600 && chambers.length < count; tries++) {
    const width = b.random.int(sizes.width[0] ?? 3, sizes.width[1] ?? 7);
    const height = b.random.int(sizes.height[0] ?? 3, sizes.height[1] ?? 5);
    const x = b.random.int(area.x + 1, area.x + area.width - width - 1);
    const y = b.random.int(area.y + 1, area.y + area.height - height - 1);
    const rect = { x, y, width, height };
    if (x < 2 || y < 2 || x + width > b.width - 2 || y + height > b.height - 2) continue;
    // Late on, if the level is still short of chambers, a square less rock will do.
    if (!clearOf(b, rect, tries < 400 ? sizes.gap : sizes.gap - 1)) continue;
    const chamber = blob(b, rect, { made: sizes.made ?? 'natural', rough: sizes.rough, ...(sizes.kind ? { kind: sizes.kind } : {}) });
    if (chamber) chambers.push(chamber);
  }
  return chambers;
}

/** Whether a rectangle and the margin round it are all rock. The level's own edge counts as rock. */
export function clearOf(b: LevelBuilder, rect: Rect, margin: number): boolean {
  for (let y = rect.y - margin; y < rect.y + rect.height + margin; y++) {
    for (let x = rect.x - margin; x < rect.x + rect.width + margin; x++) {
      if (b.interior(x, y) && b.ground(x, y) !== 'rock') return false;
    }
  }
  return true;
}

/** How a tunnel finds its way. Every number is a cost added to a step. */
export interface RouteOptions {
  readonly made: Made;
  readonly ground?: Ground;
  /** How strongly a smooth random field bends the way: higher winds more. */
  readonly bend?: number;
  /** The size, in squares, of that field's hills and hollows. */
  readonly scale?: number;
  /** A fresh scatter of small costs, so the way jinks as well as bending. */
  readonly jitter?: number;
  /** The cost of turning a corner: high for straight dug galleries. */
  readonly turn?: number;
  /** The cost of a square beside either end's own open ground, so tunnels leave and arrive head on. */
  readonly hug?: number;
  /** Squares that may be crossed though they are not rock, and what each becomes: a ford or a bridge. */
  readonly cross?: (x: number, y: number) => Ground | null;
  readonly crossCost?: number;
  /** Any extra cost for a square, such as keeping a bank passage near its river. */
  readonly extra?: (x: number, y: number) => number;
  /** The cost of a square with only one square of rock between it and other open ground. */
  readonly apart?: number;
  /** Let the way run beside other open ground. Only for joining up what is left over. */
  readonly loose?: boolean;
  /** Squares the way must not use. */
  readonly avoid?: ReadonlySet<number>;
  /** The cost of a square within two of the level's edge, and half that one further in, so tunnels do not run round the rim. */
  readonly rim?: number;
  /**
   * Make the way wider than one square in places. A smooth random field
   * sets the width along it: `one` is the share that stays one wide,
   * `three` the share that opens to three, and the rest is two wide.
   * `scale` is how many squares a stretch of one width runs. Without it the
   * way is one wide all along.
   */
  readonly widen?: { readonly one: number; readonly three: number; readonly scale: number };
}

/**
 * A tunnel from any of the `from` squares to any of the `to` squares, cut
 * only through rock. It never runs beside other open ground, so it has rock
 * on both sides along its whole length. Returns the squares it cut, or null,
 * cutting nothing, when there is no such way.
 */
export function route(b: LevelBuilder, from: readonly Point[], to: readonly Point[], o: RouteOptions, limit = Infinity, log?: { p: Point; was: Square }[]): Point[] | null {
  const w = b.width;
  const size = w * b.height;
  const key = (p: Point): number => p.y * w + p.x;
  const fromSet = new Set(from.map(key));
  const toSet = new Set(to.map(key));
  if (fromSet.size === 0 || toSet.size === 0) return null;
  const h = b.height;
  // Everything about a square is worked out only when the search first reaches it, so a short tunnel looks at only a little of the level.
  // Nothing changes the level until the search is done, so the answers hold.
  const grounds: (Ground | undefined)[] = new Array<Ground | undefined>(size);
  const groundAt = (k: number): Ground => {
    let g = grounds[k];
    if (g === undefined) {
      g = b.ground(k % w, Math.floor(k / w));
      grounds[k] = g;
    }
    return g;
  };
  const mark = new Uint8Array(size);
  for (const k of fromSet) mark[k] = 1;
  for (const k of toSet) if (!fromSet.has(k)) mark[k] = 2;
  const avoid = o.avoid;
  // Squares beside open ground that belongs to neither end are out of bounds; squares beside either end are where hug costs.
  // 0 not yet known, 1 beside other open ground, 2 beside an end only, 3 neither, 4 beside both.
  const besideMemo = new Uint8Array(size);
  const beside = (k: number): number => {
    let v = besideMemo[k] ?? 0;
    if (v) return v;
    const x = k % w;
    const y = Math.floor(k / w);
    let near = false;
    let end = false;
    for (let dy = -1; dy <= 1; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= h) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        if ((dx === 0 && dy === 0) || nx < 0 || nx >= w) continue;
        const nk = ny * w + nx;
        if (mark[nk]) end = true;
        else if (isOpen(groundAt(nk))) near = true;
      }
    }
    v = near ? (end ? 4 : 1) : end ? 2 : 3;
    besideMemo[k] = v;
    return v;
  };
  const isNear = (k: number): boolean => {
    const v = beside(k);
    return v === 1 || v === 4;
  };
  // Squares two away from other open ground cost more, so passages keep a thick wall of rock between them.
  const secondMemo = new Uint8Array(size);
  const isSecond = (k: number): boolean => {
    const known = secondMemo[k] ?? 0;
    if (known) return known === 1;
    const yes = workOutSecond(k);
    secondMemo[k] = yes ? 1 : 2;
    return yes;
  };
  const workOutSecond = (k: number): boolean => {
    const x = k % w;
    const y = Math.floor(k / w);
    for (let dy = -1; dy <= 1; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= h) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        if (nx >= 0 && nx < w && isNear(ny * w + nx)) return true;
      }
    }
    return false;
  };
  const field = lazyField(b, o.scale ?? 4);
  const bend = o.bend ?? 0;
  const jitter = o.jitter ?? 0;
  const turn = o.turn ?? 0;
  const hug = o.hug ?? 0;
  const crossCost = o.crossCost ?? 0;
  const apart = o.apart ?? 0;
  const rim = o.rim ?? 0;
  const stepMemo = new Float64Array(size).fill(NaN);
  const becomes: (Ground | null)[] = new Array<Ground | null>(size).fill(null);
  const stepCost = (k: number): number => {
    const known = stepMemo[k] ?? NaN;
    if (!Number.isNaN(known)) return known;
    const cost = workOut(k);
    stepMemo[k] = cost;
    return cost;
  };
  const workOut = (k: number): number => {
    const x = k % w;
    const y = Math.floor(k / w);
    if (mark[k] === 2) return 1;
    if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1 || mark[k] === 1 || avoid?.has(k)) return Infinity;
    const near = isNear(k);
    if (!o.loose && near) return Infinity;
    const g = groundAt(k);
    const fromRim = Math.min(x, y, w - 1 - x, h - 1 - y);
    const rimCost = fromRim <= 2 ? rim : fromRim === 3 ? rim / 2 : 0;
    const by = beside(k);
    let cost =
      1 + bend * field(x, y) + jitter * b.random.next() + (by === 2 || by === 4 ? hug : 0) + (apart && !near && isSecond(k) ? apart : 0) + rimCost + (o.extra ? o.extra(x, y) : 0);
    if (g !== 'rock') {
      const crossed = o.cross ? o.cross(x, y) : null;
      if (!crossed && !(o.loose && isOpen(g))) return Infinity;
      becomes[k] = crossed;
      if (crossed) cost += crossCost;
      else cost = 0.3;
    }
    return cost;
  };
  // Each state is a square and the way it was entered, so turning can cost. Without a turning cost, the square alone will do.
  const ways = turn ? 5 : 1;
  const cost = new Float64Array(size * ways).fill(Infinity);
  const back = new Int32Array(size * ways).fill(-1);
  const heap = new MinHeap();
  for (const k of fromSet) {
    cost[k * ways + ways - 1] = 0;
    heap.push(k * ways + ways - 1, 0);
  }
  let end = -1;
  while (heap.size > 0) {
    const state = heap.pop();
    const k = Math.floor(state / ways);
    const dir = turn ? state % 5 : 4;
    const here = cost[state] ?? Infinity;
    if (here === Infinity) continue;
    if (mark[k] === 2) {
      end = state;
      break;
    }
    const x = k % w;
    const y = Math.floor(k / w);
    for (let d = 0; d < 4; d++) {
      const s = SIDES[d] ?? { x: 0, y: 0 };
      const nx = x + s.x;
      const ny = y + s.y;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nk = ny * w + nx;
      const step = stepCost(nk);
      if (step === Infinity) continue;
      const next = here + step + (dir !== 4 && dir !== d ? turn : 0);
      const ns = turn ? nk * 5 + d : nk;
      if (next < (cost[ns] ?? Infinity)) {
        cost[ns] = next;
        back[ns] = state;
        heap.push(ns, next);
      }
    }
  }
  if (end < 0) return null;
  let length = 0;
  for (let s = back[end] ?? -1; s >= 0 && mark[Math.floor(s / ways)] !== 1; s = back[s] ?? -1) length++;
  if (length > limit) return null;
  const cut: Point[] = [];
  const ground = o.ground ?? 'corridor';
  for (let s = back[end] ?? -1; s >= 0; s = back[s] ?? -1) {
    const k = Math.floor(s / ways);
    if (mark[k] === 1) break;
    const x = k % w;
    const y = Math.floor(k / w);
    const g = b.ground(x, y);
    const into = becomes[k];
    if (log && (into || g === 'rock')) log.push({ p: { x, y }, was: b.at(x, y) });
    if (into) b.set(x, y, into, into === 'bridge' ? 'built' : o.made, false);
    else if (g === 'rock') b.set(x, y, ground, o.made, false);
    cut.push({ x, y });
  }
  cut.reverse();
  return o.widen ? widenWay(b, cut, o, becomes, new Set([...fromSet, ...toSet]), log) : cut;
}

/**
 * Open rock beside a one-wide way so it is one, two or three squares wide
 * by stretches. A square is only opened where everything open round it is
 * part of this way or its two mouths, so the way never runs into another.
 * Returns the way's squares with the new ones next to the square they widen.
 */
function widenWay(
  b: LevelBuilder,
  path: readonly Point[],
  o: RouteOptions,
  becomes: readonly (Ground | null)[],
  ends: ReadonlySet<number>,
  log?: { p: Point; was: Square }[],
): Point[] {
  const widen = o.widen;
  if (!widen || path.length === 0) return [...path];
  const w = b.width;
  const key = (p: Point): number => p.y * w + p.x;
  const width = sharedField(b, widen.scale);
  const side = sharedField(b, widen.scale * 2);
  const local = new Set<number>();
  const mark = (p: Point, r: number, only?: ReadonlySet<number>): void => {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const k = (p.y + dy) * w + p.x + dx;
        if (b.inside(p.x + dx, p.y + dy) && (!only || only.has(k))) local.add(k);
      }
    }
  };
  for (const p of path) mark(p, 1);
  for (const p of path) mark(p, 2, ends);
  // At each mouth the way may widen up to the ground it leaves or reaches, but no other.
  const first = path[0];
  const last = path[path.length - 1];
  if (first) mark(first, 2, ends);
  if (last) mark(last, 2, ends);
  // Squares by a ford or bridge stay one wide, so a crossing stays a crossing.
  const wet = new Set<number>();
  path.forEach((p, i) => {
    if (becomes[key(p)]) for (let j = i - 1; j <= i + 1; j++) wet.add(j);
  });
  const ground = o.ground ?? 'corridor';
  const out: Point[] = [];
  const open = (q: Point): boolean => {
    if (!b.interior(q.x, q.y) || b.ground(q.x, q.y) !== 'rock' || o.avoid?.has(key(q))) return false;
    // Keep two squares of rock between the widened way and any other open ground.
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (b.ground(q.x + dx, q.y + dy) !== 'rock' && !local.has((q.y + dy) * w + q.x + dx)) return false;
      }
    }
    if (log) log.push({ p: q, was: b.at(q.x, q.y) });
    b.set(q.x, q.y, ground, o.made, false);
    return true;
  };
  path.forEach((p, i) => {
    out.push(p);
    if (wet.has(i)) return;
    const v = width[key(p)] ?? 0.5;
    const span = v < widen.one ? 1 : v > 1 - widen.three ? 3 : 2;
    if (span === 1) return;
    const steps: Point[] = [];
    const prev = path[i - 1];
    const next = path[i + 1];
    if (prev) steps.push({ x: p.x - prev.x, y: p.y - prev.y });
    if (next) steps.push({ x: next.x - p.x, y: next.y - p.y });
    const sign = (side[key(p)] ?? 0.5) < 0.5 ? 1 : -1;
    for (const d of steps) {
      const signs = span === 3 ? [1, -1] : [sign];
      for (const s of signs) {
        const q = { x: p.x - d.y * s, y: p.y + d.x * s };
        if (open(q)) out.push(q);
      }
    }
  });
  return out;
}

/** One smooth field per level and scale, made once and shared by every way widened on that level. */
const SHARED_FIELDS = new WeakMap<LevelBuilder, Map<number, Float64Array>>();
function sharedField(b: LevelBuilder, scale: number): Float64Array {
  let fields = SHARED_FIELDS.get(b);
  if (!fields) {
    fields = new Map();
    SHARED_FIELDS.set(b, fields);
  }
  let field = fields.get(scale);
  if (!field) {
    field = smoothField(b, scale);
    fields.set(scale, field);
  }
  return field;
}

/** The same kind of smooth field as smoothField, but each square is worked out only when asked for. */
function lazyField(b: LevelBuilder, scale: number): (x: number, y: number) => number {
  const cols = Math.ceil(b.width / scale) + 2;
  const rows = Math.ceil(b.height / scale) + 2;
  const coarse = Array.from({ length: cols * rows }, () => b.random.next());
  const at = (i: number, j: number): number => coarse[j * cols + i] ?? 0;
  const ease = (t: number): number => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx = x / scale;
    const fy = y / scale;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const tx = ease(fx - i);
    const ty = ease(fy - j);
    const top = at(i, j) * (1 - tx) + at(i + 1, j) * tx;
    const bottom = at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx;
    return top * (1 - ty) + bottom * ty;
  };
}

/** A smooth random field from 0 to 1: random values on a coarse grid, blended between. */
export function smoothField(b: LevelBuilder, scale: number): Float64Array {
  const cols = Math.ceil(b.width / scale) + 2;
  const rows = Math.ceil(b.height / scale) + 2;
  const coarse = Array.from({ length: cols * rows }, () => b.random.next());
  const at = (i: number, j: number): number => coarse[j * cols + i] ?? 0;
  const field = new Float64Array(b.width * b.height);
  const ease = (t: number): number => t * t * (3 - 2 * t);
  for (let y = 0; y < b.height; y++) {
    for (let x = 0; x < b.width; x++) {
      const fx = x / scale;
      const fy = y / scale;
      const i = Math.floor(fx);
      const j = Math.floor(fy);
      const tx = ease(fx - i);
      const ty = ease(fy - j);
      const top = at(i, j) * (1 - tx) + at(i + 1, j) * tx;
      const bottom = at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx;
      field[y * b.width + x] = top * (1 - ty) + bottom * ty;
    }
  }
  return field;
}

/** How a network of tunnels is laid between chambers. */
export interface NetworkOptions {
  /** Extra tunnels between chambers already joined another way, each making a loop. */
  readonly loops: number;
  /** Tunnels from a chamber to the middle of another tunnel, making a fork. */
  readonly branches: number;
  /** Dead-end side passages running off into the rock. */
  readonly spurs: number;
  /** How long a dead end runs, least and most. */
  readonly spurLength: readonly number[];
  /** How many times longer than the straight gap a loop or fork may run, plus a few squares, before it is given up. */
  readonly stretch: number;
  /** A tunnel longer than detourOver bends through a point pushed aside by up to detour times its length, so it swings rather than running straight. */
  readonly detour: number;
  readonly detourOver: number;
  readonly tunnel: RouteOptions;
}

/** What a network was made of: its tunnels, and the far end of each dead end. */
export interface Network {
  readonly tunnels: Point[][];
  readonly deadEnds: Point[];
}

/** The least distance between a chamber's middle and the other's squares, either way round. */
function gapBetween(p: Chamber, q: Chamber): number {
  const one = (c: Point, squares: readonly Point[]): number => squares.reduce((m, s) => Math.min(m, Math.abs(s.x - c.x) + Math.abs(s.y - c.y)), Infinity);
  return Math.min(one(p.centre, q.squares), one(q.centre, p.squares));
}

/**
 * Join chambers with winding tunnels: first each to its nearest joined
 * neighbour, so all are reached, then loops, forks and dead ends.
 */
export function joinChambers(b: LevelBuilder, chambers: readonly Chamber[], o: NetworkOptions): Network {
  const tunnels: Point[][] = [];
  const deadEnds: Point[] = [];
  const joined = new Set<string>();
  const pairKey = (i: number, j: number): string => `${Math.min(i, j)},${Math.max(i, j)}`;
  const dig = (i: number, j: number, strict = true): boolean => {
    const p = chambers[i];
    const q = chambers[j];
    if (!p || !q) return false;
    const limit = strict ? gapBetween(p, q) * o.stretch + 6 : Infinity;
    const cut = swing(b, live(b, p), live(b, q), o, limit) ?? route(b, live(b, p), live(b, q), o.tunnel, limit);
    if (!cut) return false;
    tunnels.push(cut);
    joined.add(pairKey(i, j));
    return true;
  };
  // Each chamber to its nearest one already in the network.
  const inTree = [0];
  const left = new Set(chambers.map((_, i) => i).slice(1));
  while (left.size > 0) {
    const options: [number, number, number][] = [];
    for (const i of inTree) for (const j of left) options.push([i, j, gapBetween(chambers[i] as Chamber, chambers[j] as Chamber)]);
    options.sort((p, q) => p[2] - q[2]);
    let done = false;
    for (const strict of [true, false]) {
      for (const [i, j] of options.slice(0, 6)) {
        if (dig(i, j, strict)) {
          left.delete(j);
          inTree.push(j);
          done = true;
          break;
        }
      }
      if (done) break;
    }
    if (!done) {
      // No clean way to any: leave it to be joined up at the end.
      const [, j] = options[0] ?? [0, -1];
      left.delete(j);
      inTree.push(j);
    }
  }
  // Loops: a chamber to its second or third nearest, if not already joined.
  for (let n = o.loops, tries = 0; n > 0 && tries < o.loops * 6 && chambers.length > 2; tries++) {
    const i = b.random.int(0, chambers.length - 1);
    const from = chambers[i] as Chamber;
    const near = chambers
      .map((c, j) => ({ j, d: gapBetween(from, c) }))
      .filter(({ j }) => j !== i && !joined.has(pairKey(i, j)))
      .sort((p, q) => p.d - q.d);
    const pick = near[b.random.int(0, Math.min(2, near.length - 1))];
    if (pick && dig(i, pick.j)) n--;
  }
  // Forks: a chamber to the middle stretch of a tunnel it is not already on.
  for (let n = o.branches, tries = 0; n > 0 && tries < o.branches * 6 && tunnels.length > 0; tries++) {
    const tunnel = b.random.pick(tunnels);
    if (tunnel.length < 8) continue;
    const middle = tunnel.slice(3, -3);
    const mid = middle[Math.floor(middle.length / 2)] ?? middle[0];
    if (!mid) continue;
    const chamber = [...chambers].sort((p, q) => dist(p.centre, mid) - dist(q.centre, mid)).find((c) => !tunnel.some((t) => c.squares.some((s) => dist(s, t) <= 1)));
    if (!chamber) continue;
    const gap = middle.reduce((m, t) => Math.min(m, dist(t, chamber.centre)), Infinity);
    const cut = route(b, live(b, chamber), middle, o.tunnel, gap * o.stretch + 6);
    if (cut) {
      tunnels.push(cut);
      n--;
    }
  }
  // Dead ends: off a tunnel into the rock, toward a spot well clear of everything.
  for (let n = o.spurs, tries = 0; n > 0 && tries < o.spurs * 10 && tunnels.length > 0; tries++) {
    const cut = spur(b, b.random.pick(tunnels), o.spurLength, o.tunnel);
    if (cut) {
      tunnels.push(cut);
      const last = cut[cut.length - 1];
      if (last) deadEnds.push(last);
      n--;
    }
  }
  return { tunnels, deadEnds };
}

/**
 * A tunnel that bends through a point pushed off to one side of the
 * straight line, so a long one swings in an arc. Null, cutting nothing, if
 * it is short or there is no such way.
 */
function swing(b: LevelBuilder, from: readonly Point[], to: readonly Point[], o: NetworkOptions, limit: number): Point[] | null {
  // The nearest pair of squares, one at each end.
  const middle = to[Math.floor(to.length / 2)];
  if (!middle) return null;
  const a = from.reduce((best, p) => (dist(p, middle) < dist(best, middle) ? p : best), from[0] ?? middle);
  const c = to.reduce((best, p) => (dist(p, a) < dist(best, a) ? p : best), middle);
  const length = Math.hypot(c.x - a.x, c.y - a.y);
  if (length < o.detourOver) return null;
  for (let tries = 0; tries < 3; tries++) {
    const push = b.random.range(0.4, 1) * (b.random.chance(0.5) ? 1 : -1) * o.detour * length;
    const mid = { x: Math.round((a.x + c.x) / 2 + (-(c.y - a.y) / length) * push), y: Math.round((a.y + c.y) / 2 + ((c.x - a.x) / length) * push) };
    if (!solidAround(b, mid, 1)) continue;
    const log: { p: Point; was: Square }[] = [];
    const first = route(b, from, [mid], o.tunnel, limit, log);
    if (!first) continue;
    const second = route(b, [...first], to, o.tunnel, limit - first.length, log);
    if (second) return [...first, ...second];
    for (const { p, was } of log.reverse()) b.set(p.x, p.y, was.ground, was.made, was.lit);
  }
  return null;
}

/** The size of the small caves at the ends of dead-end tunnels. */
export interface DeadEndCaveOptions {
  readonly width: readonly number[];
  readonly height: readonly number[];
  /** The least rock round each cave before it is joined. */
  readonly gap: number;
  /** The longest tunnel that may join it. */
  readonly reach: number;
  readonly rough: number;
  /** Where the caves may go: the whole level when not given. */
  readonly area?: Rect;
}

/**
 * Small caves in pockets of rock between the others, each joined by one
 * tunnel to the nearest of the given ways, so each is a dead end. Returns
 * the caves made.
 */
export function deadEndCaves(b: LevelBuilder, ways: readonly Point[], count: number, o: DeadEndCaveOptions, tunnel: RouteOptions): Chamber[] {
  const caves: Chamber[] = [];
  const reached = [...ways];
  const area = o.area ?? { x: 1, y: 1, width: b.width - 2, height: b.height - 2 };
  for (let tries = 0; tries < 300 && caves.length < count && reached.length > 0; tries++) {
    const width = b.random.int(o.width[0] ?? 3, o.width[1] ?? 5);
    const height = b.random.int(o.height[0] ?? 3, o.height[1] ?? 4);
    const x = b.random.int(Math.max(2, area.x), Math.min(b.width - width - 3, area.x + area.width - width));
    const y = b.random.int(Math.max(2, area.y), Math.min(b.height - height - 3, area.y + area.height - height));
    const rect = { x, y, width, height };
    if (!clearOf(b, rect, o.gap)) continue;
    const cave = blob(b, rect, { rough: o.rough, kind: 'dead end' });
    if (!cave) continue;
    const near = reached.filter((p) => dist(p, cave.centre) <= o.reach + 3);
    const link = near.length > 0 ? route(b, near, cave.squares, tunnel, o.reach) : null;
    if (!link) {
      for (const p of cave.squares) b.set(p.x, p.y, 'rock', 'natural', false);
      continue;
    }
    caves.push(cave);
    reached.push(...link);
  }
  return caves;
}

/** A chamber's squares that are still open ground. */
export function live(b: LevelBuilder, c: Chamber): Point[] {
  return c.squares.filter((p) => isOpen(b.ground(p.x, p.y)));
}

function dist(p: Point, q: Point): number {
  return Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
}

/** Whether every square within `r` of a point is rock inside the level. */
export function solidAround(b: LevelBuilder, p: Point, r: number): boolean {
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (!b.interior(p.x + dx, p.y + dy) || b.ground(p.x + dx, p.y + dy) !== 'rock') return false;
  return true;
}

/** A dead end: from somewhere along `from`, a short tunnel to a spot deep in the rock. */
export function spur(b: LevelBuilder, from: readonly Point[], length: readonly number[], o: RouteOptions): Point[] | null {
  if (from.length === 0) return null;
  for (let tries = 0; tries < 12; tries++) {
    const start = b.random.pick(from);
    const reach = b.random.int(length[0] ?? 3, length[1] ?? 6);
    const angle = b.random.range(0, Math.PI * 2);
    const goal = { x: Math.round(start.x + Math.cos(angle) * reach), y: Math.round(start.y + Math.sin(angle) * reach) };
    if (!solidAround(b, goal, 1)) continue;
    const cut = route(b, from, [goal], o, reach * 2 + 2);
    if (cut && cut.length >= 3) return cut;
    if (cut) for (const p of cut) b.set(p.x, p.y, 'rock', 'natural', false);
  }
  return null;
}

/**
 * Join every walkable area to the one holding `home`, by tunnels where they
 * fit, by looser ones where not. Areas that cannot be reached any way are
 * filled back in. `cross` lets a tunnel ford or bridge what is in its way.
 */
export function joinAll(b: LevelBuilder, home: Point, o: RouteOptions): void {
  for (let guard = 0; guard < 60; guard++) {
    const reached = b.distances(home);
    const loose = b.regions().find((region) => region[0] && !reached.has(region[0].y * b.width + region[0].x));
    if (!loose) return;
    const main = [...reached.keys()].map((k) => ({ x: k % b.width, y: Math.floor(k / b.width) }));
    const ok = route(b, loose, main, o) ?? route(b, loose, main, { ...o, loose: true });
    if (!ok) for (const p of loose) b.set(p.x, p.y, 'rock', 'natural', false);
  }
}

/**
 * Whether a blocking piece can stand here without cutting the open squares
 * round it apart: those squares must still join up round the ring.
 */
export function blockSafe(b: LevelBuilder, p: Point, blocked: ReadonlySet<number>): boolean {
  const free = (x: number, y: number): boolean => isOpen(b.ground(x, y)) && b.ground(x, y) !== 'pillar' && !blocked.has(y * b.width + x);
  if (!free(p.x, p.y)) return false;
  const ring = AROUND.map((n) => ({ x: p.x + n.x, y: p.y + n.y })).filter((q) => free(q.x, q.y));
  if (ring.length === 0) return false;
  // Never in a one-wide way: it needs open ground on three sides at least.
  if (SIDES.filter((s) => free(p.x + s.x, p.y + s.y)).length < 3) return false;
  const seen = new Set<number>([0]);
  const queue = [0];
  for (let i = 0; i < queue.length; i++) {
    const a = ring[queue[i] ?? 0];
    if (!a) continue;
    ring.forEach((c, j) => {
      if (!seen.has(j) && Math.max(Math.abs(a.x - c.x), Math.abs(a.y - c.y)) === 1) {
        seen.add(j);
        queue.push(j);
      }
    });
  }
  return seen.size === ring.length;
}

/**
 * Place blocking scenery on a square if it is safe, keeping track of what
 * is blocked. Returns whether it was placed.
 */
export function placeBlocking(b: LevelBuilder, blocked: Set<number>, id: string, p: Point, turn = 0): boolean {
  if (!blockSafe(b, p, blocked)) return false;
  if (!b.feature(id, p.x, p.y, true, turn)) return false;
  blocked.add(p.y * b.width + p.x);
  return true;
}

/** The squares a set of blocking features stand on. */
export function blockedBy(b: LevelBuilder): Set<number> {
  return new Set(b.features.filter((f) => f.blocks).map((f) => f.y * b.width + f.x));
}

/** The walkable square farthest on foot from a point, of the grounds given and passing a test. */
export function farthest(b: LevelBuilder, from: Point, grounds: readonly Ground[], test: (p: Point) => boolean = () => true): Point | null {
  let best: Point | null = null;
  let most = -1;
  for (const [k, steps] of b.distances(from)) {
    const p = { x: k % b.width, y: Math.floor(k / b.width) };
    if (!grounds.includes(b.ground(p.x, p.y)) || !test(p)) continue;
    if (steps > most) {
      most = steps;
      best = p;
    }
  }
  return best;
}

/** A small priority queue of numbers, cheapest first. */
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
