import type { Point } from '../../../grid';
import { between, type LevelBuilder, type Made } from '../../level';
import { linkPlan, route, solid, type RouteOptions } from './network';

/**
 * A natural cave system: no rooms, only caves. Rounded caves five to ten
 * squares across lie scattered through the rock, joined by winding tunnels
 * one to three squares wide. The tunnels form a tree with a few loops, and
 * blind tunnels branch off, some ending in a small pocket. Stalagmite
 * pillars stand in the bigger caves. Shared by the Twisting Caves and the
 * Darkness.
 */

export interface CaveTuning {
  /** How many caves, a least and a most. */
  readonly caves: readonly number[];
  readonly caveWidth: readonly number[];
  readonly caveHeight: readonly number[];
  /** The least rock between two caves. */
  readonly gap: number;
  /** The longest tunnel planned between two caves. */
  readonly reach: number;
  /** Tunnels beyond those that join every cave, each closing a loop. */
  readonly loops: readonly number[];
  /** Blind tunnels, each deadEndLength long. */
  readonly deadEnds: readonly number[];
  readonly deadEndLength: readonly number[];
  /** The chance a blind tunnel ends in a small pocket. */
  readonly endPocketChance: number;
  /** How wide each stretch of tunnel may be, picked at random from this list. */
  readonly tunnelWidths: readonly number[];
  /** How far a tunnel swings off the straight line, as a share of its length. */
  readonly bend: number;
  /** How long a stretch of one width runs before the width may change. */
  readonly stretch: readonly number[];
  /** How strongly a tunnel meanders, and the size of its bends in squares. */
  readonly wander: number;
  readonly wanderScale: number;
  /** Pillars in each cave big enough to hold them. */
  readonly pillars: readonly number[];
}

export interface CaveSystem {
  /** The floor of each cave, any given ones first. */
  readonly caves: Point[][];
  /** Each pillar square. */
  readonly pillars: Point[];
  readonly loops: number;
  readonly deadEnds: number;
}

/**
 * Cut the cave system. `given` are places already cut, such as a lair or
 * a bridge, that the tunnels must join too. `area` is where caves may lie.
 */
