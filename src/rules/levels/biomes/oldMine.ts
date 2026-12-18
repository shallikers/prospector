import TUNING from '../../../data/levels/old-mine.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between, centreOf, type LevelId, type Rect } from '../level';
import { cut, doorwaysOf, drift, squaresOf, walkDistance, type CutOptions } from './oldMine/digging';
import { layRails, runOn } from './oldMine/rails';

/**
 * The Old Mine, levels 1 to 4: the gnomes' shoddy workings, laid out like
 * Hack. A few small chambers lie far apart in a big block of rock, with a
 * small built mine office and perhaps a store. Long single-width passages
 * wind between them, with dead-end side passages, dead-end drifts and a
 * dead-end chamber or two. A rail line with a mine cart runs through part
 * of the mine. More of the workings are dark on each level down.
 *
 * Variants: plain workings; a cave-in, with rubble to dig through and a
 * wrecked cart on the line; a shaft level, with old shafts as extra
 * chasms; flooded workings, with shallow water. Any of them may have an
 * odd sealed vault, reached only by digging.
 */
export const generator: BiomeGenerator = {
  biome: 'old-mine',
  variants: ['plain workings', 'cave-in', 'shaft level', 'flooded workings'],
  build(level: LevelId, variant: string, seed: number): LevelBuilder {
    const depth = typeof level === 'number' ? level : 1;
    const levels = biomeFor(depth).levels;
    const width = Math.round(along(TUNING.width, depth, levels));
    const height = Math.round(along(TUNING.height, depth, levels));
    const b = new LevelBuilder(width, height, seed);
    const dark = along(TUNING.darkChamberChance, depth, levels);

    const workings: Working[] = [];
    layWorkings(b, workings, dark);
    const tree = new Map<Working, Set<Working>>(workings.map((w) => [w, new Set<Working>()]));
    const rail = railLine(b, workings, tree);
    joinAll(b, workings, tree);
    const loops = addLoops(b, workings, tree);
    const sideRooms = addDeadEndRooms(b, workings, dark);
    const blind = addBlindPassages(b);
    const crosscuts = addCrosscuts(b);
    const drifts = addDrifts(b, workings);
    b.connect({ wander: 0.2 });
    b.placeStairs();

    const railKeys = rail ? layTrack(b, rail, variant === 'cave-in') : new Set<number>();
    if (variant === 'cave-in') caveIn(b, workings, railKeys);
    if (variant === 'shaft level') shafts(b, workings, railKeys);
    if (variant === 'flooded workings') flood(b, workings);
    dress(b, workings, railKeys);
    if (b.random.chance(TUNING.vaultChance)) sealedVault(b);

    const chambers = workings.filter((w) => !w.built).length;
    const built = workings.filter((w) => w.built).length;
    b.notes.push(
      `The Old Mine, ${variant}: ${chambers} small dug chambers and ${built} small built room${built === 1 ? '' : 's'}, far apart in the rock. About ${Math.round(dark * 100)}% of them are dark.`,
      `Long, narrow passages wind between them. There ${loops === 1 ? 'is 1 way' : `are ${loops} ways`} round, ${sideRooms} dead-end chamber${sideRooms === 1 ? '' : 's'}, ${blind} dead-end passage${blind === 1 ? '' : 's'} and ${drifts} short drift${drifts === 1 ? '' : 's'}.`,
    );
    if (crosscuts > 0) b.notes.push(`${crosscuts === 1 ? 'A short crosscut joins' : `${crosscuts} short crosscuts join`} two passages.`);
    if (workings.some((w) => w.kind === 'pocket')) b.notes.push('The miners broke into a small natural cave.');
    return b;
  },
};

type Kind = 'chamber' | 'office' | 'store' | 'pocket' | 'side';

interface Working {
  /** The floor's bounding rectangle. */
  readonly rect: Rect;
  readonly kind: Kind;
  readonly lit: boolean;
  readonly built: boolean;
  /** The floor squares. */
  readonly squares: Point[];
}

