import type { Point } from '../../../grid';
import { between, isWalkable, type Ground, type LevelBuilder, type Made, type Rect } from '../../level';

/**
 * Tools for cutting a network of one-wide passages through solid rock, so
 * every passage keeps rock (or wall) on both sides. Written for the Twisting
 * Caves and shared by the Darkness and the Defences.
 *
 * The heart of it is route(): a search for the cheapest way from one place
 * to another through the rock. It charges heavily for any square that would
 * touch open ground other than the two ends, so passages never run side by
 * side or along the edge of a chamber. A smooth wander field makes natural
 * tunnels meander; a turn cost makes built and dug ones run straight.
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
const SIDES = NEIGHBOURS.slice(0, 4);

/** Open ground: anything that is not solid rock or wall. */
export function isOpen(ground: Ground): boolean {
  return ground !== 'rock' && ground !== 'wall';
}

export interface RouteOptions {
  /** How the cut squares are made. */
  readonly made: Made;
  /** The ground the cut squares get: corridor unless set. */
  readonly ground?: Ground;
  readonly lit?: boolean;
  /** Extra cost for each turn: high for straight built and dug runs, 0 for caves. */
  readonly turnCost?: number;
  /** Strength of the smooth wander field that makes a tunnel meander. */
  readonly wander?: number;
  /** Squares across one patch of the wander field. */
  readonly wanderScale?: number;
  /** A little random cost on each square, so a run breaks into small steps instead of one long straight. */
  readonly jitter?: number;
  /** Cost of a square that would touch open ground other than the ends. */
  readonly crowdCost?: number;
  /** Wall squares the route may pass through; each one used becomes a door. */
  readonly doorable?: ReadonlySet<number>;
  /** What a used doorable square becomes. */
  readonly door?: Ground;
  /**
   * How many squares of rock a passage keeps between itself and other open
   * ground: 1 for built corridors, 2 for caves, whose rounded rock needs the
   * thickness to stand.
   */
  readonly spacing?: number;
  /** Squares the route must never use. */
  readonly avoid?: ReadonlySet<number>;
  /** Squares to stay clear of the outer edge by. */
  readonly margin?: number;
  /** Find the way without cutting it. */
  readonly dry?: boolean;
  /** Where the route may cut, if not everywhere. */
  readonly allowed?: ((x: number, y: number) => boolean) | undefined;
}

/** A smooth field of values from 0 to 1, made of random corners blended across patches. */
function wanderField(b: LevelBuilder, scale: number): Float64Array {
  const cw = Math.ceil(b.width / scale) + 2;
  const ch = Math.ceil(b.height / scale) + 2;
  const corners = Array.from({ length: cw * ch }, () => b.random.next());
  const field = new Float64Array(b.width * b.height);
  for (let y = 0; y < b.height; y++) {
    for (let x = 0; x < b.width; x++) {
      const fx = x / scale;
      const fy = y / scale;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const tx = fx - ix;
      const ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx);
      const sy = ty * ty * (3 - 2 * ty);
      const c = (i: number, j: number): number => corners[j * cw + i] ?? 0;
      const top = c(ix, iy) * (1 - sx) + c(ix + 1, iy) * sx;
      const bottom = c(ix, iy + 1) * (1 - sx) + c(ix + 1, iy + 1) * sx;
      field[y * b.width + x] = top * (1 - sy) + bottom * sy;
    }
  }
  return field;
}

/**
 * Cut the cheapest passage from any square of `from` to any square of `to`
 * through the rock. Both ends are open already, or are cut first. Returns
 * the squares cut, or null when there is no way through.
 */