export function caveSystem(
  b: LevelBuilder,
  t: CaveTuning,
  made: Made,
  given: readonly Point[][] = [],
  allowed?: (x: number, y: number) => boolean,
): CaveSystem {
  const caves: Point[][] = [...given.map((g) => [...g])];
  const wanted = between(b.random, t.caves);
  const centres = caves.map((c) => middle(c));
  // Each cave goes in the emptiest of a few places it fits, so the caves spread over the whole level.
  for (let n = 0; n < wanted; n++) {
    let best: { x: number; y: number; width: number; height: number } | null = null;
    let bestRoom = -1;
    for (let tries = 0, found = 0; tries < 200 && found < 12; tries++) {
      const w = between(b.random, t.caveWidth);
      const h = between(b.random, t.caveHeight);
      const rect = { x: b.random.int(3, b.width - w - 3), y: b.random.int(3, b.height - h - 3), width: w, height: h };
      if (!solid(b, rect, t.gap)) continue;
      if (allowed && !(allowed(rect.x, rect.y) && allowed(rect.x + w - 1, rect.y + h - 1))) continue;
      found++;
      const cx = rect.x + w / 2;
      const cy = rect.y + h / 2;
      const room = Math.min(99, ...centres.map((c) => Math.hypot((c.x - cx) / 2, c.y - cy)));
      if (room > bestRoom) {
        bestRoom = room;
        best = rect;
      }
    }
    if (!best) break;
    const cave = blob(b, best, made);
    caves.push(cave);
    centres.push(middle(cave));
  }

  const base: RouteOptions = { made, wander: t.wander, wanderScale: t.wanderScale, jitter: 0.4, spacing: 2, margin: 2, allowed };
  const links = linkPlan(
    b,
    caves.map((c) => middle(c)),
    t.reach,
    between(b.random, t.loops),
  );
  const treeSize = caves.length - 1;
  let loops = 0;
  const middles = caves.map((c) => middle(c));
  links.forEach((link, i) => {
    const from = caves[link[0]];
    const to = caves[link[1]];
    const aim = middles[link[1]];
    if (!from || !to || !aim) return;
    let done = false;
    for (let tries = 0; tries < 30 && !done; tries++) done = curve(b, from, to, aim, t, made, allowed, tries / 30, undefined, tries < 20 ? 2 : 1);
    if (!done) {
      const cut = route(b, from, to, { ...base, crowdCost: Infinity }) ?? (i < treeSize ? route(b, from, to, { ...base, crowdCost: 30 }) : null);
      if (cut) widen(b, cut, t, made);
      done = cut !== null;
    }
    if (done && i >= treeSize) loops++;
  });

  // Blind tunnels off caves and tunnels, some ending in a small pocket.
  let deadEnds = 0;
  const edges = (): Point[] => b.walkable().filter((p) => (!allowed || allowed(p.x, p.y)) && SIDES.some(([dx, dy]) => b.ground(p.x + dx, p.y + dy) === 'rock'));
  let open = edges();
  for (let n = between(b.random, t.deadEnds), tries = 0; n > 0 && tries < 80; tries++) {
    if (open.length === 0) break;
    const from = b.random.pick(open);
    const length = between(b.random, t.deadEndLength);
    const angle = b.random.next() * Math.PI * 2;
    const end = { x: Math.round(from.x + Math.cos(angle) * length), y: Math.round(from.y + Math.sin(angle) * length) };
    if (!solid(b, { x: end.x - 1, y: end.y - 1, width: 3, height: 3 }, 1)) continue;
    // The place it leaves from: the open squares near its start.
    const origin: Point[] = [];
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (isOpenAt(b, from.x + dx, from.y + dy)) origin.push({ x: from.x + dx, y: from.y + dy });
    const pocketEnd = b.random.chance(t.endPocketChance);
    if (!curve(b, origin, null, end, { ...t, tunnelWidths: [1, 2] }, made, allowed, 0.3, from)) continue;
    if (pocketEnd) blob(b, { x: end.x - 2, y: end.y - 1, width: b.random.int(4, 5), height: 3 }, made);
    open = edges();
    deadEnds++;
    n--;
  }

  // Stalagmite pillars standing in the caves.
  const pillars: Point[] = [];
  for (const cave of caves.slice(given.length)) {
    const spots = b.random.shuffle(cave.filter((p) => roomFor(b, p)));
    let n = between(b.random, t.pillars);
    for (const p of spots) {
      if (n <= 0) break;
      if (!roomFor(b, p)) continue;
      b.set(p.x, p.y, 'pillar', made, false);
      pillars.push(p);
      n--;
    }
  }
  return { caves, pillars, loops, deadEnds };
}

const SIDES: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function isOpenAt(b: LevelBuilder, x: number, y: number): boolean {
  const g = b.ground(x, y);
  return g !== 'rock' && g !== 'wall';
}

/**
 * A smooth winding tunnel from one place to another, or out into the rock
 * to end blind when `to` is null. It follows a curve whose bends are pushed
 * out to either side, so it swings and snakes, and it swells and narrows in
 * stretches. It is only cut if it keeps rock between itself and everything
 * else on the way. `calm` from 0 to 1 tames the bends on later tries.
 * Returns whether it was cut.
 */
