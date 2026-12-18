import TUNING from '../../../data/levels/old-mine.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between, centreOf, type LevelId, type Rect } from '../level';
import { cut, doorwaysOf, drift, squaresOf, walkDistance, type CutOptions } from './oldMine/digging';

/**
 * The Old Mine, levels 1 to 4: the gnomes' shoddy workings. Small square-cut
 * chambers spread through the rock, with a small built mine office and a
 * store or two, joined by a network of straight dug passages: the main
 * ways, extra loops, crosscuts between passages, and dead-end drifts.
 * More of the workings are dark on each level down.
 *
 * Variants: plain workings; a cave-in, with rubble to dig through; a shaft
 * level, with old shafts as extra chasms; flooded workings, with shallow
 * water. Any of them may have a straight double-wide haulage way with
 * rails, and an odd sealed vault, reached only by digging.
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
    const haulage = b.random.chance(TUNING.haulageChance) ? haulageWay(b, workings, dark) : null;
    layWorkings(b, workings, dark);
    const tree = joinAll(b, workings, haulage);
    const loops = addLoops(b, workings, tree);
    const crosscuts = addCrosscuts(b);
    const drifts = addDrifts(b, workings);
    b.connect({ wander: 0.2 });
    b.placeStairs();

    if (variant === 'cave-in') caveIn(b, workings);
    if (variant === 'shaft level') shafts(b, workings);
    if (variant === 'flooded workings') flood(b, workings);
    dress(b, workings);
    if (b.random.chance(TUNING.vaultChance)) sealedVault(b);

    const chambers = workings.filter((w) => !w.built && w.kind !== 'junction').length;
    const built = workings.filter((w) => w.built).length;
    b.notes.push(
      `The Old Mine, ${variant}: ${chambers} dug chambers and ${built} small built room${built === 1 ? '' : 's'}, about ${Math.round(dark * 100)}% of them dark.`,
      `Straight dug passages join them, with ${loops} extra loop${loops === 1 ? '' : 's'}, ${crosscuts} crosscut${crosscuts === 1 ? '' : 's'} and ${drifts} dead-end drift${drifts === 1 ? '' : 's'}.`,
    );
    if (workings.some((w) => w.kind === 'pocket')) b.notes.push('The miners broke into a small natural cave.');
    return b;
  },
};

type Kind = 'chamber' | 'office' | 'store' | 'bay' | 'pocket' | 'junction';

interface Working {
  /** The floor's bounding rectangle. */
  readonly rect: Rect;
  readonly kind: Kind;
  readonly lit: boolean;
  readonly built: boolean;
  /** The floor squares. */
  readonly squares: Point[];
}

const cutting = (extra: Partial<CutOptions> = {}): CutOptions => ({
  bend: TUNING.bendCost,
  beside: TUNING.besideCost,
  near: TUNING.nearCost,
  wander: TUNING.wander,
  cross: 4,
  crossable: new Set(['corridor']),
  ...extra,
});

/**
 * The haulage way: a straight double-wide gallery with rails, running
 * across the middle of the level between two loading bays. Returns the
 * two bays.
 */
function haulageWay(b: LevelBuilder, workings: Working[], dark: number): [Working, Working] | null {
  const length = Math.round(b.width * b.random.range(TUNING.haulageLength[0] ?? 0.55, TUNING.haulageLength[1] ?? 0.75));
  const y = b.random.int(Math.round(b.height * 0.35), Math.round(b.height * 0.6) - 1);
  const bay = 3;
  const startX = b.random.int(bay + 3, Math.max(bay + 3, b.width - bay - 4 - length));
  const endX = Math.min(b.width - bay - 4, startX + length - 1);
  for (let x = startX; x <= endX; x++) for (const row of [y, y + 1]) b.set(x, row, 'corridor', 'dug', false);
  const bays = [
    { x: startX - bay, y: y - 1, width: bay, height: 4 },
    { x: endX + 1, y: y - 1, width: bay, height: 4 },
  ].map((rect) => {
    const lit = !b.random.chance(dark);
    b.fill(rect, 'floor', 'dug', lit);
    const working: Working = { rect, kind: 'bay', lit, built: false, squares: squaresOf(rect) };
    workings.push(working);
    return working;
  });
  let cart = false;
  for (let x = startX + 1; x < endX; x += 2) {
    if (!cart && b.random.chance(0.12)) {
      b.feature('mine-cart', x, y, false, 1);
      cart = true;
    } else b.feature('rail-section', x, y, false, 1);
  }
  b.notes.push('A straight double-wide haulage way with rails runs between two loading bays.');
  return [bays[0]!, bays[1]!];
}

