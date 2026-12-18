import TUNING from '../../../data/levels/fire-deep.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between, centreOf, type Made, type Rect } from '../level';
import { SIDES, Spaces, blob, burrow, portToward, spur, widen, type Space, type SpaceKind } from './fireDeep/carve';
import { Banks, lavaRuns, paintRiver, riverLine, steppingStones, type Flow, type Run } from './fireDeep/lava';

/**
 * The Fire Deep, levels 17 and 18: a land of lava. A river of lava flows
 * across the whole level, from one map edge to the other, and the only
 * ways over it are black rock bridges and stepping stones. Small hot
 * chambers in black rock are joined by winding tunnels one to three squares
 * wide. Some chambers have a lava pool or a lava channel; some dead ends
 * finish where lava pours out of the rock. Straight dug workings, the
 * forge builders', hold forges, anvils and braziers.
 *
 * Each variant has one set piece: lava lake, where the river widens into a
 * lake in a cavern, with bridges across; volcano vent, a cavern with a ring
 * of lava round a raised core, and a stream of lava flowing from it to the
 * map edge; the forge, a built hall with a lava channel in the floor, more
 * dug workings round it, and often a second river.
 *
 * Lava never cuts the stairs apart: every bank is joined by a crossing.
 */
export const generator: BiomeGenerator = {
  biome: 'fire-deep',
  variants: ['lava lake', 'volcano vent', 'the forge'],
  build(level, variant, seed) {
    const depth = typeof level === 'number' ? level : 17;
    const levels = biomeFor(depth).levels;
    const width = Math.round(along(TUNING.width, depth, levels));
    const height = Math.round(along(TUNING.height, depth, levels));
    const b = new LevelBuilder(width, height, seed);
    const spaces = new Spaces(b);

    let note: string;
    const halls: Rect[] = [];
    let rivers = 1;
    if (variant === 'volcano vent') note = vent(b, spaces);
    else if (variant === 'the forge') {
      rivers = forgeRivers(b);
      note = forgeHall(b, spaces, halls);
    } else note = lake(b, spaces);
    const workings = place(b, spaces, 'dug', between(b.random, variant === 'the forge' ? TUNING.workings.forgeCount : TUNING.workings.count), TUNING.workings);
    const chambers = place(b, spaces, 'natural', between(b.random, TUNING.chambers.count), TUNING.chambers);
    const banks = new Banks(b);
    const crossed = crossings(b, spaces, banks);
    const pools = lavaPools(b, spaces);
    const channels = lavaChannels(b, spaces);
    join(b, spaces, banks);
    const ends = deadEnds(b, spaces);
    const shop = b.random.chance(TUNING.shop.chance) ? fireShop(b, spaces) : null;
    b.connect({ wander: 0.3, made: 'natural' });
    stairs(b, spaces);
    if (shop) dressShop(b, shop);
    glow(b);
    dressHalls(b, halls);
    dressWorkings(b, spaces);
    dress(b, ends.ends);
    b.notes.push(
      `The Fire Deep, ${variant}: ${note}`,
      rivers > 1
        ? `Two rivers of lava flow right across the level, from map edge to map edge. ${crossingNote(crossed, 'They are')}`
        : `A river of lava flows right across the level, from map edge to map edge. ${crossingNote(crossed, 'It is')}`,
      'Lava cannot be walked on or waded. Only bridges and stepping stones cross it.',
      `${chambers} small chambers and ${workings} dug workings, joined by winding tunnels one to three squares wide, with ${ends.count} dead ends.`,
      `${count(pools, 'chamber has', 'chambers have')} a lava pool and ${channels} a lava channel with a bridge.${ends.falls > 0 ? ` ${count(ends.falls, 'dead end finishes', 'dead ends finish')} where lava pours out of the rock.` : ''}`,
      'The dug workings hold forges, anvils and braziers. Obsidian shards and steam vents lie by the lava.',
    );
    if (shop) b.notes.push('The fire trader keeps a shop here: "Haven\'t I met you before?"');
    return b;
  },
};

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
const MARGIN = 2;
/** Lava lies in the rock as nature left it. */
const LAVA_MADE = 'natural';

/** A number with the right words after it, one or many. */
function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function crossingNote(c: { bridges: number; stones: number }, subject: string): string {
  const parts: string[] = [];
  if (c.bridges > 0) parts.push(`${c.bridges} black rock bridge${c.bridges === 1 ? '' : 's'}`);
  if (c.stones > 0) parts.push(`${c.stones} path${c.stones === 1 ? '' : 's'} of stepping stones`);
  return parts.length > 0 ? `${subject} crossed by ${parts.join(' and ')}.` : '';
}

/**
 * A random spot for a rectangle, clear of everything by the given gap of
 * rock. With an area given, the rectangle's centre falls inside it.
 */
function findSpot(b: LevelBuilder, spaces: Spaces, width: number, height: number, gap: number, tries = 80, area?: Rect): Rect | null {
  const lowX = MARGIN + 1;
  const highX = b.width - MARGIN - width - 1;
  const lowY = MARGIN + 1;
  const highY = b.height - MARGIN - height - 1;
  for (let t = 0; t < tries; t++) {
    let x = b.random.int(lowX, highX);
    let y = b.random.int(lowY, highY);
    if (area) {
      x = Math.max(lowX, Math.min(highX, b.random.int(area.x, area.x + area.width - 1) - Math.floor(width / 2)));
      y = Math.max(lowY, Math.min(highY, b.random.int(area.y, area.y + area.height - 1) - Math.floor(height / 2)));
    }
    const rect = { x, y, width, height };
    if (spaces.clear(rect, gap)) return rect;
  }
  return null;
}