export function route(b: LevelBuilder, from: readonly Point[], to: readonly Point[], options: RouteOptions): Point[] | null {
  const w = b.width;
  const size = w * b.height;
  const margin = options.margin ?? 1;
  const ground = options.ground ?? 'corridor';
  const turnCost = options.turnCost ?? 0;
  const crowdCost = options.crowdCost ?? 40;
  const wander = options.wander ?? 0;
  const field = wander > 0 ? wanderField(b, options.wanderScale ?? 4) : null;
  const jitter = options.jitter ?? 0;
  const rough = jitter > 0 ? Float64Array.from({ length: size }, () => b.random.next() * jitter) : null;
  const doorable = options.doorable ?? new Set<number>();
  const avoid = options.avoid ?? new Set<number>();
  const key = (p: Point): number => p.y * w + p.x;
  const fromSet = new Set(from.map(key));
  const toSet = new Set(to.map(key));
  // The ends and the squares round them: open ground there does not count as crowding.
  const spacing = options.spacing ?? 1;
  const ring: Point[] = [];
  for (let dy = -spacing; dy <= spacing; dy++) for (let dx = -spacing; dx <= spacing; dx++) if (dx !== 0 || dy !== 0) ring.push({ x: dx, y: dy });
  const near = new Set<number>();
  for (const p of [...from, ...to]) {
    near.add(key(p));
    for (const n of ring) near.add((p.y + n.y) * w + p.x + n.x);
  }
  const inBounds = (x: number, y: number): boolean => x >= margin && y >= margin && x < w - margin && y < b.height - margin;
  const stepCost = (x: number, y: number, k: number): number => {
    if (fromSet.has(k) || toSet.has(k)) return 0.2;
    if (avoid.has(k)) return Infinity;
    const g = b.ground(x, y);
    if (doorable.has(k)) return 2;
    if (g !== 'rock' || !inBounds(x, y) || (options.allowed && !options.allowed(x, y))) return Infinity;
    let cost = 1 + (field ? (field[k] ?? 0) * wander : 0) + (rough ? (rough[k] ?? 0) : 0);
    for (const n of ring) {
      const nk = (y + n.y) * w + x + n.x;
      if (!near.has(nk) && isOpen(b.ground(x + n.x, y + n.y))) {
        cost += crowdCost;
        break;
      }
    }
    return cost;
  };
  // The target's bounding box, for an estimate that never overstates the distance left.
  const minX = Math.min(...to.map((p) => p.x));
  const maxX = Math.max(...to.map((p) => p.x));
  const minY = Math.min(...to.map((p) => p.y));
  const maxY = Math.max(...to.map((p) => p.y));
  const estimate = (x: number, y: number): number => Math.max(0, minX - x, x - maxX) + Math.max(0, minY - y, y - maxY);

  const cost = new Float64Array(size * 4).fill(Infinity);
  const back = new Int32Array(size * 4).fill(-1);
  const heap = new Heap();
  for (const p of from) {
    for (let d = 0; d < 4; d++) {
      const s = key(p) * 4 + d;
      cost[s] = 0;
      heap.push(s, estimate(p.x, p.y));
    }
  }
  let goal = -1;
  while (heap.size > 0) {
    const state = heap.pop();
    const k = state >> 2;
    const dir = state & 3;
    if (toSet.has(k)) {
      goal = state;
      break;
    }
    const hx = k % w;
    const hy = Math.floor(k / w);
    const here = cost[state] ?? Infinity;
    for (let d = 0; d < 4; d++) {
      const s = SIDES[d];
      if (!s) continue;
      const x = hx + s.x;
      const y = hy + s.y;
      if (!b.inside(x, y)) continue;
      const nk = y * w + x;
      // A door is entered and left straight, never along the wall.
      if (doorable.has(k) && d !== dir) continue;
      const step = stepCost(x, y, nk);
      if (!Number.isFinite(step)) continue;
      const turn = d !== dir && !fromSet.has(k) ? turnCost : 0;
      const next = here + step + turn;
      const ns = nk * 4 + d;
      if (next < (cost[ns] ?? Infinity)) {
        cost[ns] = next;
        back[ns] = state;
        heap.push(ns, next + estimate(x, y));
      }
    }
  }
  if (goal < 0) return null;
  const cut: Point[] = [];
  if (options.dry) {
    for (let s = goal; s !== -1; s = back[s] ?? -1) {
      const k = s >> 2;
      if (!fromSet.has(k) && !toSet.has(k)) cut.push({ x: k % w, y: Math.floor(k / w) });
    }
    return cut.reverse();
  }
  for (let s = goal; s !== -1; s = back[s] ?? -1) {
    const k = s >> 2;
    const x = k % w;
    const y = Math.floor(k / w);
    if (fromSet.has(k) || toSet.has(k)) continue;
    if (doorable.has(k)) b.set(x, y, options.door ?? 'door');
    else if (b.ground(x, y) === 'rock') b.set(x, y, ground, options.made, options.lit ?? false);
    cut.push({ x, y });
  }
  return cut.reverse();
}

