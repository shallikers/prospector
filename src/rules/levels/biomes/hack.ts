import TUNING from '../../../data/levelGen.json';
import type { Point } from '../../grid';
import { lerpTable } from '../../game/dice';
import { cutArtifactRoom, placeLoneObelisk } from '../artifactRoom';
import type { BiomeGenerator } from '../generator';
import { LevelBuilder, between, type LevelId } from '../level';

/**
 * The stage 0 levels 1 to 18, as Hack made them: rooms joined by passages,
 * with loops (spec section 4.1). The levels must also be drawable in 3D, so
 * every passage has rock or wall on both sides, and a passage meets a room
 * only at a door.
 *
 * The steps: place rooms with rock between them; join them with a minimum
 * spanning tree; add loops where two rooms are close on the map but far
 * apart on foot; dig the passages; prune dead ends, then dig one or two
 * short spurs that hide something; place the stairs, the obelisk's shrine,
 * a chasm, a health well and the traps. Monsters and loose items are placed
 * by the game when it turns this into a level it can play.
 *
 * Features it leaves for the game: 'obelisk', 'brazier' and 'health-well'
 * block their square; 'trap' marks a hidden trap. Items: 'loose-item' marks
 * something hidden at the end of a spur.
 */
export const generator: BiomeGenerator = {
  biome: 'hack',
  variants: ['rooms and passages'],
  build(level: LevelId, _variant: string, seed: number): LevelBuilder {
    return buildHackLevel(typeof level === 'number' ? level : 1, seed);
  },
};

/** A room: its floor squares, the rectangle round them, and whether it is lit. */
interface Room {
  readonly cells: readonly Point[];
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly lit: boolean;
  readonly centre: Point;
}

const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];
const AROUND: readonly Point[] = [...SIDES, { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 }];

/** A value from a depth table in levelGen.json, filled in evenly between its columns. */
function byDepth(table: Readonly<Record<string, number | string>>, depth: number): number {
  return lerpTable(table, depth);
}

/**
 * Build a level. In about one level in a thousand two passages still touch
 * only at a corner that cannot be opened safely; that level is built again
 * from the next seed, so the same seed always gives the same level.
 */
export function buildHackLevel(depth: number, seed: number): LevelBuilder {
  let b = buildOnce(depth, seed);
  for (let retry = 1; retry <= 5 && cornerTouches(b) > 0; retry++) b = buildOnce(depth, (seed + retry * 0x9e3779b1) >>> 0);
  return b;
}

/** Places where two passages touch only at a corner, with rock on both sides between them. */
export function cornerTouches(b: LevelBuilder): number {
  let count = 0;
  for (let y = 0; y < b.height - 1; y++) {
    for (let x = 1; x < b.width - 1; x++) {
      if (b.ground(x, y) !== 'corridor') continue;
      for (const dx of [1, -1]) {
        if (b.ground(x + dx, y + 1) === 'corridor' && b.ground(x + dx, y) === 'rock' && b.ground(x, y + 1) === 'rock') count++;
      }
    }
  }
  return count;
}