/** The level cut into a grid of zones, so chambers spread over the whole map. */
function zones(b: LevelBuilder): Rect[] {
  const [columns = 4, rows = 3] = TUNING.zones;
  const w = (b.width - 2 * MARGIN) / columns;
  const h = (b.height - 2 * MARGIN) / rows;
  const list: Rect[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) list.push({ x: Math.round(MARGIN + i * w), y: Math.round(MARGIN + j * h), width: Math.round(w), height: Math.round(h) });
  }
  return list;
}

/** Whether any chamber's centre lies in a zone. */
function taken(spaces: Spaces, zone: Rect): boolean {
  return spaces.list.some((s) => {
    const c = centreOf(s.rect);
    return c.x >= zone.x && c.y >= zone.y && c.x < zone.x + zone.width && c.y < zone.y + zone.height;
  });
}

/** Small chambers: natural blobs, or square-cut dug workings. Returns how many were made. */
function place(b: LevelBuilder, spaces: Spaces, kind: SpaceKind, count: number, t: { width: number[]; height: number[]; gap: number; roughness?: number }): number {
  let made = 0;
  for (let n = 0; n < count; n++) {
    const width = between(b.random, t.width);
    const height = between(b.random, t.height);
    // Empty zones first, so the level fills evenly.
    const all = b.random.shuffle(zones(b));
    const order = [...all.filter((z) => !taken(spaces, z)), ...all.filter((z) => taken(spaces, z))];
    let rect: Rect | null = null;
    for (const zone of order) {
      rect = findSpot(b, spaces, width, height, t.gap, 40, zone);
      if (rect) break;
    }
    if (!rect) continue;
    if (kind === 'dug') b.fill(rect, 'floor', 'dug');
    else blob(b, rect, t.roughness ?? 0.3, 'natural');
    spaces.add(kind, rect);
    made++;
  }
  return made;
}

// ---------------------------------------------------------------- rivers

/** A main river from the north edge to the south, kept out of the side bands of the map. */
function northSouthRiver(b: LevelBuilder, radius: readonly number[] = TUNING.river.radius): Flow[] {
  const t = TUNING.river;
  const band = Math.round(b.width * t.band);
  const keep = { x: band, y: 0, width: b.width - 2 * band, height: b.height };
  const x0 = b.random.int(band + 4, b.width - band - 4);
  const line = riverLine(b, { x: x0, y: -1.5 }, Math.PI / 2, { wiggle: t.wiggle, pull: t.pull, radius }, keep);
  return line;
}

/** A river from the west edge to the east, kept out of the top and bottom bands. */
function westEastRiver(b: LevelBuilder): Flow[] {
  const t = TUNING.river;
  const band = Math.round(b.height * t.band);
  const keep = { x: 0, y: band, width: b.width, height: b.height - 2 * band };
  const y0 = b.random.int(band + 2, b.height - band - 2);
  return riverLine(b, { x: -1.5, y: y0 }, 0, { wiggle: t.wiggle, pull: t.pull, radius: t.radius }, keep);
}

/** The forge level's rivers: one west to east, and often a narrower one north to south. Returns how many. */
function forgeRivers(b: LevelBuilder): number {
  paintRiver(b, westEastRiver(b), TUNING.river.radius);
  if (!b.random.chance(TUNING.river.secondRiverChance)) return 1;
  paintRiver(b, northSouthRiver(b), TUNING.river.streamRadius);
  return 2;
}

// ---------------------------------------------------------------- crossings

interface Crossed {
  bridges: number;
  stones: number;
}

/**
 * The crossings over the lava. First, enough to join every bank that has a
 * chamber on it; then more, spread out, up to the number wanted. Each
 * crossing is a bridge or a path of stepping stones, with a small landing
 * cave on each bank for the tunnels to reach.
 */
function crossings(b: LevelBuilder, spaces: Spaces, banks: Banks): Crossed {
  const t = TUNING.crossings;
  const done: Point[] = [];
  const crossed: Crossed = { bridges: 0, stones: 0 };
  const runs = b.random.shuffle(lavaRuns(b, t.longest, t.margin));
  const peopled = (): Set<number> => new Set(spaces.list.map((s) => banks.ofSpace(spaces, s)).filter((k) => k >= 0));
  const apart = (r: Run): boolean => done.every((d) => Math.hypot(d.x - r.near.x, d.y - r.near.y) >= t.apart);
  const tryRun = (r: Run): boolean => {
    if (!apart(r)) return false;
    const near = banks.of(r.near);
    const far = banks.of(r.far);
    if (!landingClear(b, spaces, r.near, { x: -r.step.x, y: -r.step.y }) || !landingClear(b, spaces, r.far, r.step)) return false;
    let stones: Point[] | null = null;
    if (r.lava.length >= 3 && b.random.chance(t.stonesChance)) stones = steppingStones(b, r);
    if (stones) crossed.stones++;
    else {
      for (const p of r.lava) b.set(p.x, p.y, 'bridge', 'natural', false);
      crossed.bridges++;
    }
    landing(b, spaces, r.near, { x: -r.step.x, y: -r.step.y });
    landing(b, spaces, r.far, r.step);
    banks.join(near, far);
    done.push(r.near);
    return true;
  };
  // Join every bank with a chamber on it.
  for (let guard = 0; guard < 12; guard++) {
    const wanted = peopled();
    const groups = new Set([...wanted].map((k) => banks.find(k)));
    if (groups.size <= 1) break;
    const run = runs.find((r) => {
      const p = banks.of(r.near);
      const q = banks.of(r.far);
      return p >= 0 && q >= 0 && p !== q && groups.has(p) && groups.has(q) && apart(r) && landingClear(b, spaces, r.near, { x: -r.step.x, y: -r.step.y }) && landingClear(b, spaces, r.far, r.step);
    });
    if (!run || !tryRun(run)) break;
  }
  // More crossings, spread along the lava, for other ways over.
  const count = between(b.random, t.count);
  for (const r of runs) {
    if (done.length >= count) break;
    const p = banks.of(r.near);
    const q = banks.of(r.far);
    if (p < 0 || q < 0) continue;
    // Only rivers that part two banks, not a bend of the same one.
    const wanted = peopled();
    if (!wanted.has(p) || !wanted.has(q)) continue;
    tryRun(r);
  }
  return crossed;
}