/**
 * The workings, spread out by a rough grid of cells, one to a cell: the
 * mine office and stores first, perhaps a natural cave, then dug chambers.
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
  for (let i = between(b.random, TUNING.chambers); i > 0; i--) kinds.push('chamber');
  for (let i = between(b.random, TUNING.junctions); i > 0; i--) kinds.push('junction');
  let cell = 0;
  for (const kind of kinds) {
    if (kind === 'junction') {
      placeJunction(b, workings);
      continue;
    }
    // Try the next free cells in turn; past the last cell, anywhere will do.
    for (let attempt = 0; attempt < 4; attempt++) {
      const c = cells[cell++];
      const area =
        c === undefined
          ? { x: 1, y: 1, width: b.width - 2, height: b.height - 2 }
          : { x: 1 + (c % columns) * cellWidth, y: 1 + Math.floor(c / columns) * cellHeight, width: cellWidth, height: cellHeight };
      if (placeWorking(b, workings, kind, area, dark)) break;
    }
  }
}

/** A crossing point in the rock, away from everything, for passages to branch from. */
function placeJunction(b: LevelBuilder, workings: Working[]): void {
  // The clear spot farthest from the workings, so the passages reach into empty rock.
  let best: Point | null = null;
  let most = -1;
  for (let tries = 0; tries < 40; tries++) {
    const p = { x: b.random.int(4, b.width - 5), y: b.random.int(3, b.height - 4) };
    if (!b.isClear({ x: p.x, y: p.y, width: 1, height: 1 }, 3)) continue;
    const near = Math.min(...workings.map((w) => Math.abs(centreOf(w.rect).x - p.x) + Math.abs(centreOf(w.rect).y - p.y)));
    if (near > most) {
      most = near;
      best = p;
    }
  }
  if (!best) return;
  b.set(best.x, best.y, 'corridor', 'dug', false);
  workings.push({ rect: { x: best.x, y: best.y, width: 1, height: 1 }, kind: 'junction', lit: false, built: false, squares: [best] });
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

function placeWorking(b: LevelBuilder, workings: Working[], kind: Kind, area: Rect, dark: number): boolean {
  const built = kind === 'office' || kind === 'store';
  for (let tries = 0; tries < 25; tries++) {
    const size =
      kind === 'pocket'
        ? { width: TUNING.naturalPocketSize[0] ?? 7, height: TUNING.naturalPocketSize[1] ?? 5 }
        : built
          ? { width: between(b.random, TUNING.builtRoomWidth), height: between(b.random, TUNING.builtRoomHeight) }
          : { width: between(b.random, TUNING.chamberWidth), height: between(b.random, TUNING.chamberHeight) };
    const left = Math.max(2, Math.floor(area.x));
    const top = Math.max(2, Math.floor(area.y));
    const right = Math.min(b.width - 3 - size.width, Math.floor(area.x + area.width) - size.width);
    const bottom = Math.min(b.height - 3 - size.height, Math.floor(area.y + area.height) - size.height);
    if (right < left || bottom < top) continue;
    const rect = { x: b.random.int(left, right), y: b.random.int(top, bottom), ...size };
    const outer = built ? { x: rect.x - 1, y: rect.y - 1, width: rect.width + 2, height: rect.height + 2 } : rect;
    if (!b.isClear(outer, 2)) continue;
    // The office and the stores are kept lit; the miners work by lamplight.
    const lit = built || !b.random.chance(dark);
    if (built) {
      b.room(rect, lit);
      workings.push({ rect, kind, lit, built, squares: squaresOf(rect) });
      return true;
    }
    if (kind === 'pocket') {
      const squares = cavePocket(b, rect, lit);
      if (squares.length === 0) continue;
      workings.push({ rect, kind, lit, built, squares });
      return true;
    }
    b.fill(rect, 'floor', 'dug', lit);
    workings.push({ rect, kind, lit, built, squares: squaresOf(rect) });
    return true;
  }
  return false;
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

/** Dig a passage between two workings, through doors where they are built. */
function join(b: LevelBuilder, a: Working, c: Working): boolean {
  const doorways = new Set<number>();
  for (const w of [a, c]) if (w.built) for (const k of doorwaysOf(b, w.rect)) doorways.add(k);
  if (cut(b, a.squares, c.squares, cutting({ doorways }))) return true;
  return false;
}

/** The main ways: each working joined to its nearest neighbour in the network, as a tree. Returns the tree's links. */
function joinAll(b: LevelBuilder, workings: readonly Working[], haulage: [Working, Working] | null): Map<Working, Set<Working>> {
  const tree = new Map<Working, Set<Working>>(workings.map((w) => [w, new Set<Working>()]));
  const link = (p: Working, q: Working): void => {
    tree.get(p)?.add(q);
    tree.get(q)?.add(p);
  };
  const joined = new Set<Working>();
  const first = haulage?.[0] ?? workings[0];
  if (!first) return tree;
  joined.add(first);
  if (haulage) {
    joined.add(haulage[1]);
    link(haulage[0], haulage[1]);
  }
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
    if (join(b, best[0], best[1])) link(best[0], best[1]);
  }
  return tree;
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
      tree.get(p)?.add(q);
      tree.get(q)?.add(p);
    }
  }
  return made;
}