function curve(
  b: LevelBuilder,
  from: readonly Point[],
  to: readonly Point[] | null,
  target: Point,
  t: Pick<CaveTuning, 'tunnelWidths' | 'stretch' | 'bend'>,
  made: Made,
  allowed: ((x: number, y: number) => boolean) | undefined,
  calm: number,
  start?: Point,
  spacing = 2,
): boolean {
  const w = b.width;
  const a = start ?? nearestTo(from, target);
  const c = to ? nearestTo(to, a) : target;
  const length = Math.hypot(c.x - a.x, c.y - a.y);
  if (length < 2) return false;
  const nx = -(c.y - a.y) / length;
  const ny = (c.x - a.x) / length;
  const bend = t.bend * (1 - calm * 0.7);
  // Two pushes, often to opposite sides, for an S-bend.
  const p1 = b.random.next() * 2 - 1;
  const p2 = b.random.chance(0.6) ? -Math.sign(p1) * b.random.next() : b.random.next() * 2 - 1;
  const c1 = { x: a.x + (c.x - a.x) / 3 + nx * p1 * length * bend * 1.5, y: a.y + (c.y - a.y) / 3 + ny * p1 * length * bend * 1.5 };
  const c2 = { x: a.x + ((c.x - a.x) * 2) / 3 + nx * p2 * length * bend * 1.5, y: a.y + ((c.y - a.y) * 2) / 3 + ny * p2 * length * bend * 1.5 };
  const steps = Math.ceil(length * 6);
  const cut = new Map<number, Point>();
  let width = b.random.pick(t.tunnelWidths);
  let next = between(b.random, t.stretch);
  let travelled = 0;
  let last: Point | null = null;
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const u = 1 - s;
    const x = u * u * u * a.x + 3 * u * u * s * c1.x + 3 * u * s * s * c2.x + s * s * s * c.x;
    const y = u * u * u * a.y + 3 * u * u * s * c1.y + 3 * u * s * s * c2.y + s * s * s * c.y;
    const cell = { x: Math.round(x), y: Math.round(y) };
    if (last && (cell.x !== last.x || cell.y !== last.y)) {
      travelled++;
      // A step corner to corner gets a square beside it, so the way is never pinched.
      if (cell.x !== last.x && cell.y !== last.y) cut.set(last.y * w + cell.x, { x: cell.x, y: last.y });
      if (travelled >= next) {
        width = b.random.pick(t.tunnelWidths);
        next = travelled + between(b.random, t.stretch);
      }
    }
    last = cell;
    cut.set(cell.y * w + cell.x, cell);
    const r = width / 2;
    if (width > 1) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const q = { x: cell.x + dx, y: cell.y + dy };
          if (Math.hypot(q.x - x, q.y - y) <= r) cut.set(q.y * w + q.x, q);
        }
      }
    }
  }
  // Check it: inside the level, through rock, and clear of everything but its two ends.
  const ends = new Set<number>([...from, ...(to ?? [])].map((p) => p.y * w + p.x));
  const fresh: Point[] = [];
  for (const [k, p] of cut) {
    if (ends.has(k)) continue;
    if (p.x < 2 || p.y < 2 || p.x > b.width - 3 || p.y > b.height - 3) return false;
    if (allowed && !allowed(p.x, p.y)) return false;
    if (b.ground(p.x, p.y) !== 'rock') return false;
    fresh.push(p);
  }
  for (const p of fresh) {
    for (let dy = -spacing; dy <= spacing; dy++) {
      for (let dx = -spacing; dx <= spacing; dx++) {
        const k = (p.y + dy) * w + p.x + dx;
        if (cut.has(k) || ends.has(k)) continue;
        if (isOpenAt(b, p.x + dx, p.y + dy)) return false;
      }
    }
  }
  if (fresh.length === 0) return false;
  for (const p of fresh) b.set(p.x, p.y, 'corridor', made, false);
  return true;
}

/** The square of a place nearest a point. */
function nearestTo(place: readonly Point[], p: Point): Point {
  return place.reduce((best, q) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? q : best), place[0] ?? p);
}

/** Whether a pillar may stand here: floor all round it, and no pillar near. */
function roomFor(b: LevelBuilder, p: Point): boolean {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (b.ground(p.x + dx, p.y + dy) !== 'floor') return false;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (b.ground(p.x + dx, p.y + dy) === 'pillar') return false;
  return true;
}

/** The square nearest the middle of a place. */
export function middle(place: readonly Point[]): Point {
  const cx = place.reduce((s, p) => s + p.x, 0) / Math.max(1, place.length);
  const cy = place.reduce((s, p) => s + p.y, 0) / Math.max(1, place.length);
  return place.reduce((best, p) => (Math.hypot(p.x - cx, p.y - cy) < Math.hypot(best.x - cx, best.y - cy) ? p : best), place[0] ?? { x: Math.round(cx), y: Math.round(cy) });
}

/**
 * A rounded cave filling roughly a rectangle: two or three overlapping
 * ovals with a ragged edge, so no two caves are alike. Returns its floor.
 */