/** A rail line: the squares it runs along, in order, from one end chamber to the other. */
interface Rail {
  readonly line: Point[];
}

const cutting = (extra: Partial<CutOptions> = {}): CutOptions => ({
  bend: TUNING.bendCost,
  beside: TUNING.besideCost,
  near: TUNING.nearCost,
  wander: TUNING.wander,
  cross: 4,
  margin: TUNING.edgeMargin,
  crossable: new Set(['corridor']),
  ...extra,
});

/**
 * The workings, spread out by a rough grid of cells, one to a cell, as Hack
 * spreads its rooms: the mine office and store first, perhaps a natural
 * cave, then dug chambers. Some cells stay empty rock.
 */
function layWorkings(b: LevelBuilder, workings: Working[], dark: number): void {
  const columns = Math.max(3, Math.floor((b.width - 2) / TUNING.cellWidth));
  const rows = Math.max(2, Math.floor((b.height - 2) / TUNING.cellHeight));
  const cellWidth = (b.width - 2) / columns;
  const cellHeight = (b.height - 2) / rows;
  const cells = spreadOrder(b, columns, rows);
  const kinds: Kind[] = [];
  const built = between(b.random, TUNING.builtRooms);
  for (let i = 0; i < built; i++) kinds.push(i === 0 ? 'office' : 'store');
  if (b.random.chance(TUNING.naturalPocketChance)) kinds.push('pocket');
  const total = between(b.random, TUNING.chambers);
  while (kinds.length < total) kinds.push('chamber');
  let cell = 0;
  for (const kind of kinds) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const c = cells[cell++];
      if (c === undefined) break;
      const area = { x: 1 + (c % columns) * cellWidth, y: 1 + Math.floor(c / columns) * cellHeight, width: cellWidth, height: cellHeight };
      if (placeWorking(b, workings, kind, area, dark)) break;
    }
  }
}

/**
 * The cells in an order that spreads the workings out: each next cell is
 * the one farthest from those already taken, so no wide band is left empty.
 */
function spreadOrder(b: LevelBuilder, columns: number, rows: number): number[] {
  const left = b.random.shuffle([...Array(columns * rows).keys()]);
  const order: number[] = [];
  const far = (c: number): number => Math.min(...order.map((o) => Math.abs((o % columns) - (c % columns)) + Math.abs(Math.floor(o / columns) - Math.floor(c / columns))));
  while (left.length > 0) {
    let best = 0;
    if (order.length > 0) {
      let most = -1;
      left.forEach((c, i) => {
        const d = far(c) + b.random.next() * 0.9;
        if (d > most) {
          most = d;
          best = i;
        }
      });
    }
    order.push(...left.splice(best, 1));
  }
  return order;
}

function sizeFor(b: LevelBuilder, kind: Kind): { width: number; height: number } {
  if (kind === 'pocket') return { width: TUNING.naturalPocketSize[0] ?? 7, height: TUNING.naturalPocketSize[1] ?? 5 };
  if (kind === 'office' || kind === 'store') return { width: between(b.random, TUNING.builtRoomWidth), height: between(b.random, TUNING.builtRoomHeight) };
  if (kind === 'side') return { width: between(b.random, TUNING.deadEndRoomWidth), height: between(b.random, TUNING.deadEndRoomHeight) };
  return { width: between(b.random, TUNING.chamberWidth), height: between(b.random, TUNING.chamberHeight) };
}