export interface WormOptions {
  readonly made: Made;
  readonly ground?: Ground;
  /** Rock kept between the tunnel and any other open ground. */
  readonly spacing: number;
  /** Squares to stay clear of the outer edge by. */
  readonly margin: number;
  /** How fast the heading may swing, at most, in turns of a circle a step. The swing itself drifts, so the tunnel snakes. */
  readonly turn: number;
  /** The longest the tunnel runs, in steps. */
  readonly length: number;
  /** The chance that a tunnel which runs up against another breaks through into it, closing a loop. */
  readonly joinChance: number;
  /** Where the tunnel may go, if not everywhere. */
  readonly allowed?: ((x: number, y: number) => boolean) | undefined;
}

export interface Worm {
  /** The squares cut, in order. */
  readonly squares: Point[];
  /** Whether it broke through into other open ground at its end. */
  readonly joined: boolean;
}

/**
 * A tunnel that bores its own way through the rock like a worm: its heading
 * drifts a little each step, so it winds, and it keeps clear of every other
 * open square. It stops where it would crowd something. There it may break
 * through into what it met, closing a loop, or end blind: a dead end.
 * `origin` is the open ground it starts from, which it may stay near.
 */
export function worm(b: LevelBuilder, start: Point, heading: number, origin: readonly Point[], options: WormOptions): Worm {
  const w = b.width;
  const ground = options.ground ?? 'corridor';
  const spacing = options.spacing;
  const recent: number[] = origin.map((p) => p.y * w + p.x);
  const originKeys = new Set(recent);
  const squares: Point[] = [];
  const inBounds = (x: number, y: number): boolean =>
    x >= options.margin && y >= options.margin && x < w - options.margin && y < b.height - options.margin && (!options.allowed || options.allowed(x, y));
  const clear = (x: number, y: number, mine: ReadonlySet<number>, close: ReadonlySet<number>): boolean => {
    if (!inBounds(x, y) || b.ground(x, y) !== 'rock') return false;
    // Right beside it, only the squares just cut: so the tunnel never doubles back on itself into a wide patch.
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const k = (y + dy) * w + x + dx;
        if (!close.has(k) && isOpen(b.ground(x + dx, y + dy))) return false;
      }
    }
    for (let dy = -spacing; dy <= spacing; dy++) {
      for (let dx = -spacing; dx <= spacing; dx++) {
        const k = (y + dy) * w + x + dx;
        if (!mine.has(k) && isOpen(b.ground(x + dx, y + dy))) return false;
      }
    }
    return true;
  };
  let here = start;
  // The worm's true position, between squares, so a gentle slant comes out as a gentle slant.
  let px = start.x;
  let py = start.y;
  let angle = heading;
  const most = options.turn * Math.PI * 2;
  let swingRate = (b.random.next() * 2 - 1) * most;
  let joined = false;
  for (let step = 0; step < options.length; step++) {
    swingRate = Math.max(-most, Math.min(most, swingRate + (b.random.next() * 2 - 1) * most * 0.5));
    angle += swingRate;
    // Near the edge of the level, turn back towards the middle, so tunnels do not run along the edge.
    if (Math.min(here.x, here.y, w - 1 - here.x, b.height - 1 - here.y) < options.margin + 3) {
      const back = Math.atan2(b.height / 2 - here.y, w / 2 - here.x);
      const diff = Math.atan2(Math.sin(back - angle), Math.cos(back - angle));
      angle += diff * 0.35;
    }
    const side = b.random.next() < 0.5 ? 1 : -1;
    // The squares it may stay near: where it came from, its last few squares, and its origin while it is still close.
    const mine = new Set(recent.slice(-(spacing * 2 + 3)));
    if (squares.length <= spacing + 1) for (const k of originKeys) mine.add(k);
    let moved = false;
    for (const swing of [0, 0.35, -0.35, 0.7, -0.7]) {
      const a = angle + swing * side;
      const nx = px + Math.cos(a);
      const ny = py + Math.sin(a);
      const dx = Math.round(nx) - here.x;
      const dy = Math.round(ny) - here.y;
      if (dx === 0 && dy === 0) {
        px = nx;
        py = ny;
        moved = true;
        break;
      }
      // A slanting step is cut as two squares, a stair, so the tunnel is always one square wide and joined side to side.
      const path = dx !== 0 && dy !== 0 ? (b.random.next() < 0.5 ? [{ x: here.x + dx, y: here.y }, { x: here.x + dx, y: here.y + dy }] : [{ x: here.x, y: here.y + dy }, { x: here.x + dx, y: here.y + dy }]) : [{ x: here.x + dx, y: here.y + dy }];
      const close = new Set([...recent.slice(-2), here.y * w + here.x]);
      if (squares.length <= 1) for (const k of originKeys) close.add(k);
      const first = path[0];
      if (!first || !clear(first.x, first.y, mine, close)) continue;
      const second = path[1];
      const firstKey = first.y * w + first.x;
      const hereKey = here.y * w + here.x;
      const closeToSecond = new Set([hereKey, firstKey]);
      if (squares.length <= 1) for (const k of originKeys) closeToSecond.add(k);
      if (second && !clear(second.x, second.y, new Set([...mine, firstKey]), closeToSecond)) continue;
      for (const p of path) {
        b.set(p.x, p.y, ground, options.made, false);
        squares.push(p);
        recent.push(p.y * w + p.x);
      }
      here = path[path.length - 1] ?? here;
      px = nx;
      py = ny;
      angle = a;
      moved = true;
      break;
    }
    if (moved) continue;
    // Stuck: something open lies close ahead. Perhaps break through into it.
    if (squares.length > 0 && b.random.chance(options.joinChance)) {
      const mineAll = new Set(recent);
      const targets: Point[] = [];
      for (let dy = -spacing - 1; dy <= spacing + 1; dy++) {
        for (let dx = -spacing - 1; dx <= spacing + 1; dx++) {
          const x = here.x + dx;
          const y = here.y + dy;
          if (!mineAll.has(y * w + x) && isWalkable(b.ground(x, y))) targets.push({ x, y });
        }
      }
      if (targets.length > 0) {
        const target = targets.reduce((best, p) => (Math.abs(p.x - here.x) + Math.abs(p.y - here.y) < Math.abs(best.x - here.x) + Math.abs(best.y - here.y) ? p : best));
        // Only a short break through: a long way round would run beside other tunnels.
        const way = { made: options.made, ground, crowdCost: 0, margin: options.margin };
        const plan = route(b, [here], [target], { ...way, dry: true });
        if (plan && plan.length <= spacing + 1) {
          squares.push(...(route(b, [here], [target], way) ?? []));
          joined = true;
        }
      }
    }
    break;
  }
  return { squares, joined };
}