/** Whether a landing can go on this bank: rock for four squares out and a square either side, clear of every chamber. */
function landingClear(b: LevelBuilder, spaces: Spaces, bank: Point, out: Point): boolean {
  const across = { x: out.y, y: out.x };
  for (let i = 0; i < 5; i++) {
    for (const s of [-2, -1, 0, 1, 2]) {
      const x = bank.x + out.x * i + across.x * s;
      const y = bank.y + out.y * i + across.y * s;
      if (!b.interior(x, y) || x < MARGIN || y < MARGIN || x >= b.width - MARGIN || y >= b.height - MARGIN) return false;
      const g = b.ground(x, y);
      if (spaces.owner(x, y) >= 0) return false;
      if (g === 'lava' && i >= 1) continue;
      if (g !== 'rock' && !(i === 0 && g === 'lava')) return false;
    }
  }
  return true;
}

/** A small landing cave on a bank: the bank square, a step in, and a little blob of floor. */
function landing(b: LevelBuilder, spaces: Spaces, bank: Point, out: Point): void {
  const c = { x: bank.x + out.x * 2, y: bank.y + out.y * 2 };
  const rect = { x: c.x - 1, y: c.y - 1, width: 3, height: 3 };
  for (let y = rect.y; y < rect.y + 3; y++) {
    for (let x = rect.x; x < rect.x + 3; x++) {
      const corner = x !== c.x && y !== c.y;
      if (b.ground(x, y) === 'rock' && (!corner || b.random.chance(0.4))) b.set(x, y, 'floor', 'natural', false);
    }
  }
  b.set(bank.x, bank.y, 'floor', 'natural', false);
  b.set(bank.x + out.x, bank.y + out.y, 'floor', 'natural', false);
  const xs = [bank.x, rect.x, rect.x + 2];
  const ys = [bank.y, rect.y, rect.y + 2];
  const box = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs) + 1, height: Math.max(...ys) - Math.min(...ys) + 1 };
  spaces.add('landing', box);
}

// ---------------------------------------------------------------- lava in the chambers

/** A lava pool in some natural chambers, at one side, never cutting the chamber in two. */
function lavaPools(b: LevelBuilder, spaces: Spaces): number {
  const t = TUNING.lavaPools;
  let made = 0;
  for (const space of spaces.list) {
    if (space.kind !== 'natural' || !b.random.chance(t.chance)) continue;
    const floor = spaces.squares(space).filter((p) => b.ground(p.x, p.y) === 'floor');
    if (floor.length < 10) continue;
    const edge = floor.filter((p) => SIDES.some((s) => b.ground(p.x + s.x, p.y + s.y) === 'rock'));
    if (edge.length === 0) continue;
    const seed = b.random.pick(edge);
    const size = between(b.random, t.size);
    const pool: Point[] = [seed];
    for (let i = 0; i < pool.length && pool.length < size; i++) {
      const here = pool[i] as Point;
      for (const s of b.random.shuffle([...SIDES])) {
        const p = { x: here.x + s.x, y: here.y + s.y };
        if (pool.length >= size) break;
        if (b.ground(p.x, p.y) === 'floor' && spaces.owner(p.x, p.y) === space.id && !pool.some((q) => q.x === p.x && q.y === p.y)) pool.push(p);
      }
    }
    for (const p of pool) b.set(p.x, p.y, 'lava', LAVA_MADE, false);
    if (joinedFloor(b, floor.filter((p) => !pool.some((q) => q.x === p.x && q.y === p.y)))) made++;
    else for (const p of pool) b.set(p.x, p.y, 'floor', 'natural', false);
  }
  return made;
}

/** Whether a set of floor squares is all one piece, stepping eight ways. */
function joinedFloor(b: LevelBuilder, floor: readonly Point[]): boolean {
  if (floor.length === 0) return false;
  const keys = new Set(floor.map((p) => p.y * b.width + p.x));
  const first = floor[0] as Point;
  const seen = new Set([first.y * b.width + first.x]);
  const queue = [first];
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i] as Point;
    for (const n of NEIGHBOURS) {
      const k = (here.y + n.y) * b.width + here.x + n.x;
      if (keys.has(k) && !seen.has(k)) {
        seen.add(k);
        queue.push({ x: here.x + n.x, y: here.y + n.y });
      }
    }
  }
  return seen.size === keys.size;
}

