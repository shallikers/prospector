import TUNING from '../../../data/levels/fire-deep.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between, centreOf, type Rect } from '../level';
import { SIDES, Spaces, blob, burrow, portToward, spur, type Space, type SpaceKind } from './fireDeep/carve';

/**
 * The Fire Deep, levels 17 and 18: small hot chambers in black rock, joined
 * by winding tunnels. Lava runs in narrow channels through some chambers,
 * crossed by bridges of black rock. Straight dug workings, the gnomes' and
 * the forge builders', give contrast. Lava lights the squares beside it
 * red, so this is brighter than the Darkness above.
 *
 * Each variant has one set piece at most: lava lake, a cavern split by a
 * lake of lava with bridges across; volcano vent, a cavern with a ring of
 * lava round a raised core; the forge, a built hall with a lava channel in
 * the floor and more dug workings round it.
 *
 * Set pieces anywhere: the fire trader's shop, now and then, and gem seams
 * in the hot rock. Lava never cuts the stairs apart: every crossing is a bridge.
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
    if (variant === 'volcano vent') note = vent(b, spaces);
    else if (variant === 'the forge') note = forgeHall(b, spaces, halls);
    else note = lake(b, spaces);
    const workings = place(b, spaces, 'dug', between(b.random, variant === 'the forge' ? TUNING.workings.forgeCount : TUNING.workings.count), TUNING.workings);
    const chambers = place(b, spaces, 'natural', between(b.random, TUNING.chambers.count), TUNING.chambers);
    const channels = lavaChannels(b, spaces);
    join(b, spaces);
    const ends = deadEnds(b, spaces);
    const shop = b.random.chance(TUNING.shop.chance) ? fireShop(b, spaces) : null;
    b.connect({ wander: 0.3, made: 'natural' });
    stairs(b, spaces);
    if (shop) dressShop(b, shop);
    glow(b);
    dressHalls(b, halls);
    dress(b);
    b.notes.push(
      `The Fire Deep, ${variant}: ${note}`,
      `${chambers} small chambers and ${workings} dug workings, joined by winding tunnels, with ${ends} dead ends.`,
      channels > 0 ? `Lava runs through ${channels} of the chambers in narrow channels, each with a bridge.` : 'No lava channels in the chambers this time.',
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

/** The set piece's spot: somewhere round the middle third of the level. */
function middleSpot(b: LevelBuilder, width: number, height: number): Rect {
  const x = Math.floor((b.width - width) / 2) + b.random.int(-Math.floor(b.width / 6), Math.floor(b.width / 6));
  const y = Math.floor((b.height - height) / 2) + b.random.int(-2, 2);
  return { x, y, width, height };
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
      rect = findSpot(b, spaces, width, height, t.gap, 25, zone);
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

/**
 * Join the chambers: each to its nearest neighbour already joined, then a
 * few extra links between near chambers so there are loops. Links to dug
 * or built spaces are straight galleries; the rest are winding tunnels.
 */
function join(b: LevelBuilder, spaces: Spaces): void {
  const list = spaces.list.filter((s) => s.kind !== 'shop');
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
  const loops = between(b.random, TUNING.loops);
  const pool = b.random.shuffle(extras.slice(0, loops * 3));
  for (const link of links) linkSpaces(b, spaces, link[0], link[1]);
  let made = 0;
  for (const link of pool) {
    if (made >= loops) break;
    if (linkSpaces(b, spaces, link[0], link[1])) made++;
  }
}

/** One passage between two chambers. Returns false if no way through the rock was found. */
function linkSpaces(b: LevelBuilder, spaces: Spaces, p: Space, q: Space): boolean {
  const from = portToward(b, spaces, p, centreOf(q.rect));
  const to = portToward(b, spaces, q, centreOf(p.rect));
  if (!from || !to) return false;
  const straight = p.kind === 'dug' || q.kind === 'dug' || p.kind === 'built' || q.kind === 'built';
  const t = TUNING.tunnels;
  const made = straight ? 'dug' : 'natural';
  const options = straight ? { wander: t.galleryWander, turnCost: t.galleryTurnCost, made } as const : { wander: t.wander, turnCost: 0, made } as const;
  const ends = [p.id, q.id];
  // Winding tunnels go by way of a point off to one side, so they bend.
  const length = Math.abs(from.x - to.x) + Math.abs(from.y - to.y);
  if (!straight && length > t.bendBeyond) {
    const mid = { x: Math.round((from.x + to.x) / 2), y: Math.round((from.y + to.y) / 2) };
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const scale = b.random.int(-t.bend, t.bend) / Math.max(1, Math.hypot(dx, dy));
    const way = { x: Math.round(mid.x - dy * scale), y: Math.round(mid.y + dx * scale) };
    if (b.interior(way.x, way.y) && b.ground(way.x, way.y) === 'rock' && spaces.owner(way.x, way.y) < 0 && clearOfSpaces(b, spaces, way, ends)) {
      if (burrow(b, spaces, from, way, ends, options) && burrow(b, spaces, way, to, ends, options)) return true;
    }
  }
  return burrow(b, spaces, from, to, ends, options);
}

/** Whether no chamber but the given ones touches a square. */
function clearOfSpaces(b: LevelBuilder, spaces: Spaces, p: Point, ends: readonly number[]): boolean {
  return NEIGHBOURS.every((n) => {
    const owner = spaces.owner(p.x + n.x, p.y + n.y);
    return owner < 0 || ends.includes(owner);
  }) && p.x > MARGIN && p.y > MARGIN && p.x < b.width - MARGIN - 1 && p.y < b.height - MARGIN - 1;
}

/** Dead-end side passages off the tunnels: good places for something left behind. */
function deadEnds(b: LevelBuilder, spaces: Spaces): number {
  const t = TUNING.deadEnds;
  let made = 0;
  const wanted = between(b.random, t.count);
  const tunnels = b.random.shuffle(b.walkable().filter((p) => b.ground(p.x, p.y) === 'corridor'));
  const starts: Point[] = [];
  for (const p of tunnels) {
    if (made >= wanted) break;
    if (starts.some((s) => Math.abs(s.x - p.x) + Math.abs(s.y - p.y) < t.apart)) continue;
    const dug = b.at(p.x, p.y).made === 'dug';
    if (spur(b, spaces, p, between(b.random, t.length), dug ? 'dug' : 'natural', dug ? 0 : t.bend)) {
      starts.push(p);
      made++;
    }
  }
  return made;
}

/** The lava lake: one cavern split by a lake of lava, with black rock bridges across, one by way of an island. */
function lake(b: LevelBuilder, spaces: Spaces): string {
  const t = TUNING.lake;
  const rect = middleSpot(b, t.width, t.height);
  blob(b, rect, t.roughness, 'natural');
  const c = centreOf(rect);
  const rx = rect.width * t.lakeShare / 2;
  // The lake runs the cavern's full height, so the only ways across are the bridges.
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      const bulge = 1 - Math.abs(y - c.y) / rect.height;
      if (b.ground(x, y) === 'floor' && Math.abs(x - c.x) <= rx * bulge + b.random.next() * t.ragged) b.set(x, y, 'lava', LAVA_MADE, false);
    }
  }
  const rows = b.random.shuffle([...Array(rect.height - 2).keys()].map((i) => rect.y + 1 + i));
  let bridges = 0;
  const used: number[] = [];
  for (const y of rows) {
    if (bridges >= between(b.random, t.bridges)) break;
    if (used.some((u) => Math.abs(u - y) < 2)) continue;
    if (bridgeRow(b, y, rect)) {
      used.push(y);
      bridges++;
    }
  }
  // An island where the first bridge crosses the middle.
  const first = used[0];
  if (first !== undefined && b.random.chance(t.islandChance)) {
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 1]) if (b.ground(c.x + dx, first + dy) === 'lava') b.set(c.x + dx, first + dy, 'floor', 'natural', false);
    if (b.ground(c.x, first) === 'bridge') b.set(c.x, first, 'floor', 'natural', false);
  }
  spaces.add('set-piece', rect);
  return `A cavern split by a lake of lava, with ${bridges} bridge${bridges === 1 ? '' : 's'} across${b.ground(c.x, (first ?? c.y) - 1) === 'floor' && first !== undefined ? ', one by way of an island' : ''}.`;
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