/** Cut one working at a free spot in an area. Returns it, or null when there was no room. */
function placeWorking(b: LevelBuilder, workings: Working[], kind: Kind, area: Rect, dark: number, margin = 2): Working | null {
  const built = kind === 'office' || kind === 'store';
  for (let tries = 0; tries < 25; tries++) {
    const size = sizeFor(b, kind);
    const left = Math.max(2, Math.floor(area.x));
    const top = Math.max(2, Math.floor(area.y));
    const right = Math.min(b.width - 3 - size.width, Math.floor(area.x + area.width) - size.width);
    const bottom = Math.min(b.height - 3 - size.height, Math.floor(area.y + area.height) - size.height);
    if (right < left || bottom < top) continue;
    const rect = { x: b.random.int(left, right), y: b.random.int(top, bottom), ...size };
    const outer = built ? { x: rect.x - 1, y: rect.y - 1, width: rect.width + 2, height: rect.height + 2 } : rect;
    if (!b.isClear(outer, margin)) continue;
    // The office and the store are kept lit; the miners work by lamplight.
    const lit = built || !b.random.chance(dark);
    let working: Working;
    if (built) {
      b.room(rect, lit);
      working = { rect, kind, lit, built, squares: squaresOf(rect) };
    } else if (kind === 'pocket') {
      const squares = cavePocket(b, rect, lit);
      if (squares.length === 0) continue;
      working = { rect, kind, lit, built, squares };
    } else {
      b.fill(rect, 'floor', 'dug', lit);
      working = { rect, kind, lit, built, squares: squaresOf(rect) };
    }
    workings.push(working);
    return working;
  }
  return null;
}