/** A narrow lava channel straight through some of the natural chambers, with one bridge across. */
function lavaChannels(b: LevelBuilder, spaces: Spaces): number {
  let made = 0;
  for (const space of spaces.list) {
    if (space.kind !== 'natural' || !b.random.chance(TUNING.lavaChannelChance)) continue;
    const r = space.rect;
    const across = r.width >= r.height;
    if ((across ? r.height : r.width) < 3 || (across ? r.width : r.height) < 4) continue;
    const mid = centreOf(r);
    const line: Point[] = [];
    if (across) for (let x = r.x; x < r.x + r.width; x++) line.push({ x, y: mid.y });
    else for (let y = r.y; y < r.y + r.height; y++) line.push({ x: mid.x, y });
    const lava = line.filter((p) => b.ground(p.x, p.y) === 'floor');
    // The bridge needs floor on both banks.
    const side = across ? { x: 0, y: 1 } : { x: 1, y: 0 };
    const crossings = lava.filter((p) => b.ground(p.x + side.x, p.y + side.y) === 'floor' && b.ground(p.x - side.x, p.y - side.y) === 'floor');
    if (crossings.length === 0 || lava.length < 3) continue;
    for (const p of lava) b.set(p.x, p.y, 'lava', LAVA_MADE, false);
    const bridge = b.random.pick(crossings);
    b.set(bridge.x, bridge.y, 'bridge', 'natural', false);
    made++;
  }
  return made;
}

// ---------------------------------------------------------------- passages

/**
 * Join the chambers on each bank: each to its nearest neighbour already
 * joined, then a few extra links between near chambers so there are loops.
 * Links to dug or built spaces are straight galleries; the rest are winding
 * tunnels. The banks are joined to each other by the crossings.
 */