function buildOnce(depth: number, seed: number): LevelBuilder {
  const side = Math.round(byDepth(TUNING.side, depth));
  const b = new LevelBuilder(side, side, seed);
  const r = b.random;
  const rooms = placeRooms(b, depth);
  const doors: Point[] = [];
  const links = new Set<string>();
  const linkKey = (a: number, c: number): string => (a < c ? `${a}-${c}` : `${c}-${a}`);

  // Join every room once: a minimum spanning tree over the room centres.
  const inTree = new Set<number>([0]);
  while (inTree.size < rooms.length) {
    let best: [number, number] | null = null;
    let bestDistance = Infinity;
    for (const a of inTree) {
      for (let c = 0; c < rooms.length; c++) {
        if (inTree.has(c)) continue;
        const d = distance(rooms[a]!.centre, rooms[c]!.centre);
        if (d < bestDistance) {
          bestDistance = d;
          best = [a, c];
        }
      }
    }
    if (!best) break;
    inTree.add(best[1]);
    if (join(b, rooms[best[0]]!, rooms[best[1]]!, doors)) links.add(linkKey(best[0], best[1]));
  }

  // Loops: where two rooms are close on the map but far apart on foot.
  const loops = r.int(Math.round(byDepth(TUNING.loopsLeast, depth)), Math.round(byDepth(TUNING.loopsMost, depth)));
  for (let added = 0; added < loops; added++) {
    const walk = walkingDistances(rooms, links);
    let best: [number, number] | null = null;
    let bestRatio = TUNING.passages.loopRatio;
    for (let a = 0; a < rooms.length; a++) {
      for (let c = a + 1; c < rooms.length; c++) {
        if (links.has(linkKey(a, c))) continue;
        const near = distance(rooms[a]!.centre, rooms[c]!.centre);
        if (near > TUNING.passages.loopReach) continue;
        const ratio = (walk[a]![c] ?? Infinity) / near;
        if (ratio >= bestRatio) {
          bestRatio = ratio;
          best = [a, c];
        }
      }
    }
    if (!best) break;
    links.add(linkKey(best[0], best[1]));
    join(b, rooms[best[0]]!, rooms[best[1]]!, doors);
  }

  joinStranded(b, rooms, doors);
  pruneDeadEnds(b);
  placeStairs(b, rooms, depth);

  // The obelisk: in a small walled shrine, or alone at the end of a dead end where no shrine fits.
  const shrine = cutArtifactRoom(b, { large: r.chance(TUNING.shrine.largeChance) });
  const spurs = digSpurs(b);
  let obelisk = shrine !== null;
  const keep = TUNING.keepFromStairsUp;
  if (!obelisk) obelisk = placeLoneObelisk(b, undefined, [b.start, ...(b.exit ? [b.exit] : [])], keep.obelisk) !== null;
  if (!obelisk) {
    const spot = b.freeSquare([b.start], keep.obelisk);
    if (spot) b.feature('obelisk', spot.x, spot.y, true);
  }
  // Each spur end usually hides something: an item or a trap. A trap there is one of the level's traps.
  const taken = new Set(b.features.map((f) => f.y * b.width + f.x));
  let traps = Math.round(byDepth(TUNING.traps, depth));
  for (const end of spurs) {
    if (taken.has(end.y * b.width + end.x) || !r.chance(TUNING.deadEnds.hideChance)) continue;
    if (traps === 0 || r.chance(TUNING.deadEnds.itemShare)) b.items.push({ id: 'loose-item', x: end.x, y: end.y });
    else {
      b.feature('trap', end.x, end.y, false);
      traps--;
    }
  }

  if (r.chance(byDepth(TUNING.chasmChance, depth))) placeChasm(b, rooms);
  if (r.chance(byDepth(TUNING.wellChance, depth))) {
    const spot = b.freeSquare([b.start], keep.well);
    if (spot) b.feature('health-well', spot.x, spot.y, true);
  }
  for (let i = 0; i < traps; i++) {
    const spot = b.freeSquare([b.start, ...(b.exit ? [b.exit] : [])], keep.trap, ['floor', 'corridor']);
    if (spot) b.feature('trap', spot.x, spot.y, false);
  }
  repairCorners(b);
  // Secret doors come last, once nothing else will be placed: a blocking piece never goes beside a door.
  makeSecretDoors(b, doors, byDepth(TUNING.secretDoorShare, depth));
  b.notes.push(`Level ${depth}: ${rooms.length} rooms on a map ${side} squares a side.`);
  return b;
}

function distance(a: Point, c: Point): number {
  return Math.hypot(a.x - c.x, a.y - c.y);
}