export interface BoreOptions {
  /** How each tunnel is made, asked once a tunnel. */
  readonly made: () => Made;
  readonly spacing: number;
  readonly turn: number;
  readonly wormLength: readonly number[];
  readonly joinChance: number;
  /** The share of tunnels that fork off a tunnel rather than leave a place. */
  readonly forkShare: number;
  /** The most tunnels to try. */
  readonly worms: number;
  /** Stop once this share of the level is open. */
  readonly openShare: number;
  /** Squares to stay clear of the outer edge by. */
  readonly margin?: number;
  /** Where tunnels may go, if not everywhere. */
  readonly allowed?: ((x: number, y: number) => boolean) | undefined;
}

const AROUND = NEIGHBOURS;

/**
 * Bore a network of winding tunnels joining places already cut. Tunnels
 * leave the places and fork off one another, each winding until it runs up
 * against something: then it breaks through, closing a loop, or ends blind.
 * Tunnels start where the level is least crowded, so they spread over it.
 * Places no tunnel reached bore their own way out to the rest, and failing
 * that a plain tunnel joins them. The first place is home: everything is
 * joined to it.
 */
export function bore(b: LevelBuilder, places: Point[][], options: BoreOptions): { loops: number; deadEnds: number } {
  const margin = options.margin ?? 3;
  const wormOptions = (): WormOptions => ({
    made: options.made(),
    spacing: options.spacing,
    margin,
    turn: options.turn,
    length: between(b.random, options.wormLength),
    joinChance: options.joinChance,
    allowed: options.allowed,
  });
  if (places.length === 0) {
    const p = { x: Math.floor(b.width / 2), y: Math.floor(b.height / 2) };
    b.set(p.x, p.y, 'corridor', 'natural');
    places.push([p]);
  }
  const home = (places[0] ?? [])[0] ?? { x: 1, y: 1 };
  const wanted = Math.round(b.width * b.height * options.openShare);
  const ringOf = (squares: readonly Point[]): Point[] => squares.flatMap((p) => [p, ...AROUND.map((d) => ({ x: p.x + d.x, y: p.y + d.y }))]);
  const edgeOf = (place: readonly Point[]): Point[] => {
    const edge = place.filter((p) => SIDES.some((s) => b.ground(p.x + s.x, p.y + s.y) === 'rock'));
    return edge.length > 0 ? edge : [...place];
  };
  const crowd = (p: Point): number => {
    let open = 0;
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) if (b.ground(p.x + dx, p.y + dy) !== 'rock') open++;
    return open;
  };
  const leastCrowded = <T extends Point>(choices: readonly T[]): T | undefined => b.random.shuffle(choices).slice(0, 5).reduce<T | undefined>((best, p) => (!best || crowd(p) < crowd(best) ? p : best), undefined);
  let loops = 0;
  let deadEnds = 0;
  for (let n = 0; n < options.worms && b.walkable().length < wanted; n++) {
    const reach = b.distances(home);
    const inReach = (p: Point): boolean => reach.has(p.y * b.width + p.x);
    const reached = places.filter((q) => q[0] && inReach(q[0]));
    const fromPlace = b.random.chance(options.forkShare) || reached.length === 0 ? null : (() => {
      const pick = leastCrowded(reached.map((q) => q[0] ?? home));
      return reached.find((q) => q[0] === pick) ?? null;
    })();
    // A start can be boxed in; try a few before giving up on this worm.
    let dug: Worm = { squares: [], joined: false };
    for (let attempt = 0; attempt < 6 && dug.squares.length === 0; attempt++) {
      let start: Point | undefined;
      let origin: Point[];
      let heading: number;
      if (fromPlace) {
        start = b.random.pick(edgeOf(fromPlace));
        const cx = fromPlace.reduce((sum, p) => sum + p.x, 0) / fromPlace.length;
        const cy = fromPlace.reduce((sum, p) => sum + p.y, 0) / fromPlace.length;
        // From the middle of the place outwards; from a place of one square, any way.
        heading = Math.hypot(start.x - cx, start.y - cy) < 0.01 ? b.random.next() * Math.PI * 2 : Math.atan2(start.y - cy, start.x - cx) + (b.random.next() - 0.5);
        origin = ringOf(fromPlace);
      } else {
        start = leastCrowded(b.walkable().filter((p) => b.ground(p.x, p.y) === 'corridor' && inReach(p)));
        if (!start) continue;
        // A fork leaves its tunnel square to one side.
        const from = start;
        const alongX = isOpen(b.ground(from.x - 1, from.y)) || isOpen(b.ground(from.x + 1, from.y));
        heading = (alongX ? Math.PI / 2 : 0) + (b.random.next() < 0.5 ? 0 : Math.PI) + (b.random.next() - 0.5) * 0.6;
        // Only the tunnel it forks from may lie close by, not other tunnels near the start.
        const r = options.spacing + 1;
        origin = [start];
        const seen = new Set([start.y * b.width + start.x]);
        for (let i = 0; i < origin.length; i++) {
          const p = origin[i]!;
          for (const n of NEIGHBOURS) {
            const q = { x: p.x + n.x, y: p.y + n.y };
            const key = q.y * b.width + q.x;
            if (seen.has(key) || Math.abs(q.x - from.x) > r || Math.abs(q.y - from.y) > r || !isOpen(b.ground(q.x, q.y))) continue;
            seen.add(key);
            origin.push(q);
          }
        }
      }
      dug = worm(b, start, heading, origin, wormOptions());
      // A stub of a few squares is only a bulge on its tunnel: fill it in and try again.
      if (!dug.joined && dug.squares.length > 0 && dug.squares.length < options.spacing + 3) {
        for (const p of dug.squares) b.set(p.x, p.y, 'rock', 'natural', false);
        dug = { squares: [], joined: false };
      }
    }
    if (dug.squares.length === 0) continue;
    if (dug.joined) loops++;
    else deadEnds++;
  }
  for (const place of places) {
    for (let tries = 0; tries < 8; tries++) {
      const reach = b.distances(home);
      const p = place[0];
      if (!p || reach.has(p.y * b.width + p.x)) break;
      const target = nearestOf(b, reach, p);
      if (!target) break;
      if (tries < 7) {
        const start = b.random.pick(edgeOf(place));
        const heading = Math.atan2(target.y - start.y, target.x - start.x) + (b.random.next() - 0.5);
        worm(b, start, heading, ringOf(place), { ...wormOptions(), length: 60, turn: options.turn / 2, joinChance: 1 });
      } else route(b, place, [target], { made: options.made(), jitter: 1.5, crowdCost: 40, spacing: options.spacing, margin: 2, allowed: options.allowed });
    }
  }
  return { loops, deadEnds };
}