/** The volcano vent: a cavern with a raised core inside a ring of lava, bridges across, steam vents round it. */
function vent(b: LevelBuilder, spaces: Spaces): string {
  const t = TUNING.vent;
  const rect = middleSpot(b, t.width, t.height);
  const c = centreOf(rect);
  const rx = rect.width / 2;
  const ry = rect.height / 2;
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      const d = Math.sqrt(((x - c.x) / rx) ** 2 + ((y - c.y) / ry) ** 2);
      if (d > 1 + (b.random.next() - 0.5) * t.roughness) continue;
      if (d <= t.core) b.set(x, y, 'floor', 'natural', true);
      else if (d <= t.ring) b.set(x, y, 'lava', LAVA_MADE, false);
      else b.set(x, y, 'floor', 'natural', false);
    }
  }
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
  spaces.add('set-piece', rect);
  let vents = between(b.random, t.steamVents);
  for (const p of b.random.shuffle(spaces.squares(spaces.list[0] as Space))) {
    if (vents <= 0) break;
    if (b.ground(p.x, p.y) !== 'floor' || b.features.some((f) => Math.abs(f.x - p.x) + Math.abs(f.y - p.y) < 3)) continue;
    b.feature('steam-vent', p.x, p.y, false);
    vents--;
  }
  return `A cavern with a raised core inside a ring of lava, crossed by ${made} bridge${made === 1 ? '' : 's'}, steam venting round it.`;
}