export function blob(b: LevelBuilder, rect: { x: number; y: number; width: number; height: number }, made: Made): Point[] {
  const parts = b.random.int(2, 3);
  const ovals = Array.from({ length: parts }, (_, i) => {
    const rx = (rect.width / 2) * (i === 0 ? 1 : 0.55 + b.random.next() * 0.3);
    const ry = (rect.height / 2) * (i === 0 ? 0.85 : 0.6 + b.random.next() * 0.35);
    const cx = rect.x + (rect.width - 1) / 2 + (i === 0 ? 0 : (b.random.next() - 0.5) * (rect.width - 2 * rx + 2));
    const cy = rect.y + (rect.height - 1) / 2 + (i === 0 ? 0 : (b.random.next() - 0.5) * (rect.height - 2 * ry + 2));
    return { cx, cy, rx, ry };
  });
  const squares: Point[] = [];
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      if (!b.interior(x, y)) continue;
      const inside = ovals.some((o) => ((x - o.cx) / o.rx) ** 2 + ((y - o.cy) / o.ry) ** 2 <= 1 + (b.random.next() - 0.5) * 0.3);
      if (inside) squares.push({ x, y });
    }
  }
  // Keep the largest joined part, so a cave is one space.
  const keys = new Set(squares.map((p) => p.y * b.width + p.x));
  let best: Point[] = [];
  const done = new Set<number>();
  for (const p of squares) {
    const k0 = p.y * b.width + p.x;
    if (done.has(k0)) continue;
    const part: Point[] = [p];
    done.add(k0);
    for (let i = 0; i < part.length; i++) {
      const q = part[i]!;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const k = (q.y + dy) * b.width + q.x + dx;
        if (keys.has(k) && !done.has(k)) {
          done.add(k);
          part.push({ x: q.x + dx, y: q.y + dy });
        }
      }
    }
    if (part.length > best.length) best = part;
  }
  for (const p of best) b.set(p.x, p.y, 'floor', made, false);
  return best;
}

/**
 * Make a tunnel wider in stretches: each stretch is one, two or three
 * squares wide, so the tunnel swells and narrows as it goes. Only rock is
 * cut, and never right beside other open ground.
 */
export function widen(b: LevelBuilder, path: readonly Point[], t: Pick<CaveTuning, 'tunnelWidths' | 'stretch'>, made: Made): void {
  const own = new Set(path.map((p) => p.y * b.width + p.x));
  let width = b.random.pick(t.tunnelWidths);
  let left = between(b.random, t.stretch);
  const added: Point[] = [];
  for (const p of path) {
    if (left-- <= 0) {
      width = b.random.pick(t.tunnelWidths);
      left = between(b.random, t.stretch);
    }
    if (width <= 1) continue;
    const lo = width === 3 ? -1 : 0;
    const hi = width === 3 ? 1 : 1;
    for (let dy = lo; dy <= hi; dy++) {
      for (let dx = lo; dx <= hi; dx++) {
        const x = p.x + dx;
        const y = p.y + dy;
        if (x < 2 || y < 2 || x > b.width - 3 || y > b.height - 3 || b.ground(x, y) !== 'rock') continue;
        added.push({ x, y });
      }
    }
  }
  for (const q of added) {
    // Keep a square of rock between the widened tunnel and anything that is not this tunnel's own.
    let crowded = false;
    for (let dy = -1; dy <= 1 && !crowded; dy++) {
      for (let dx = -1; dx <= 1 && !crowded; dx++) {
        const x = q.x + dx;
        const y = q.y + dy;
        const k = y * b.width + x;
        const g = b.ground(x, y);
        if (g !== 'rock' && g !== 'wall' && !own.has(k) && !added.some((a) => a.x === x && a.y === y)) {
          // Touching the caves at its ends is fine: they are open anyway.
          if (g !== 'floor' && g !== 'corridor') crowded = true;
          else if (!near(path[0], x, y) && !near(path[path.length - 1], x, y)) crowded = true;
        }
      }
    }
    if (!crowded) b.set(q.x, q.y, 'corridor', made, false);
  }
}

function near(p: Point | undefined, x: number, y: number): boolean {
  return !!p && Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= 3;
}