/** The nearest reached square to a point. */
function nearestOf(b: LevelBuilder, reach: ReadonlyMap<number, number>, p: Point): Point | null {
  let best: Point | null = null;
  let bestDistance = Infinity;
  for (const k of reach.keys()) {
    const q = { x: k % b.width, y: Math.floor(k / b.width) };
    const d = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = q;
    }
  }
  return best;
}

/** Points scattered over an area, each at least `gap` squares (by the longer side) from every other. */
export function scatter(b: LevelBuilder, area: Rect, count: number, gap: number, keep: readonly Point[] = []): Point[] {
  const points: Point[] = [];
  const all = [...keep];
  for (let tries = 0; points.length < count && tries < count * 60; tries++) {
    const p = { x: b.random.int(area.x, area.x + area.width - 1), y: b.random.int(area.y, area.y + area.height - 1) };
    if (all.some((q) => Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) < gap)) continue;
    points.push(p);
    all.push(p);
  }
  return points;
}

/**
 * Which places to join: a random tree over the nearby pairs, so every place
 * is reached and the leaves are dead ends, then `loops` extra links.
 */
export function linkPlan(b: LevelBuilder, centres: readonly Point[], reach: number, loops: number): [number, number][] {
  const pairs: { i: number; j: number; weight: number }[] = [];
  const distance = (p: Point, q: Point): number => Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
  for (let i = 0; i < centres.length; i++) {
    for (let j = i + 1; j < centres.length; j++) {
      const p = centres[i];
      const q = centres[j];
      if (!p || !q) continue;
      const d = distance(p, q);
      pairs.push({ i, j, weight: d * (0.7 + b.random.next() * 0.6) + (d > reach ? 1000 : 0) });
    }
  }
  pairs.sort((p, q) => p.weight - q.weight);
  const parent = centres.map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] ?? i;
    return i;
  };
  const links: [number, number][] = [];
  const spare: { i: number; j: number; weight: number }[] = [];
  for (const pair of pairs) {
    const a = root(pair.i);
    const c = root(pair.j);
    if (a !== c) {
      parent[a] = c;
      links.push([pair.i, pair.j]);
    } else if (pair.weight < 1000) spare.push(pair);
  }
  // Loops: spare links of a middling length, so each closes a fair circuit.
  for (const pair of b.random.shuffle(spare).slice(0, loops)) links.push([pair.i, pair.j]);
  return links;
}