function corridors(b: LevelBuilder): Point[] {
  const out: Point[] = [];
  for (let y = 1; y < b.height - 1; y++) for (let x = 1; x < b.width - 1; x++) if (b.ground(x, y) === 'corridor') out.push({ x, y });
  return out;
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
    const fromChamber = b.random.chance(0.35);
    if (fromChamber) {
      const dug = workings.filter((w) => !w.built && w.kind !== 'pocket');
      if (dug.length === 0) continue;
      start = b.random.pick(b.random.pick(dug).squares);
    } else {
      const list = corridors(b);
      if (list.length === 0) break;
      start = b.random.pick(list);
    }
    const heading = b.random.pick(ways);
    const end = drift(b, start, heading, between(b.random, TUNING.driftLength), 3);
    if (!end) continue;
    made++;
    if (b.random.chance(TUNING.driftFindChance)) b.items.push({ id: b.random.pick(TUNING.driftFinds), x: end.x, y: end.y });
    else if (b.random.chance(0.5)) b.feature('ore-seam', end.x, end.y, false);
  }
  return made;
}

/** Part of the mine has fallen in: rubble in some workings and passages, never blocking the only way. */
function caveIn(b: LevelBuilder, workings: readonly Working[]): void {
  const dug = workings.filter((w) => !w.built && w.kind !== 'junction');
  const targets = b.random.shuffle(dug).slice(0, Math.max(1, Math.floor(dug.length / 2)));
  for (const w of targets) {
    const centre = b.random.pick(w.squares);
    for (let n = between(b.random, TUNING.rubblePerRoom); n > 0; n--) {
      const x = centre.x + b.random.int(-2, 2);
      const y = centre.y + b.random.int(-1, 1);
      if (b.ground(x, y) === 'floor') b.setIfSafe(x, y, 'rubble');
    }
  }
  // Falls in the passages too: a short run of rubble here and there.
  const list = corridors(b);
  for (let n = Math.max(2, Math.floor(list.length / 40)); n > 0 && list.length > 0; n--) {
    const p = b.random.pick(list);
    b.setIfSafe(p.x, p.y, 'rubble');
  }
  b.notes.push('A cave-in: rubble lies across chambers and passages. Dig through it, or go round.');
}

/** Old shafts: chasms in some chambers, an extra way down, with a ladder by one. */
function shafts(b: LevelBuilder, workings: readonly Working[]): void {
  const count = between(b.random, TUNING.shafts);
  const big = workings.filter((w) => !w.built && w.kind !== 'pocket' && w.rect.width >= 4 && w.rect.height >= 3);
  let ladder = false;
  for (const w of b.random.shuffle(big).slice(0, count)) {
    const x = w.rect.x + b.random.int(1, w.rect.width - 3);
    const y = w.rect.y + b.random.int(0, w.rect.height - 2);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      if (b.ground(x + dx, y + dy) === 'floor') b.setIfSafe(x + dx, y + dy, 'chasm');
    }
    if (!ladder && b.ground(x - 1, y) === 'floor' && b.feature('mine-ladder', x - 1, y, false)) ladder = true;
  }
  b.notes.push('A shaft level: old shafts drop to the level below.');
}

/** Flooded workings: shallow water over the floor of some chambers and the low passages. */
function flood(b: LevelBuilder, workings: readonly Working[]): void {
  for (const w of workings) {
    if (w.built || !b.random.chance(TUNING.floodedShare * 1.6)) continue;
    for (const p of w.squares) if (b.ground(p.x, p.y) === 'floor' && b.random.chance(0.85)) b.set(p.x, p.y, 'shallowWater');
  }
  for (const p of corridors(b)) if (b.random.chance(TUNING.floodedShare)) b.set(p.x, p.y, 'shallowWater');
  b.notes.push('Flooded workings: shallow water slows you down.');
}

/** Scenery: lamps in lit workings, the office's ledger, stores' crates and barrels, props in the passages. */
function dress(b: LevelBuilder, workings: readonly Working[]): void {
  for (const w of workings) {
    if (w.kind === 'junction') continue;
    const { rect } = w;
    const edge = w.squares.filter((p) => p.y === rect.y || p.y === rect.y + rect.height - 1);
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
      put(['barrel', 'crate', 'spoil-heap', 'leaning-tools', 'broken-cart'], b.random.int(0, 2));
      if (b.random.chance(0.35) && edge.length > 0) {
        const p = b.random.pick(edge);
        b.feature('ore-seam', p.x, p.y, false);
      }
    }
  }
  // Pit props along some passages.
  for (const p of corridors(b)) if (b.random.chance(0.04)) b.feature('pit-props', p.x, p.y, false);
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