/** Place the rooms: rectangles, and now and then a cross or a round room, with rock between them. */
function placeRooms(b: LevelBuilder, depth: number): Room[] {
  const r = b.random;
  const t = TUNING.room;
  const wanted = r.int(Math.round(byDepth(TUNING.roomsLeast, depth)), Math.round(byDepth(TUNING.roomsMost, depth)));
  const irregular = byDepth(TUNING.irregularShare, depth);
  const lit = byDepth(TUNING.litShare, depth);
  const rooms: Room[] = [];
  let tries = 0;
  while (rooms.length < wanted && tries < t.tries) {
    // Several places that fit, and the one farthest from the rooms so far, so rooms spread over the map.
    let best: { cells: Point[]; x: number; y: number; width: number; height: number; gap: number } | null = null;
    for (let found = 0; found < t.candidates && tries < t.tries; tries++) {
      const shape = roomShape(b, irregular);
      const x = r.int(2, b.width - shape.width - 3);
      const y = r.int(2, b.height - shape.height - 3);
      if (!b.isClear({ x: x - 1, y: y - 1, width: shape.width + 2, height: shape.height + 2 }, t.gap)) continue;
      found++;
      const centre = { x: x + shape.width / 2, y: y + shape.height / 2 };
      const gap = Math.min(Infinity, ...rooms.map((room) => distance(room.centre, centre)));
      if (!best || gap > best.gap) best = { ...shape, x, y, gap };
    }
    if (!best) break;
    const isLit = r.chance(lit);
    const placed = best.cells.map((c) => ({ x: best.x + c.x, y: best.y + c.y }));
    for (const c of placed) b.set(c.x, c.y, 'floor', 'built', isLit);
    for (const c of placed) {
      for (const n of AROUND) {
        if (b.ground(c.x + n.x, c.y + n.y) === 'rock') b.set(c.x + n.x, c.y + n.y, 'wall', 'built', isLit);
      }
    }
    const middle = placed[Math.floor(placed.length / 2)]!;
    rooms.push({ cells: placed, x: best.x, y: best.y, width: best.width, height: best.height, lit: isLit, centre: middle });
  }
  return rooms;
}

/** A room's shape: a rectangle, or now and then a cross or a round room, as floor squares from its corner. */
function roomShape(b: LevelBuilder, irregular: number): { cells: Point[]; width: number; height: number } {
  const r = b.random;
  const t = TUNING.room;
  const cells: Point[] = [];
  if (r.chance(irregular)) {
    // An odd size, so the room has a middle square.
    const size = between(r, t.irregularSize) | 1;
    const middle = (size - 1) / 2;
    const round = r.chance(t.roundShare);
    const arm = Math.max(1, Math.round(size / 6));
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - middle;
        const dy = y - middle;
        const inside = round ? dx * dx + dy * dy <= (middle + 0.5) * (middle + 0.5) : Math.abs(dx) <= arm || Math.abs(dy) <= arm;
        if (inside) cells.push({ x, y });
      }
    }
    return { cells, width: size, height: size };
  }
  const width = between(r, t.width);
  const height = between(r, t.height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) cells.push({ x, y });
  return { cells, width, height };
}

/**
 * Where a passage leaves a room: a wall square on a straight side of the
 * room, not a corner, with rock outside it and no door next to it. The one
 * nearest to `toward` is chosen, with a little chance in it.
 */
function doorSpots(b: LevelBuilder, room: Room, toward: Point): { door: Point; out: Point }[] {
  const inRoom = new Set(room.cells.map((c) => c.y * b.width + c.x));
  const options: { door: Point; out: Point; score: number }[] = [];
  for (const c of room.cells) {
    for (const s of SIDES) {
      const door = { x: c.x + s.x, y: c.y + s.y };
      const out = { x: door.x + s.x, y: door.y + s.y };
      if (b.ground(door.x, door.y) !== 'wall' || !b.interior(out.x, out.y)) continue;
      if (b.ground(out.x, out.y) !== 'rock' && b.ground(out.x, out.y) !== 'corridor') continue;
      // Not a corner: the squares either side along the wall are wall too.
      const along = { x: s.y, y: s.x };
      const left = { x: door.x + along.x, y: door.y + along.y };
      const right = { x: door.x - along.x, y: door.y - along.y };
      if (b.ground(left.x, left.y) !== 'wall' || b.ground(right.x, right.y) !== 'wall') continue;
      if (inRoom.has(left.y * b.width + left.x) || inRoom.has(right.y * b.width + right.x)) continue;
      // No door already beside it, so doors never sit side by side.
      if (AROUND.some((n) => isDoorway(b.ground(door.x + n.x, door.y + n.y)))) continue;
      options.push({ door, out, score: distance(out, toward) + b.random.next() * 3 });
    }
  }
  options.sort((a, c) => a.score - c.score);
  return options;
}

function isDoorway(ground: string): boolean {
  return ground === 'door' || ground === 'secretDoor';
}