/** Whether a rectangle, with a margin round it, is all rock inside the level. */
export function solid(b: LevelBuilder, rect: Rect, margin: number): boolean {
  for (let y = rect.y - margin; y < rect.y + rect.height + margin; y++) {
    for (let x = rect.x - margin; x < rect.x + rect.width + margin; x++) {
      if (!b.interior(x, y) || b.ground(x, y) !== 'rock') return false;
    }
  }
  return true;
}

/** A small rounded pocket of cave floor filling roughly a rectangle. Returns its squares. */
export function pocket(b: LevelBuilder, rect: Rect, made: Made, roughness = 0.35): Point[] {
  const squares: Point[] = [];
  const cx = rect.x + (rect.width - 1) / 2;
  const cy = rect.y + (rect.height - 1) / 2;
  const rx = rect.width / 2;
  const ry = rect.height / 2;
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      const middle = Math.abs(x - cx) < 1 || Math.abs(y - cy) < 1;
      if (middle || d <= 0.95 + (b.random.next() - 0.5) * roughness) {
        b.set(x, y, 'floor', made, false);
        squares.push({ x, y });
      }
    }
  }
  return squares;
}

/** A pocket cut to a shape of dots, as in the Twisting Caves' chambers all alike. */
export function stamp(b: LevelBuilder, shape: readonly string[], centre: Point, made: Made): Point[] {
  const squares: Point[] = [];
  const top = centre.y - Math.floor(shape.length / 2);
  shape.forEach((line, dy) => {
    const left = centre.x - Math.floor(line.length / 2);
    for (let dx = 0; dx < line.length; dx++) {
      if (line[dx] === '.' && b.interior(left + dx, top + dy)) {
        b.set(left + dx, top + dy, 'floor', made, false);
        squares.push({ x: left + dx, y: top + dy });
      }
    }
  });
  return squares;
}