/** The forge: one built hall with a lava channel across its floor and a built crossing. */
function forgeHall(b: LevelBuilder, spaces: Spaces, halls: Rect[]): string {
  const t = TUNING.forge;
  const hall = middleSpot(b, t.hallWidth, t.hallHeight);
  b.room(hall, true, 'built');
  const mid = hall.y + Math.floor(hall.height / 2);
  // The channel runs wall to wall, so the crossing is the only way from one half to the other.
  for (let x = hall.x; x < hall.x + hall.width; x++) b.set(x, mid, 'lava', 'built', true);
  const crossings = between(b.random, t.crossings);
  const spots = b.random.shuffle([...Array(hall.width - 2).keys()].map((i) => hall.x + 1 + i));
  for (const x of spots.slice(0, crossings)) b.set(x, mid, 'bridge', 'built', true);
  spaces.add('built', hall);
  halls.push(hall);
  return 'The forge builders\' hall, with a lava channel across its floor, and their straight workings round it.';
}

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

/** Lava glows red: it and every square beside it are lit. */
function glow(b: LevelBuilder): void {
  const lava: Point[] = [];
  for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) if (b.ground(x, y) === 'lava') lava.push({ x, y });
  for (const p of lava) {
    b.light(p.x, p.y, true);
    for (const n of NEIGHBOURS) if (b.ground(p.x + n.x, p.y + n.y) !== 'rock') b.light(p.x + n.x, p.y + n.y, true);
  }
}

/** Whether nothing stands on a square, it is plain floor, and it is not beside the stairs. */
function free(b: LevelBuilder, p: Point): boolean {
  if (b.ground(p.x, p.y) !== 'floor') return false;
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

/** Steam vents, obsidian shards by the lava, and ore and gem seams in the hot rock. */
function dress(b: LevelBuilder): void {
  const spots = b.random.shuffle(b.walkable());
  const nearLava = (p: Point): boolean => NEIGHBOURS.some((n) => b.ground(p.x + n.x, p.y + n.y) === 'lava');
  const wallSide = (p: Point): number => SIDES.findIndex((s) => b.ground(p.x + s.x, p.y + s.y) === 'rock');
  // Turned to face away from the rock: rock east, west, south, north.
  const turns = [3, 1, 2, 0];
  const place = (count: readonly number[], id: string, ok: (p: Point) => boolean, blocks = false, turn: (p: Point) => number = () => 0): void => {
    let left = between(b.random, count);
    for (const p of spots) {
      if (left <= 0) return;
      if (!free(b, p) || !ok(p)) continue;
      if (b.feature(id, p.x, p.y, blocks, turn(p))) left--;
    }
  };
  place(TUNING.steamVents, 'steam-vent', (p) => b.at(p.x, p.y).made === 'natural');
  place(TUNING.obsidian, 'obsidian-shards', nearLava);
  const seam = (p: Point): boolean => wallSide(p) >= 0 && b.at(p.x, p.y).made !== 'built';
  const facing = (p: Point): number => turns[wallSide(p)] ?? 0;
  place(TUNING.oreSeams, 'ore-seam', seam, false, facing);
  place(TUNING.gemSeams, 'gem-in-rock', seam, false, facing);
}