function join(b: LevelBuilder, spaces: Spaces, banks: Banks): void {
  const groups = new Map<number, Space[]>();
  for (const s of spaces.list) {
    if (s.kind === 'shop') continue;
    const bank = banks.ofSpace(spaces, s);
    const key = bank < 0 ? -1 : banks.find(bank);
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  const loops = between(b.random, TUNING.loops);
  const total = spaces.list.length;
  for (const list of groups.values()) joinGroup(b, spaces, list, Math.round((loops * list.length) / Math.max(1, total)));
}

function joinGroup(b: LevelBuilder, spaces: Spaces, list: Space[], loops: number): void {
  if (list.length < 2) return;
  const centre = (s: Space): Point => centreOf(s.rect);
  const distance = (p: Space, q: Space): number => Math.hypot(centre(p).x - centre(q).x, (centre(p).y - centre(q).y) * 1.5);
  const joined = new Set<number>([list[0]?.id ?? 0]);
  const links: [Space, Space][] = [];
  while (joined.size < list.length) {
    let best: [Space, Space] | null = null;
    let bestDistance = Infinity;
    for (const p of list) {
      if (!joined.has(p.id)) continue;
      for (const q of list) {
        if (joined.has(q.id)) continue;
        const d = distance(p, q);
        if (d < bestDistance) {
          bestDistance = d;
          best = [p, q];
        }
      }
    }
    if (!best) break;
    joined.add(best[1].id);
    links.push(best);
  }
  // Extra links for loops: short ones not already in the tree.
  const extras: [Space, Space][] = [];
  for (const p of list) for (const q of list) if (p.id < q.id && !links.some(([a, c]) => (a === p && c === q) || (a === q && c === p))) extras.push([p, q]);
  extras.sort((p, q) => distance(p[0], p[1]) - distance(q[0], q[1]));
  const pool = b.random.shuffle(extras.slice(0, loops * 3));
  for (const link of links) linkSpaces(b, spaces, link[0], link[1], true);
  let made = 0;
  for (const link of pool) {
    if (made >= loops) break;
    if (linkSpaces(b, spaces, link[0], link[1], false)) made++;
  }
}

/** One passage between two chambers, widened to suit. Returns false if no way through the rock was found. */
function linkSpaces(b: LevelBuilder, spaces: Spaces, p: Space, q: Space, main: boolean): boolean {
  const from = portToward(b, spaces, p, centreOf(q.rect));
  const to = portToward(b, spaces, q, centreOf(p.rect));
  if (!from || !to) return false;
  const straight = p.kind === 'dug' || q.kind === 'dug' || p.kind === 'built' || q.kind === 'built';
  const t = TUNING.tunnels;
  const made: Made = straight ? 'dug' : 'natural';
  const options = straight ? ({ wander: t.galleryWander, turnCost: t.galleryTurnCost, made } as const) : ({ wander: t.wander, turnCost: 0, made } as const);
  const ends = [p.id, q.id];
  let cut: Point[] | null = null;
  // Winding tunnels go by way of a point off to one side, so they bend.
  const length = Math.abs(from.x - to.x) + Math.abs(from.y - to.y);
  if (!straight && length > t.bendBeyond) {
    const mid = { x: Math.round((from.x + to.x) / 2), y: Math.round((from.y + to.y) / 2) };
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const scale = b.random.int(-t.bend, t.bend) / Math.max(1, Math.hypot(dx, dy));
    const way = { x: Math.round(mid.x - dy * scale), y: Math.round(mid.y + dx * scale) };
    if (b.interior(way.x, way.y) && b.ground(way.x, way.y) === 'rock' && spaces.owner(way.x, way.y) < 0 && clearOfSpaces(b, spaces, way, ends)) {
      const first = burrow(b, spaces, from, way, ends, options);
      const second = first ? burrow(b, spaces, way, to, ends, options) : null;
      if (first && second) cut = [...first, ...second];
    }
  }
  cut ??= burrow(b, spaces, from, to, ends, options);
  if (!cut) return false;
  // Width: main galleries two wide; cave tunnels swell and narrow between one and three.
  const range = main ? (straight ? [t.mainWidth, t.mainWidth] : t.caveWidth) : straight ? [1, 1] : t.sideWidth;
  const [low = 1, high = low] = range;
  const phase = b.random.next() * Math.PI * 2;
  const widthAt = (i: number): number => Math.round(low + (high - low) * (0.5 + 0.5 * Math.sin(i * 0.35 + phase)));
  widen(b, spaces, cut, ends, widthAt, made);
  return true;
}

/** Whether no chamber but the given ones touches a square. */
function clearOfSpaces(b: LevelBuilder, spaces: Spaces, p: Point, ends: readonly number[]): boolean {
  return (
    NEIGHBOURS.every((n) => {
      const owner = spaces.owner(p.x + n.x, p.y + n.y);
      return owner < 0 || ends.includes(owner);
    }) &&
    p.x > MARGIN &&
    p.y > MARGIN &&
    p.x < b.width - MARGIN - 1 &&
    p.y < b.height - MARGIN - 1
  );
}

/**
 * Dead-end side passages off the tunnels: good places for something left
 * behind. Some finish in a lava fall: lava pouring from the rock into a
 * small pool at the end.
 */
function deadEnds(b: LevelBuilder, spaces: Spaces): { count: number; falls: number; ends: Point[] } {
  const t = TUNING.deadEnds;
  let made = 0;
  let falls = 0;
  const ends: Point[] = [];
  const wanted = between(b.random, t.count);
  const tunnels = b.random.shuffle(b.walkable().filter((p) => b.ground(p.x, p.y) === 'corridor'));
  const starts: Point[] = [];
  for (const p of tunnels) {
    if (made >= wanted) break;
    if (starts.some((s) => Math.abs(s.x - p.x) + Math.abs(s.y - p.y) < t.apart)) continue;
    const dug = b.at(p.x, p.y).made === 'dug';
    const end = spur(b, spaces, p, between(b.random, t.length), dug ? 'dug' : 'natural', dug ? 0 : t.bend);
    if (!end) continue;
    starts.push(p);
    made++;
    if (b.random.chance(TUNING.lavaFalls.chance) && lavaFall(b, end)) falls++;
    else ends.push(end);
  }
  return { count: made, falls, ends };
}

/** A small pool of lava beyond the end of a dead end, where lava pours out of the rock. */
function lavaFall(b: LevelBuilder, end: Point): boolean {
  const back = SIDES.find((s) => b.ground(end.x + s.x, end.y + s.y) === 'corridor');
  if (!back) return false;
  const out = { x: -back.x, y: -back.y };
  const size = between(b.random, TUNING.lavaFalls.pool);
  const across = { x: out.y, y: out.x };
  const pool: Point[] = [];
  for (let i = 1; i <= 2 && pool.length < size; i++) {
    for (const s of [0, 1, -1]) {
      const p = { x: end.x + out.x * i + across.x * s, y: end.y + out.y * i + across.y * s };
      if (pool.length >= size) break;
      if (p.x < 2 || p.y < 2 || p.x > b.width - 3 || p.y > b.height - 3 || b.ground(p.x, p.y) !== 'rock') continue;
      // Only into solid rock: nothing open beside it but the dead end and the pool.
      const near = NEIGHBOURS.every((n) => {
        const q = { x: p.x + n.x, y: p.y + n.y };
        const g = b.ground(q.x, q.y);
        return g === 'rock' || g === 'lava' || (q.x === end.x && q.y === end.y) || Math.abs(q.x - end.x) + Math.abs(q.y - end.y) <= 1;
      });
      if (near) pool.push(p);
    }
  }
  if (pool.length === 0) return false;
  for (const p of pool) b.set(p.x, p.y, 'lava', LAVA_MADE, false);
  b.feature('steam-vent', pool[0]?.x ?? end.x, pool[0]?.y ?? end.y, false);
  return true;
}

// ---------------------------------------------------------------- set pieces

/** The lava lake: the main river widens into a lake in a cavern, with black rock bridges across, one by way of an island. */
function lake(b: LevelBuilder, spaces: Spaces): string {
  const t = TUNING.lake;
  const line = northSouthRiver(b);
  // The cavern sits on the river, about halfway down.
  const middle = line.filter((p) => Math.abs(p.y - b.height / 2) < 3);
  const at = middle.length > 0 ? b.random.pick(middle) : { x: b.width / 2, y: b.height / 2 };
  const rect = { x: Math.round(at.x - t.width / 2), y: Math.round(at.y - t.height / 2), width: t.width, height: t.height };
  blob(b, rect, t.roughness, 'natural');
  paintRiver(b, line, TUNING.river.radius);
  const centreAt = (y: number): number => {
    const near = line.filter((p) => Math.abs(p.y - y) < 0.6);
    return near.length > 0 ? near.reduce((sum, p) => sum + p.x, 0) / near.length : at.x;
  };
  const half = (rect.width * t.lakeShare) / 2;
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    const cx = centreAt(y);
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      const bulge = 1 - Math.abs(y - (rect.y + rect.height / 2)) / rect.height;
      if (b.ground(x, y) === 'floor' && Math.abs(x - cx) <= half * bulge + b.random.next() * t.ragged) b.set(x, y, 'lava', LAVA_MADE, false);
    }
  }
  const rows = b.random.shuffle([...Array(rect.height - 2).keys()].map((i) => rect.y + 1 + i));
  let bridges = 0;
  const used: number[] = [];
  const wanted = between(b.random, t.bridges);
  for (const y of rows) {
    if (bridges >= wanted) break;
    if (used.some((u) => Math.abs(u - y) < 2)) continue;
    if (bridgeRow(b, y, rect)) {
      used.push(y);
      bridges++;
    }
  }
  // An island where the first bridge crosses the middle.
  const first = used[0];
  let island = false;
  if (first !== undefined && b.random.chance(t.islandChance)) {
    const cx = Math.round(centreAt(first));
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 1]) if (b.ground(cx + dx, first + dy) === 'lava') b.set(cx + dx, first + dy, 'floor', 'natural', false);
    if (b.ground(cx, first) === 'bridge') b.set(cx, first, 'floor', 'natural', false);
    island = true;
  }
  // The two shores are two chambers, one on each bank.
  const split = Math.round(centreAt(rect.y + rect.height / 2));
  spaces.add('set-piece', { x: rect.x, y: rect.y, width: split - rect.x, height: rect.height });
  spaces.add('set-piece', { x: split, y: rect.y, width: rect.x + rect.width - split, height: rect.height });
  return `The river of lava widens into a lake in a cavern, with ${bridges} bridge${bridges === 1 ? '' : 's'} across${island ? ', one by way of an island' : ''}.`;
}