/** A small natural cave grown in a rectangle: only its largest part is kept. */
function cavePocket(b: LevelBuilder, rect: Rect, lit: boolean): Point[] {
  b.caves(rect, 0.62, 3, 'natural', lit);
  const inside = new Set(squaresOf(rect).filter((p) => b.ground(p.x, p.y) === 'floor').map((p) => p.y * b.width + p.x));
  let best: Point[] = [];
  const seen = new Set<number>();
  for (const k of inside) {
    if (seen.has(k)) continue;
    const part: Point[] = [];
    const queue = [k];
    seen.add(k);
    while (queue.length > 0) {
      const here = queue.pop()!;
      const p = { x: here % b.width, y: Math.floor(here / b.width) };
      part.push(p);
      for (const n of [here + 1, here - 1, here + b.width, here - b.width]) {
        if (inside.has(n) && !seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    if (part.length > best.length) best = part;
  }
  const keep = new Set(best.map((p) => p.y * b.width + p.x));
  for (const k of inside) if (!keep.has(k) || best.length < 8) b.set(k % b.width, Math.floor(k / b.width), 'rock', 'natural', false);
  return best.length < 8 ? [] : best;
}

function distance(a: Working, c: Working): number {
  const p = centreOf(a.rect);
  const q = centreOf(c.rect);
  return Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
}

/**
 * Turning points for a winding passage between two points: spaced along the
 * straight line between them, each pushed off to one side by a random
 * swing, so the passage zigzags. Only points in solid rock are kept.
 */
function bendsBetween(b: LevelBuilder, p: Point, q: Point): Point[] {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const length = Math.abs(dx) + Math.abs(dy);
  const count = Math.min(TUNING.mostBends, Math.floor(length / TUNING.bendEvery));
  const out: Point[] = [];
  // The swing goes across the main way of travel.
  const across = Math.abs(dx) >= Math.abs(dy) ? { x: 0, y: 1 } : { x: 1, y: 0 };
  let side = b.random.chance(0.5) ? 1 : -1;
  for (let i = 1; i <= count; i++) {
    const t = i / (count + 1);
    const swing = between(b.random, TUNING.bendSwing) * side;
    side = b.random.chance(0.75) ? -side : side;
    const x = Math.round(p.x + dx * t + across.x * swing);
    const y = Math.round(p.y + dy * t + across.y * swing);
    const bend = { x: Math.min(b.width - 3, Math.max(2, x)), y: Math.min(b.height - 3, Math.max(2, y)) };
    if (b.isClear({ x: bend.x, y: bend.y, width: 1, height: 1 }, 2)) out.push(bend);
  }
  return out;
}

/**
 * Dig a winding passage between two sets of squares, through the turning
 * points between them. Falls back to a plain cut if a leg cannot be dug.
 * Returns the squares it opened, or null when it found no way.
 */
function windingCut(b: LevelBuilder, from: readonly Point[], to: readonly Point[], options: CutOptions): Point[] | null {
  const p = from[Math.floor(from.length / 2)] ?? from[0];
  const q = to[Math.floor(to.length / 2)] ?? to[0];
  if (!p || !q) return null;
  const opened: Point[] = [];
  let start: readonly Point[] = from;
  for (const bend of bendsBetween(b, p, q)) {
    if (b.ground(bend.x, bend.y) !== 'rock') continue;
    const leg = cut(b, start, [bend], options);
    if (!leg) break;
    b.set(bend.x, bend.y, 'corridor', 'dug', false);
    opened.push(...leg, bend);
    start = [bend];
  }
  const last = cut(b, start, to, options) ?? (start !== from ? cut(b, from, to, options) : null);
  return last ? [...opened, ...last] : null;
}

/** Whether any of these squares is part of a two-by-two block of open ground: a passage that has run against another. */
function widens(b: LevelBuilder, squares: readonly Point[]): boolean {
  const open = (x: number, y: number): boolean => b.ground(x, y) !== 'rock' && b.ground(x, y) !== 'wall';
  return squares.some((p) =>
    [
      [0, 0],
      [-1, 0],
      [0, -1],
      [-1, -1],
    ].some(([dx = 0, dy = 0]) => open(p.x + dx, p.y + dy) && open(p.x + dx + 1, p.y + dy) && open(p.x + dx, p.y + dy + 1) && open(p.x + dx + 1, p.y + dy + 1)),
  );
}

/**
 * An optional passage, such as a dead end: dug only if it keeps rock on
 * both sides all along. Returns its squares, or null, leaving the rock as
 * it was, when it found no way or ran against open ground.
 */
function optionalCut(b: LevelBuilder, from: readonly Point[], to: readonly Point[], keep: readonly Point[] = []): Point[] | null {
  const dug = windingCut(b, from, to, cutting({ cross: Infinity }));
  if (!dug) return null;
  for (const p of keep) b.set(p.x, p.y, 'corridor', 'dug', false);
  if (!widens(b, [...dug, ...keep])) return dug;
  for (const p of [...dug, ...keep]) b.set(p.x, p.y, 'rock', 'natural', false);
  return null;
}

/** Dig a passage between two workings, through doors where they are built. */
function join(b: LevelBuilder, a: Working, c: Working): boolean {
  const doorways = new Set<number>();
  for (const w of [a, c]) if (w.built) for (const k of doorwaysOf(b, w.rect)) doorways.add(k);
  return windingCut(b, a.squares, c.squares, cutting({ doorways })) !== null;
}

function link(tree: Map<Working, Set<Working>>, p: Working, q: Working): void {
  tree.get(p)?.add(q);
  tree.get(q)?.add(p);
}

/**
 * The rail line: a haulage drift with few bends between two dug chambers
 * far apart across the mine. Returns the line, from one chamber's far end
 * to the other's, or null when no two chambers suit.
 */
function railLine(b: LevelBuilder, workings: Working[], tree: Map<Working, Set<Working>>): Rail | null {
  if (!b.random.chance(TUNING.railChance)) return null;
  const dug = workings.filter((w) => w.kind === 'chamber');
  const reach = b.width * (TUNING.railLength[1] ?? 0.7);
  const least = b.width * (TUNING.railLength[0] ?? 0.4);
  const pairs: [Working, Working, number][] = [];
  for (let i = 0; i < dug.length; i++) {
    for (let j = i + 1; j < dug.length; j++) {
      const d = Math.abs(centreOf(dug[i]!.rect).x - centreOf(dug[j]!.rect).x);
      if (d <= reach) pairs.push([dug[i]!, dug[j]!, d]);
    }
  }
  // Pairs far enough apart first, in a random order; then the rest, farthest first.
  const order = b.random.shuffle(pairs).sort((p, q) => (p[2] >= least ? least : p[2]) - (q[2] >= least ? least : q[2])).reverse();
  for (const [p, q] of order) {
    const path = cut(b, p.squares, q.squares, cutting({ bend: TUNING.railBendCost, wander: 0.3, cross: Infinity }));
    if (!path || path.length < 4) continue;
    link(tree, p, q);
    // The cut runs from q back to p; turn it round and carry it on into both chambers.
    const line = path.reverse();
    const intoQ = runOn(b, line, 4);
    const intoP = runOn(b, [...line].reverse(), 4).reverse();
    return { line: [...intoP, ...line, ...intoQ] };
  }
  return null;
}

/**
 * Lay the track along the rail line, then put a cart at one end; on a
 * cave-in the cart is wrecked part way along, under a fall of rubble.
 * Returns the squares with track.
 */
function layTrack(b: LevelBuilder, rail: Rail, wrecked: boolean): Set<number> {
  const laid = layRails(b, rail.line);
  const free = (p: Point): boolean => {
    const g = b.ground(p.x, p.y);
    return g === 'corridor' || g === 'floor';
  };
  const line = rail.line.filter(free);
  const end = b.random.chance(0.5) ? line[0] : line[line.length - 1];
  if (wrecked) {
    const at = line[Math.floor(line.length * b.random.range(0.35, 0.65))];
    if (at) {
      b.feature('broken-cart', at.x, at.y, false);
      const i = rail.line.indexOf(at);
      for (const n of [rail.line[i + 1], rail.line[i + 2]]) if (n && free(n)) b.setIfSafe(n.x, n.y, 'rubble');
      b.notes.push('A rail line runs through part of the mine. A cart lies wrecked on it under a fall of rock.');
    }
    if (end) b.feature('mine-cart', end.x, end.y, false);
  } else {
    if (end) b.feature('mine-cart', end.x, end.y, false);
    const second = b.random.chance(TUNING.secondCartChance) ? line[Math.floor(line.length * b.random.range(0.3, 0.7))] : undefined;
    if (second && second !== end) b.feature('mine-cart', second.x, second.y, false);
    b.notes.push(`A rail line runs through part of the mine, with ${second ? 'two carts' : 'a cart'} on the track.`);
  }
  return laid;
}

/** The main ways: each working joined to its nearest neighbour in the network, as a tree. */
function joinAll(b: LevelBuilder, workings: readonly Working[], tree: Map<Working, Set<Working>>): void {
  const joined = new Set<Working>();
  const first = workings.find((w) => (tree.get(w)?.size ?? 0) > 0) ?? workings[0];
  if (!first) return;
  joined.add(first);
  for (const q of tree.get(first) ?? []) joined.add(q);
  while (joined.size < workings.length) {
    let best: [Working, Working] | null = null;
    let bestDistance = Infinity;
    for (const p of joined) {
      for (const q of workings) {
        if (joined.has(q)) continue;
        const d = distance(p, q);
        if (d < bestDistance) {
          bestDistance = d;
          best = [p, q];
        }
      }
    }
    if (!best) break;
    joined.add(best[1]);
    if (join(b, best[0], best[1])) link(tree, best[0], best[1]);
  }
}

/** Hops between two workings along the tree. */
function hops(tree: Map<Working, Set<Working>>, from: Working, to: Working): number {
  const seen = new Map<Working, number>([[from, 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i]!;
    for (const n of tree.get(here) ?? []) {
      if (seen.has(n)) continue;
      seen.set(n, (seen.get(here) ?? 0) + 1);
      queue.push(n);
    }
  }
  return seen.get(to) ?? Infinity;
}

/** Extra passages between workings that are near in the rock but far apart along the tree, so there are ways round. */
function addLoops(b: LevelBuilder, workings: readonly Working[], tree: Map<Working, Set<Working>>): number {
  const wanted = between(b.random, TUNING.loops);
  const pairs: [Working, Working, number][] = [];
  for (let i = 0; i < workings.length; i++) {
    for (let j = i + 1; j < workings.length; j++) {
      const p = workings[i]!;
      const q = workings[j]!;
      if (distance(p, q) > TUNING.loopReach) continue;
      const h = hops(tree, p, q);
      if (h >= 2) pairs.push([p, q, h]);
    }
  }
  // Prefer the pairs that make the longest round trips.
  const order = b.random.shuffle(pairs).sort((p, q) => Math.min(q[2], 6) - Math.min(p[2], 6));
  let made = 0;
  for (const [p, q] of order) {
    if (made >= wanted) break;
    if (join(b, p, q)) {
      made++;
      link(tree, p, q);
    }
  }
  return made;
}

function corridors(b: LevelBuilder): Point[] {
  const out: Point[] = [];
  for (let y = 1; y < b.height - 1; y++) for (let x = 1; x < b.width - 1; x++) if (b.ground(x, y) === 'corridor') out.push({ x, y });
  return out;
}

/**
 * Dead-end chambers: small workings in empty rock, each reached by one
 * winding passage off the nearest passage, and no other way.
 */
function addDeadEndRooms(b: LevelBuilder, workings: Working[], dark: number): number {
  const wanted = between(b.random, TUNING.deadEndRooms);
  let made = 0;
  for (let tries = 0; tries < 30 && made < wanted; tries++) {
    const area = { x: 2, y: 2, width: b.width - 4, height: b.height - 4 };
    const before = workings.length;
    const room = placeWorking(b, workings, 'side', area, dark, 3);
    if (!room) continue;
    const c = centreOf(room.rect);
    const near = corridors(b).filter((p) => {
      const d = Math.abs(p.x - c.x) + Math.abs(p.y - c.y);
      return d >= TUNING.deadEndRoomReach[0]! && d <= TUNING.deadEndRoomReach[1]!;
    });
    if (near.length > 0 && optionalCut(b, room.squares, near)) {
      made++;
      continue;
    }
    // No way to it: fill it back in.
    for (const p of room.squares) b.set(p.x, p.y, 'rock', 'natural', false);
    workings.length = before;
  }
  return made;
}

/**
 * Dead-end passages: long winding passages off the network that lead into
 * the rock and stop. A good place for a find.
 */
function addBlindPassages(b: LevelBuilder): number {
  const wanted = between(b.random, TUNING.blindPassages);
  let made = 0;
  for (let tries = 0; tries < 80 && made < wanted; tries++) {
    const list = corridors(b);
    if (list.length === 0) break;
    const start = b.random.pick(list);
    const length = between(b.random, TUNING.blindLength);
    const angle = b.random.next() * Math.PI * 2;
    const end = { x: Math.round(start.x + Math.cos(angle) * length), y: Math.round(start.y + Math.sin(angle) * length * 0.6) };
    if (!b.isClear({ x: end.x, y: end.y, width: 1, height: 1 }, 2)) continue;
    if (!optionalCut(b, [start], [end], [end])) continue;
    made++;
    if (b.random.chance(TUNING.driftFindChance)) b.items.push({ id: b.random.pick(TUNING.driftFinds), x: end.x, y: end.y });
    else if (b.random.chance(0.5)) b.feature('ore-seam', end.x, end.y, false);
  }
  return made;
}

/** Short crosscuts between two passages that are close in the rock but a long walk apart. */
function addCrosscuts(b: LevelBuilder): number {
  const wanted = between(b.random, TUNING.crosscuts);
  let made = 0;
  for (let tries = 0; tries < 300 && made < wanted; tries++) {
    const list = corridors(b);
    if (list.length < 2) break;
    const p = b.random.pick(list);
    const near = list.filter((q) => {
      const d = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
      return d >= 4 && d <= TUNING.crosscutReach;
    });
    if (near.length === 0) continue;
    const q = b.random.pick(near);
    const d = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
    if (walkDistance(b, p, q) < d * 3 + 8) continue;
    if (cut(b, [p], [q], cutting({ cross: Infinity, longest: TUNING.crosscutReach + 2 }))) made++;
  }
  return made;
}

/** Dead-end side drifts off the passages, and adits off the chambers: good places for a find. */
function addDrifts(b: LevelBuilder, workings: readonly Working[]): number {
  const wanted = between(b.random, TUNING.drifts);
  let made = 0;
  const ways: Point[] = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];
  for (let tries = 0; tries < 200 && made < wanted; tries++) {
    let start: Point;
    if (b.random.chance(0.35)) {
      const dug = workings.filter((w) => !w.built && w.kind !== 'pocket');
      if (dug.length === 0) continue;
      start = b.random.pick(b.random.pick(dug).squares);
    } else {
      const list = corridors(b);
      if (list.length === 0) break;
      start = b.random.pick(list);
    }
    const end = drift(b, start, b.random.pick(ways), between(b.random, TUNING.driftLength), 3);
    if (!end) continue;
    made++;
    if (b.random.chance(TUNING.driftFindChance)) b.items.push({ id: b.random.pick(TUNING.driftFinds), x: end.x, y: end.y });
    else if (b.random.chance(0.5)) b.feature('ore-seam', end.x, end.y, false);
  }
  return made;
}

/** Part of the mine has fallen in: rubble in some workings and passages, never blocking the only way. */
function caveIn(b: LevelBuilder, workings: readonly Working[], rails: ReadonlySet<number>): void {
  const dug = workings.filter((w) => !w.built);
  const targets = b.random.shuffle(dug).slice(0, Math.max(1, Math.floor(dug.length / 2)));
  for (const w of targets) {
    const centre = b.random.pick(w.squares);
    for (let n = between(b.random, TUNING.rubblePerRoom); n > 0; n--) {
      const x = centre.x + b.random.int(-2, 2);
      const y = centre.y + b.random.int(-1, 1);
      if (b.ground(x, y) === 'floor' && !rails.has(y * b.width + x)) b.setIfSafe(x, y, 'rubble');
    }
  }
  // Falls in the passages too: a short run of rubble here and there.
  const list = corridors(b).filter((p) => !rails.has(p.y * b.width + p.x));
  for (let n = Math.max(2, Math.floor(list.length / 40)); n > 0 && list.length > 0; n--) {
    const p = b.random.pick(list);
    b.setIfSafe(p.x, p.y, 'rubble');
  }
  b.notes.push('A cave-in: rubble lies across chambers and passages. Dig through it, or go round.');
}

/** Old shafts: chasms in some chambers, an extra way down, with a ladder by one. */
function shafts(b: LevelBuilder, workings: readonly Working[], rails: ReadonlySet<number>): void {
  const count = between(b.random, TUNING.shafts);
  const big = workings.filter((w) => !w.built && w.kind !== 'pocket' && w.rect.width >= 4 && w.rect.height >= 3);
  let ladder = false;
  for (const w of b.random.shuffle(big).slice(0, count)) {
    const x = w.rect.x + b.random.int(1, w.rect.width - 3);
    const y = w.rect.y + b.random.int(0, w.rect.height - 2);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      if (b.ground(x + dx, y + dy) === 'floor' && !rails.has((y + dy) * b.width + x + dx)) b.setIfSafe(x + dx, y + dy, 'chasm');
    }
    if (!ladder && b.ground(x - 1, y) === 'floor' && b.feature('mine-ladder', x - 1, y, false)) ladder = true;
  }
  b.notes.push('A shaft level: old shafts drop to the level below.');
}

/**
 * Flooded workings: water has gathered in the low places. A few pools of
 * shallow water, each spreading from one low square along the floor and
 * passages, so the water lies in whole runs rather than odd squares. You can
 * wade through it.
 */
function flood(b: LevelBuilder, workings: readonly Working[]): void {
  const wet = (x: number, y: number): boolean => {
    const g = b.ground(x, y);
    return g === 'floor' || g === 'corridor';
  };
  const lows = [...corridors(b), ...workings.filter((w) => !w.built).flatMap((w) => w.squares)].filter((p) => wet(p.x, p.y));
  const pools = between(b.random, TUNING.floodPools);
  for (let n = 0; n < pools && lows.length > 0; n++) {
    const start = b.random.pick(lows);
    const size = between(b.random, TUNING.floodPoolSize);
    const queue = [start];
    const seen = new Set<number>([start.y * b.width + start.x]);
    let filled = 0;
    while (queue.length > 0 && filled < size) {
      const p = queue.shift()!;
      if (!wet(p.x, p.y)) continue;
      b.set(p.x, p.y, 'shallowWater');
      filled++;
      for (const [dx, dy] of b.random.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]] as const)) {
        const q = { x: p.x + dx, y: p.y + dy };
        const k = q.y * b.width + q.x;
        if (!seen.has(k) && wet(q.x, q.y)) {
          seen.add(k);
          queue.push(q);
        }
      }
    }
  }
  b.notes.push('Flooded workings: shallow water lies in pools along some passages and chambers. You can wade through it, but it slows you down.');
}