/** Join two rooms with a dug passage, door to door, trying the best few doors on each. Returns false if no way could be dug. */
function join(b: LevelBuilder, a: Room, c: Room, doors: Point[]): boolean {
  for (const from of doorSpots(b, a, c.centre).slice(0, 4)) {
    for (const to of doorSpots(b, c, a.centre).slice(0, 4)) {
      if (!digPassage(b, from.out, to.out)) continue;
      b.set(from.door.x, from.door.y, 'door', 'built');
      b.set(to.door.x, to.door.y, 'door', 'built');
      doors.push(from.door, to.door);
      return true;
    }
  }
  return false;
}

/** Join any room left cut off to the nearest room that is joined up, so no room is stranded. */
function joinStranded(b: LevelBuilder, rooms: readonly Room[], doors: Point[]): void {
  for (let guard = 0; guard < rooms.length; guard++) {
    const reach = b.distances(rooms[0]!.centre);
    const joined = rooms.filter((room) => reach.has(room.centre.y * b.width + room.centre.x));
    const stranded = rooms.filter((room) => !joined.includes(room));
    if (stranded.length === 0) return;
    const lost = stranded[0]!;
    const nearest = [...joined].sort((x, y) => distance(x.centre, lost.centre) - distance(y.centre, lost.centre));
    if (!nearest.some((room) => join(b, lost, room, doors))) return;
  }
}

/** Whether every square that could be walked on can still be reached from the first. */
function allJoined(b: LevelBuilder): boolean {
  const blocked = new Set(b.features.filter((f) => f.blocks).map((f) => f.y * b.width + f.x));
  const open = b.walkable().filter((p) => !blocked.has(p.y * b.width + p.x));
  const first = open[0];
  return !first || b.distances(first).size === open.length;
}

/**
 * Dig a winding passage through rock from one square to another, by the
 * cheapest way. It follows passages already dug, keeps off room walls where
 * it can, and keeps a square of rock between itself and other passages it
 * does not join, so passages stay one square wide.
 */
function digPassage(b: LevelBuilder, from: Point, to: Point): boolean {
  const w = b.width;
  const size = w * b.height;
  const cost = new Float64Array(size).fill(Infinity);
  const back = new Int32Array(size).fill(-1);
  const start = from.y * w + from.x;
  const goal = to.y * w + to.x;
  const wander = TUNING.passages.wander;
  const noise = new Float64Array(size);
  for (let i = 0; i < size; i++) noise[i] = b.random.next() * wander * 2;
  const open: number[] = [start];
  cost[start] = 0;
  const estimate = (k: number): number => (cost[k] ?? Infinity) + Math.abs((k % w) - to.x) + Math.abs(Math.floor(k / w) - to.y);
  while (open.length > 0) {
    // A plain list is quick enough for maps of 64 a side.
    let bestIndex = 0;
    for (let i = 1; i < open.length; i++) if (estimate(open[i]!) < estimate(open[bestIndex]!)) bestIndex = i;
    const here = open.splice(bestIndex, 1)[0]!;
    if (here === goal) break;
    const hx = here % w;
    const hy = Math.floor(here / w);
    for (const s of SIDES) {
      const x = hx + s.x;
      const y = hy + s.y;
      const k = y * w + x;
      const ground = b.ground(x, y);
      if (!b.interior(x, y) || (ground !== 'rock' && ground !== 'corridor')) continue;
      let step = ground === 'corridor' ? 0.5 : 1 + (noise[k] ?? 0);
      if (ground === 'rock') {
        // Keep off room walls, and away from passages it is not joining.
        if (SIDES.some((n) => b.ground(x + n.x, y + n.y) === 'wall') && k !== goal) step += 1.5;
        if (AROUND.some((n) => b.ground(x + n.x, y + n.y) === 'corridor' && (x + n.x) + (y + n.y) * w !== here)) step += 2;
        // Touching another passage only at a corner is worst of all: there is no rock between them.
        const corner = AROUND.slice(4).some(
          (n) => b.ground(x + n.x, y + n.y) === 'corridor' && b.ground(x + n.x, y) === 'rock' && b.ground(x, y + n.y) === 'rock' ,
        );
        if (corner) step += TUNING.passages.cornerCost;
      }
      const next = (cost[here] ?? Infinity) + step;
      if (next < (cost[k] ?? Infinity)) {
        if (!Number.isFinite(cost[k] ?? Infinity)) open.push(k);
        cost[k] = next;
        back[k] = here;
      }
    }
  }
  if (!Number.isFinite(cost[goal] ?? Infinity)) return false;
  for (let k = goal; k !== -1; k = back[k] ?? -1) {
    const x = k % w;
    const y = Math.floor(k / w);
    if (b.ground(x, y) === 'rock') b.set(x, y, 'corridor', 'dug', false);
  }
  return true;
}