/** Bridge a row of lava within a rectangle, from floor to floor. Returns false if the row has no lava between floor. */
function bridgeRow(b: LevelBuilder, y: number, rect: Rect): boolean {
  const row: number[] = [];
  for (let x = rect.x; x < rect.x + rect.width; x++) if (b.ground(x, y) === 'lava') row.push(x);
  if (row.length === 0) return false;
  const west = Math.min(...row);
  const east = Math.max(...row);
  if (b.ground(west - 1, y) !== 'floor' || b.ground(east + 1, y) !== 'floor') return false;
  for (let x = west; x <= east; x++) if (b.ground(x, y) === 'lava') b.set(x, y, 'bridge', 'natural', false);
  return true;
}

/**
 * The volcano vent: a cavern with a raised core inside a ring of lava,
 * bridges across, steam venting round it. A stream of lava flows out of the
 * ring to the nearer side edge of the map, and the main river runs north to
 * south on the other side.
 */
function vent(b: LevelBuilder, spaces: Spaces): string {
  const t = TUNING.vent;
  const west = b.random.chance(0.5);
  // The vent in one side third, the river in the middle third or beyond.
  const third = Math.floor(b.width / 3);
  const x = west ? b.random.int(6, third - t.width + 4) : b.random.int(b.width - third - 4, b.width - t.width - 6);
  const y = Math.floor((b.height - t.height) / 2) + b.random.int(-3, 3);
  const rect = { x, y, width: t.width, height: t.height };
  const c = centreOf(rect);
  const rx = rect.width / 2;
  const ry = rect.height / 2;
  for (let yy = rect.y; yy < rect.y + rect.height; yy++) {
    for (let xx = rect.x; xx < rect.x + rect.width; xx++) {
      const d = Math.sqrt(((xx - c.x) / rx) ** 2 + ((yy - c.y) / ry) ** 2);
      if (d > 1 + (b.random.next() - 0.5) * t.roughness) continue;
      if (d <= t.core) b.set(xx, yy, 'floor', 'natural', true);
      else if (d <= t.ring) b.set(xx, yy, 'lava', LAVA_MADE, false);
      else b.set(xx, yy, 'floor', 'natural', false);
    }
  }
  // The stream leaves the ring and flows to the near side edge.
  const ringX = c.x + (west ? -1 : 1) * Math.round(rx * t.ring);
  const stream = riverLine(
    b,
    { x: ringX, y: c.y },
    west ? Math.PI : 0,
    { wiggle: TUNING.river.wiggle, pull: TUNING.river.pull * 2, radius: TUNING.river.streamRadius },
    { x: 0, y: 4, width: b.width, height: b.height - 8 },
  );
  paintRiver(b, stream, TUNING.river.streamRadius);
  // The main river, on the far side of the level from the vent.
  const band = Math.round(b.width * TUNING.river.band);
  const keep = west ? { x: third + 6, y: 0, width: b.width - third - 6 - band, height: b.height } : { x: band, y: 0, width: b.width - third - 6 - band, height: b.height };
  const x0 = b.random.int(keep.x + 2, keep.x + keep.width - 2);
  paintRiver(b, riverLine(b, { x: x0, y: -1.5 }, Math.PI / 2, { wiggle: TUNING.river.wiggle, pull: TUNING.river.pull, radius: TUNING.river.radius }, keep), TUNING.river.radius);
  const count = between(b.random, t.bridges);
  let made = 0;
  for (const s of b.random.shuffle([...SIDES])) {
    if (made >= count) break;
    let p = { x: c.x, y: c.y };
    while (b.ground(p.x, p.y) === 'floor') p = { x: p.x + s.x, y: p.y + s.y };
    const run: Point[] = [];
    while (b.ground(p.x, p.y) === 'lava') {
      run.push(p);
      p = { x: p.x + s.x, y: p.y + s.y };
    }
    if (run.length === 0 || b.ground(p.x, p.y) !== 'floor') continue;
    for (const q of run) b.set(q.x, q.y, 'bridge', 'natural', false);
    made++;
  }
  const space = spaces.add('set-piece', rect);
  let vents = between(b.random, t.steamVents);
  for (const p of b.random.shuffle(spaces.squares(space))) {
    if (vents <= 0) break;
    if (b.ground(p.x, p.y) !== 'floor' || b.features.some((f) => Math.abs(f.x - p.x) + Math.abs(f.y - p.y) < 3)) continue;
    b.feature('steam-vent', p.x, p.y, false);
    vents--;
  }
  return `A cavern with a raised core inside a ring of lava, crossed by ${made} bridge${made === 1 ? '' : 's'}, steam venting round it. A stream of lava flows from it to the map edge.`;
}