/** Scenery: lamps in lit workings, the office's ledger, the store's crates and barrels, props in the passages. */
function dress(b: LevelBuilder, workings: readonly Working[], rails: ReadonlySet<number>): void {
  const clear = (p: Point): boolean => !rails.has(p.y * b.width + p.x);
  for (const w of workings) {
    const { rect } = w;
    const edge = w.squares.filter((p) => (p.y === rect.y || p.y === rect.y + rect.height - 1) && clear(p));
    if (w.lit && edge.length > 0) {
      const p = b.random.pick(edge);
      b.feature('hanging-lamp', p.x, p.y, false);
    }
    const put = (ids: readonly string[], count: number): void => {
      for (const p of b.random.shuffle(edge).slice(0, count)) if (b.ground(p.x, p.y) === 'floor') b.feature(b.random.pick(ids), p.x, p.y, true);
    };
    if (w.kind === 'office') {
      const c = centreOf(rect);
      b.feature('ledger-table', c.x, c.y, true);
      put(['crate', 'notice-board'], 1);
      b.notes.push('The mine office stands in the workings, with the ledger on its table.');
    } else if (w.kind === 'store') put(['crate', 'barrel', 'leaning-tools'], b.random.int(2, 4));
    else if (w.kind !== 'pocket') {
      put(['barrel', 'crate', 'spoil-heap', 'leaning-tools'], b.random.int(0, 2));
      if (b.random.chance(0.35) && edge.length > 0) {
        const p = b.random.pick(edge);
        b.feature('ore-seam', p.x, p.y, false);
      }
    }
  }
  // Pit props along some passages, but not on the track.
  for (const p of corridors(b)) if (clear(p) && b.random.chance(0.04)) b.feature('pit-props', p.x, p.y, false);
}

/** A small sealed room with no door, holding a gem heap: reached only by digging. */
function sealedVault(b: LevelBuilder): void {
  for (let tries = 0; tries < 60; tries++) {
    const rect = { x: b.random.int(2, b.width - 6), y: b.random.int(2, b.height - 5), width: 2, height: 2 };
    if (!b.isClear(rect, 2)) continue;
    b.room(rect, false);
    b.items.push({ id: 'gem-heap', x: rect.x, y: rect.y });
    b.notes.push('A sealed vault with no door hides somewhere in the rock.');
    return;
  }
}