/** A short passage from a place out into the rock, ending blind: a dead end. Returns its squares. */
export function deadEnd(b: LevelBuilder, from: readonly Point[], length: number, options: RouteOptions): Point[] | null {
  const start = b.random.pick(from);
  for (let tries = 0; tries < 12; tries++) {
    const angle = b.random.next() * Math.PI * 2;
    const end = { x: Math.round(start.x + Math.cos(angle) * length), y: Math.round(start.y + Math.sin(angle) * length) };
    const margin = (options.margin ?? 1) + 1;
    if (end.x < margin || end.y < margin || end.x >= b.width - margin || end.y >= b.height - margin) continue;
    if (!solid(b, { x: end.x, y: end.y, width: 1, height: 1 }, options.spacing ?? 1)) continue;
    // No crowding at all: a dead end that would join something is no dead end.
    const cut = route(b, from, [end], { ...options, crowdCost: Infinity });
    if (!cut) continue;
    if (b.ground(end.x, end.y) === 'rock') b.set(end.x, end.y, options.ground ?? 'corridor', options.made, options.lit ?? false);
    return [...cut, end];
  }
  return null;
}

/** Turn rock that touches built open ground into built wall, so built rooms and corridors have their masonry edge. */
export function edgeBuilt(b: LevelBuilder): void {
  const edges: Point[] = [];
  for (let y = 0; y < b.height; y++) {
    for (let x = 0; x < b.width; x++) {
      if (b.ground(x, y) !== 'rock') continue;
      if (NEIGHBOURS.some((n) => isOpen(b.ground(x + n.x, y + n.y)) && b.at(x + n.x, y + n.y).made === 'built')) edges.push({ x, y });
    }
  }
  for (const { x, y } of edges) b.set(x, y, 'wall', 'built', false);
}

/** How many walkable squares can be reached from the start, with blocking pieces and one more square counted as blocked. */
function reachableWithout(b: LevelBuilder, extra: number): number {
  const w = b.width;
  const blocked = new Set(b.features.filter((f) => f.blocks).map((f) => f.y * w + f.x));
  blocked.add(extra);
  const start = b.start.y * w + b.start.x;
  if (!isWalkable(b.ground(b.start.x, b.start.y)) || blocked.has(start)) return 0;
  const seen = new Set<number>([start]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const k = queue[i] ?? 0;
    const x0 = k % w;
    const y0 = Math.floor(k / w);
    for (const n of NEIGHBOURS) {
      const x = x0 + n.x;
      const y = y0 + n.y;
      const nk = y * w + x;
      if (seen.has(nk) || blocked.has(nk) || !b.inside(x, y) || !isWalkable(b.ground(x, y))) continue;
      seen.add(nk);
      queue.push(nk);
    }
  }
  return seen.size;
}

/** Whether making a square solid would cut off any square the prospector can reach now, other than itself. */
export function cutsOff(b: LevelBuilder, x: number, y: number): boolean {
  return reachableWithout(b, y * b.width + x) < reachableWithout(b, -1) - 1;
}

/**
 * Place a blocking scenery piece only where nothing is cut off by it: every
 * square the prospector could reach before is still in reach, but for the
 * piece's own square.
 */
export function blockSafely(b: LevelBuilder, id: string, x: number, y: number, turn = 0): boolean {
  if (b.features.some((f) => f.x === x && f.y === y)) return false;
  if (reachableWithout(b, y * b.width + x) < reachableWithout(b, -1) - 1) return false;
  return b.feature(id, x, y, true, turn);
}

/** The share of walkable squares that are passage (corridor or bridge) rather than room or chamber floor. */
export function passageShare(b: LevelBuilder): number {
  const open = b.walkable();
  if (open.length === 0) return 0;
  const passage = open.filter((p) => {
    const g = b.ground(p.x, p.y);
    return g === 'corridor' || g === 'bridge' || g === 'door' || g === 'portcullis' || g === 'secretDoor';
  }).length;
  return passage / open.length;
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