/** The forge: one built hall with a lava channel across its floor and a built crossing. */
function forgeHall(b: LevelBuilder, spaces: Spaces, halls: Rect[]): string {
  const t = TUNING.forge;
  const middle = { x: Math.floor(b.width / 4), y: Math.floor(b.height / 4), width: Math.floor(b.width / 2), height: Math.floor(b.height / 2) };
  const outer = findSpot(b, spaces, t.hallWidth + 2, t.hallHeight + 2, 2, 200, middle) ?? findSpot(b, spaces, t.hallWidth + 2, t.hallHeight + 2, 1, 400);
  if (!outer) return 'The forge builders\' straight workings, but no room for their hall this time.';
  const hall = { x: outer.x + 1, y: outer.y + 1, width: t.hallWidth, height: t.hallHeight };
  b.room(hall, true, 'built');
  const mid = hall.y + Math.floor(hall.height / 2);
  // The channel runs wall to wall, so the crossing is the only way from one half to the other.
  for (let x = hall.x; x < hall.x + hall.width; x++) b.set(x, mid, 'lava', 'built', true);
  const crossings = between(b.random, t.crossings);
  const spots = b.random.shuffle([...Array(hall.width - 2).keys()].map((i) => hall.x + 1 + i));
  for (const x of spots.slice(0, crossings)) b.set(x, mid, 'bridge', 'built', true);
  spaces.add('built', hall);
  halls.push(hall);
  return "The forge builders' hall, with a lava channel across its floor, and their straight workings round it.";
}

// ---------------------------------------------------------------- the shop and the stairs

/** The fire trader's shop: a small built room off a passage, with one door. */
function fireShop(b: LevelBuilder, spaces: Spaces): { rect: Rect; doorBelow: boolean } | null {
  const t = TUNING.shop;
  const rect = findSpot(b, spaces, t.width, t.height, t.gap, 200);
  if (!rect) return null;
  b.room(rect, true, 'built');
  const shop = spaces.add('shop', rect);
  // Join it to the nearest chamber.
  const near = spaces.list
    .filter((s) => s !== shop)
    .sort((p, q) => Math.hypot(centreOf(p.rect).x - rect.x, centreOf(p.rect).y - rect.y) - Math.hypot(centreOf(q.rect).x - rect.x, centreOf(q.rect).y - rect.y));
  for (const other of near.slice(0, 3)) {
    const from = portToward(b, spaces, shop, centreOf(other.rect));
    const to = portToward(b, spaces, other, centreOf(rect));
    if (!from || !to) continue;
    if (burrow(b, spaces, from, to, [shop.id, other.id], { wander: TUNING.tunnels.galleryWander, turnCost: TUNING.tunnels.galleryTurnCost, made: 'dug' })) break;
  }
  const door = shop.doors[0];
  if (!door) return null;
  return { rect, doorBelow: door.y > rect.y };
}

/** The shop's counter, shelves and the trader, the back away from the door. */
function dressShop(b: LevelBuilder, shop: { rect: Rect; doorBelow: boolean }): void {
  const { rect, doorBelow } = shop;
  const back = doorBelow ? rect.y : rect.y + rect.height - 1;
  const front = doorBelow ? rect.y + 1 : rect.y + rect.height - 2;
  const facing = doorBelow ? 0 : 2;
  b.feature('shop-shelves', rect.x, back, true, facing);
  b.feature('shop-shelves', rect.x + rect.width - 1, back, true, facing);
  b.feature('shopkeeper', rect.x + Math.floor(rect.width / 2), back, true, facing);
  for (let x = rect.x + 1; x < rect.x + rect.width - 1; x++) b.feature('shop-counter', x, front, true, facing);
}

/** The stairs, far apart, in the small chambers or dug workings, not in the shop or the set piece. */
function stairs(b: LevelBuilder, spaces: Spaces): void {
  const ok = new Set<number>();
  for (const s of spaces.list) {
    if (s.kind !== 'natural' && s.kind !== 'dug') continue;
    for (const p of spaces.squares(s)) if (b.ground(p.x, p.y) === 'floor') ok.add(p.y * b.width + p.x);
  }
  if (ok.size < 2) {
    b.placeStairs();
    return;
  }
  const far = (from: Point): Point => {
    let best = from;
    let most = -1;
    for (const [k, steps] of b.distances(from)) {
      if (steps > most && ok.has(k)) {
        most = steps;
        best = { x: k % b.width, y: Math.floor(k / b.width) };
      }
    }
    return best;
  };
  const first = b.random.pick([...ok]);
  const up = far({ x: first % b.width, y: Math.floor(first / b.width) });
  const down = far(up);
  b.start = up;
  b.set(up.x, up.y, 'stairsUp');
  b.exit = down;
  b.set(down.x, down.y, 'stairsDown');
}

// ---------------------------------------------------------------- dressing

/** Lava glows red: it and every square beside it are lit. */
function glow(b: LevelBuilder): void {
  const lava: Point[] = [];
  for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) if (b.ground(x, y) === 'lava') lava.push({ x, y });
  for (const p of lava) {
    b.light(p.x, p.y, true);
    for (const n of NEIGHBOURS) if (b.ground(p.x + n.x, p.y + n.y) !== 'rock') b.light(p.x + n.x, p.y + n.y, true);
  }
}

/** Whether nothing stands on a square, it is plain floor (or passage, if allowed), and it is not beside the stairs. */
function free(b: LevelBuilder, p: Point, passages = false): boolean {
  const g = b.ground(p.x, p.y);
  if (g !== 'floor' && !(passages && g === 'corridor')) return false;
  const stairs = [b.start, ...(b.exit ? [b.exit] : [])];
  if (stairs.some((s) => Math.max(Math.abs(s.x - p.x), Math.abs(s.y - p.y)) < 2)) return false;
  return ![...b.features, ...b.items, ...b.monsters].some((f) => f.x === p.x && f.y === p.y);
}