/** Steps between rooms along the passages joined so far, by the rooms' centres. */
function walkingDistances(rooms: readonly Room[], links: ReadonlySet<string>): number[][] {
  const n = rooms.length;
  const d = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)));
  for (const link of links) {
    const [a, c] = link.split('-').map(Number) as [number, number];
    const step = distance(rooms[a]!.centre, rooms[c]!.centre);
    d[a]![c] = d[c]![a] = step;
  }
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const through = d[i]![k]! + d[k]![j]!;
        if (through < d[i]![j]!) d[i]![j] = through;
      }
    }
  }
  return d;
}

/** Fill in passages that lead nowhere, and turn doors that open onto rock back into wall. */
function pruneDeadEnds(b: LevelBuilder): void {
  for (let changed = true; changed; ) {
    changed = false;
    for (let y = 1; y < b.height - 1; y++) {
      for (let x = 1; x < b.width - 1; x++) {
        const ground = b.ground(x, y);
        if (ground !== 'corridor' && !isDoorway(ground)) continue;
        const ways = SIDES.filter((s) => {
          const g = b.ground(x + s.x, y + s.y);
          return g !== 'rock' && g !== 'wall';
        }).length;
        if (ground === 'corridor' && ways <= 1) {
          b.set(x, y, 'rock', 'natural', false);
          changed = true;
        } else if (isDoorway(ground) && ways <= 1) {
          b.set(x, y, 'wall', 'built');
          changed = true;
        }
      }
    }
  }
}

/**
 * Where two passages touch only at a corner, open one of the two squares
 * between them, so passages always have rock or wall on both sides and
 * there is no diagonal squeeze from one to the other. The square chosen
 * must not make a passage two wide or touch a room.
 */
function repairCorners(b: LevelBuilder): void {
  const passage = (x: number, y: number): boolean => b.ground(x, y) === 'corridor';
  const safe = (x: number, y: number): boolean => {
    if (b.ground(x, y) !== 'rock' || !b.interior(x, y)) return false;
    if (SIDES.some((s) => b.ground(x + s.x, y + s.y) === 'floor')) return false;
    // No 2 by 2 block of passage once it is opened.
    for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) {
      const block = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([ax, ay]) => [x + dx + ax!, y + dy + ay!] as const);
      if (block.every(([bx, by]) => (bx === x && by === y) || passage(bx, by))) return false;
    }
    return true;
  };
  for (let y = 1; y < b.height - 2; y++) {
    for (let x = 1; x < b.width - 1; x++) {
      for (const dx of [1, -1]) {
        if (!passage(x, y) || !passage(x + dx, y + 1)) continue;
        if (b.ground(x + dx, y) !== 'rock' || b.ground(x, y + 1) !== 'rock') continue;
        if (safe(x + dx, y)) b.set(x + dx, y, 'corridor', 'dug', false);
        else if (safe(x, y + 1)) b.set(x, y + 1, 'corridor', 'dug', false);
      }
    }
  }
}

function makeSecretDoors(b: LevelBuilder, doors: readonly Point[], share: number): void {
  for (const d of doors) if (b.ground(d.x, d.y) === 'door' && b.random.chance(share)) b.set(d.x, d.y, 'secretDoor', 'built');
}