/** The forge hall's furniture: a forge and anvil at one end, weapon racks on the walls, chains overhead. */
function dressHalls(b: LevelBuilder, halls: readonly Rect[]): void {
  const t = TUNING.forge;
  for (const hall of halls) {
    const end = b.random.chance(0.5) ? hall.x : hall.x + hall.width - 1;
    const step = end === hall.x ? 1 : -1;
    const forgeAt = { x: end, y: hall.y };
    if (free(b, forgeAt)) b.feature('forge', forgeAt.x, forgeAt.y, true, step === 1 ? 3 : 1);
    const anvil = { x: end + step * 2, y: hall.y };
    if (free(b, anvil)) b.feature('anvil', anvil.x, anvil.y, true);
    let racks = between(b.random, t.weaponRacks);
    for (const x of b.random.shuffle([...Array(hall.width).keys()].map((i) => hall.x + i))) {
      if (racks <= 0) break;
      const p = { x, y: hall.y + hall.height - 1 };
      if (b.ground(p.x, p.y + 1) === 'door') continue;
      if (free(b, p) && b.feature('weapon-rack', p.x, p.y, true, 2)) racks--;
    }
    for (let n = between(b.random, t.chains); n > 0; n--) {
      const p = { x: b.random.int(hall.x, hall.x + hall.width - 1), y: b.random.int(hall.y, hall.y + hall.height - 1) };
      if (free(b, p)) b.feature('hanging-chain', p.x, p.y, false);
    }
  }
}

/** Which side of a square has rock: east, west, south or north, as an index into SIDES, or -1. */
function wallSide(b: LevelBuilder, p: Point): number {
  return SIDES.findIndex((s) => b.ground(p.x + s.x, p.y + s.y) === 'rock');
}
/** Turned to face away from the rock: rock east, west, south, north. */
const AWAY = [3, 1, 2, 0];

/** Each dug working gets a forge against a wall, an anvil before it, and a brazier or two. */
function dressWorkings(b: LevelBuilder, spaces: Spaces): void {
  for (const space of spaces.list) {
    if (space.kind !== 'dug') continue;
    const floor = b.random.shuffle(spaces.squares(space).filter((p) => b.ground(p.x, p.y) === 'floor'));
    const forgeAt = floor.find((p) => wallSide(b, p) >= 0 && free(b, p) && !SIDES.some((s) => b.ground(p.x + s.x, p.y + s.y) === 'corridor'));
    if (forgeAt && b.feature('forge', forgeAt.x, forgeAt.y, true, AWAY[wallSide(b, forgeAt)] ?? 0)) {
      const s = SIDES[wallSide(b, forgeAt)] ?? { x: 0, y: 0 };
      const anvil = { x: forgeAt.x - s.x * 2, y: forgeAt.y - s.y * 2 };
      if (free(b, anvil) && spaces.owner(anvil.x, anvil.y) === space.id) b.feature('anvil', anvil.x, anvil.y, true);
    }
    let braziers = between(b.random, TUNING.dressing.braziers);
    for (const p of floor) {
      if (braziers <= 0) break;
      const corner = SIDES.filter((s) => b.ground(p.x + s.x, p.y + s.y) === 'rock').length >= 2;
      if (corner && free(b, p) && b.feature('brazier', p.x, p.y, true)) braziers--;
    }
  }
}

/** Obsidian shards and steam vents by the lava, chains over it, bones in the dead ends, and ore and gem seams in the hot rock. */
function dress(b: LevelBuilder, ends: readonly Point[]): void {
  const d = TUNING.dressing;
  const spots = b.random.shuffle(b.walkable());
  const nearLava = (p: Point): boolean => NEIGHBOURS.some((n) => b.ground(p.x + n.x, p.y + n.y) === 'lava');
  const spaced = (p: Point, id: string, gap: number): boolean => !b.features.some((f) => f.id === id && Math.max(Math.abs(f.x - p.x), Math.abs(f.y - p.y)) < gap);
  const place = (count: readonly number[], id: string, ok: (p: Point) => boolean, passages = false, turn: (p: Point) => number = () => 0): void => {
    let left = between(b.random, count);
    for (const p of spots) {
      if (left <= 0) return;
      if (!free(b, p, passages) || !ok(p)) continue;
      if (b.feature(id, p.x, p.y, false, turn(p))) left--;
    }
  };
  // Obsidian mostly by the lava, some anywhere in the caves.
  const obsidian = between(b.random, d.obsidian);
  const byLava = Math.round(obsidian * 0.7);
  place([byLava, byLava], 'obsidian-shards', (p) => nearLava(p) && spaced(p, 'obsidian-shards', 2), true);
  place([obsidian - byLava, obsidian - byLava], 'obsidian-shards', (p) => b.at(p.x, p.y).made === 'natural' && wallSide(b, p) >= 0 && spaced(p, 'obsidian-shards', 3), true);
  place(d.steamVents, 'steam-vent', (p) => b.at(p.x, p.y).made === 'natural' && spaced(p, 'steam-vent', 4));
  place(d.chains, 'hanging-chain', (p) => nearLava(p) && b.ground(p.x, p.y - 1) === 'lava');
  let bones = between(b.random, d.bones);
  for (const p of ends) {
    if (bones <= 0) break;
    if (free(b, p, true) && b.feature('bone-pile', p.x, p.y, false)) bones--;
  }
  const seam = (p: Point): boolean => wallSide(b, p) >= 0 && b.at(p.x, p.y).made !== 'built';
  const facing = (p: Point): number => AWAY[wallSide(b, p)] ?? 0;
  place(TUNING.oreSeams, 'ore-seam', seam, false, facing);
  place(TUNING.gemSeams, 'gem-in-rock', seam, false, facing);
}