/** The stairs up in one room; one to three stairs down in other rooms, far from the stairs up. */
function placeStairs(b: LevelBuilder, rooms: readonly Room[], depth: number): void {
  const r = b.random;
  const freeCell = (room: Room): Point => {
    const cells = room.cells.filter((c) => SIDES.every((s) => !isDoorway(b.ground(c.x + s.x, c.y + s.y))));
    return r.pick(cells.length > 0 ? cells : room.cells);
  };
  const upRoom = r.pick(rooms);
  const up = freeCell(upRoom);
  b.set(up.x, up.y, 'stairsUp');
  b.start = up;
  const steps = b.distances(up);
  const reach = (room: Room): number => steps.get(room.centre.y * b.width + room.centre.x) ?? -1;
  const longest = Math.max(...rooms.map(reach));
  let far = rooms.filter((room) => room !== upRoom && reach(room) >= longest * TUNING.stairsDownApart.value);
  if (far.length === 0) far = rooms.filter((room) => room !== upRoom);
  const count = Math.min(far.length, r.int(1, Math.round(byDepth(TUNING.stairsDownMost, depth))));
  b.exit = null;
  for (const room of r.shuffle(far).slice(0, count)) {
    const down = freeCell(room);
    b.set(down.x, down.y, 'stairsDown');
    b.exit ??= down;
  }
}

/**
 * Dig one or two short spurs off the passages, each ending in rock: the
 * dead ends left on purpose. Returns the far end of each.
 */
function digSpurs(b: LevelBuilder): Point[] {
  const r = b.random;
  const t = TUNING.deadEnds;
  const ends: Point[] = [];
  const wanted = between(r, t.count);
  const corridors = r.shuffle(b.walkable().filter((p) => b.ground(p.x, p.y) === 'corridor'));
  for (const start of corridors) {
    if (ends.length >= wanted) break;
    for (const s of r.shuffle(SIDES)) {
      const length = between(r, t.spurLength);
      const path: Point[] = [];
      let ok = true;
      for (let i = 1; i <= length && ok; i++) {
        const p = { x: start.x + s.x * i, y: start.y + s.y * i };
        // Each square of the spur, and the rock beyond its end, must have only rock beside it.
        const across = { x: s.y, y: s.x };
        const sides = [p, { x: p.x + across.x, y: p.y + across.y }, { x: p.x - across.x, y: p.y - across.y }, { x: p.x + s.x, y: p.y + s.y }];
        if (i > 1) sides.push({ x: p.x + across.x - s.x, y: p.y + across.y - s.y }, { x: p.x - across.x - s.x, y: p.y - across.y - s.y });
        sides.push({ x: p.x + across.x + s.x, y: p.y + across.y + s.y }, { x: p.x - across.x + s.x, y: p.y - across.y + s.y });
        if (!b.interior(p.x, p.y) || sides.some((q) => !b.interior(q.x, q.y) || b.ground(q.x, q.y) !== 'rock')) ok = false;
        else path.push(p);
      }
      if (!ok || path.length < (t.spurLength[0] ?? 1)) continue;
      for (const p of path) b.set(p.x, p.y, 'corridor', 'dug', false);
      ends.push(path[path.length - 1]!);
      break;
    }
  }
  return ends;
}

/** A small chasm in a room without stairs, never cutting the stairs apart. */
function placeChasm(b: LevelBuilder, rooms: readonly Room[]): void {
  const r = b.random;
  const quiet = rooms.filter((room) => room.cells.every((c) => b.ground(c.x, c.y) === 'floor'));
  if (quiet.length === 0) return;
  const room = r.pick(quiet);
  const inRoom = new Set(room.cells.map((c) => c.y * b.width + c.x));
  const wanted = between(r, TUNING.chasm.size);
  const taken = new Set([...b.features, ...b.items].map((p) => p.y * b.width + p.x));
  const first = r.pick(room.cells);
  const queue = [first];
  const seen = new Set([first.y * b.width + first.x]);
  let made = 0;
  for (let i = 0; i < queue.length && made < wanted; i++) {
    const p = queue[i]!;
    const k = p.y * b.width + p.x;
    // Not beside a door, so every doorway stays usable.
    const nearDoor = AROUND.some((n) => isDoorway(b.ground(p.x + n.x, p.y + n.y)));
    if (!nearDoor && !taken.has(k) && b.ground(p.x, p.y) === 'floor') {
      // A chasm square goes in only where it cuts nothing off.
      b.set(p.x, p.y, 'chasm');
      if (allJoined(b)) made++;
      else b.set(p.x, p.y, 'floor');
    }
    for (const s of r.shuffle(SIDES)) {
      const q = { x: p.x + s.x, y: p.y + s.y };
      const qk = q.y * b.width + q.x;
      if (inRoom.has(qk) && !seen.has(qk)) {
        seen.add(qk);
        queue.push(q);
      }
    }
  }
}
