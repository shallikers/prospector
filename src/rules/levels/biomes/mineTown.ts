import TUNING from '../../../data/levels/mine-town.json';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, between, centreOf, isWalkable, type LevelId, type Made, type Rect } from '../level';
import { cut, doorwaysOf, drift, squaresOf, type CutOptions } from './oldMine/digging';
import { Mine, link, type Kind as WorkingKind, type Tree, type Working } from './oldMine/workings';

/**
 * The Mine Town, level 5: where the gnome miners still live. Two 2-wide
 * main streets run the length of the town through the rock, with side
 * streets crossing between them. Small built houses and shops stand off
 * the streets, each with its door on the street. One market square holds
 * the town well. Narrow lanes cut between the blocks of houses, and dug
 * passages lead out of each end of the town to the chambers that hold the
 * stairs. Old mine workings fill the rock above, below and beside the town,
 * laid out as in the Old Mine. The town is the last well-lit place.
 *
 * Variants: a market town, with several shops; a chapel town, with an altar
 * in a chapel; an overrun town, barricaded and half wrecked by the hostiles
 * who hold it; a burnt town, mostly ruined, with fewer lights left burning.
 */
export const generator: BiomeGenerator = {
  biome: 'mine-town',
  variants: ['market town', 'chapel town', 'overrun town', 'burnt town'],
  build(_level: LevelId, variant: string, seed: number): LevelBuilder {
    const b = new LevelBuilder(TUNING.width, TUNING.height, seed);
    const town = layStreets(b);
    const houses = buildHouses(b, town);
    backLane(b, town);
    const chambers = outerChambers(b, town);
    cutLanes(b, town);
    for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) if (b.ground(x, y) !== 'rock') b.light(x, y, true);
    const mine = new Mine(b, TUNING.workings, townBox(houses, town));
    const workings = oldWorkings(b, mine, town, chambers);
    b.connect({ wander: 0.2, made: 'dug' });
    placeStairs(b, chambers);
    const rails = workings.rail ? mine.layTrack(workings.rail, variant !== 'market town' && variant !== 'chapel town') : new Set<number>();

    // Who lives where: shops first, then the chapel, then homes.
    const byRoom = [...houses].sort((p, q) => area(q.inside) - area(p.inside));
    const shopCount = between(b.random, (TUNING.shops as Record<string, number[]>)[variant] ?? [1, 1]);
    const roomy = byRoom.filter((h) => h.inside.width >= 3 && h.inside.height >= 3);
    if (variant === 'chapel town' && roomy[0]) roomy.shift()!.kind = 'chapel';
    // Roomy houses make the best shops; smaller ones make up the number, so every town has at least one.
    const homes = [...b.random.shuffle(roomy), ...byRoom].filter((h, i, all) => h.kind === 'home' && all.indexOf(h) === i);
    for (const house of homes.slice(0, shopCount)) house.kind = 'shop';

    const lampChance = variant === 'burnt town' ? 0.3 : 1;
    // Every blocking piece below is checked by leavesAllJoined, which keeps every walkable square,
    // the stairs down among them, reachable from the stairs up. That is stricter than the builder's
    // own check that the stairs stay joined, which walks the whole map again for each piece, so the
    // builder's check is set aside until the town is furnished.
    const exit = b.exit;
    b.exit = null;
    if (variant === 'burnt town') burn(b, houses, town);
    if (variant === 'overrun town') overrun(b, houses, town);
    market(b, town.market);
    for (const house of houses) furnish(b, house, lampChance);
    dressChambers(b, chambers, lampChance);
    dressWorkings(b, workings.list, rails, lampChance);
    b.exit = exit;
    lightTheStreets(b, town, lampChance);
    if (variant === 'burnt town') relight(b);

    const shops = houses.filter((h) => h.kind === 'shop').length;
    const what: Record<string, string> = {
      'market town': `a busy market with ${shops} shops`,
      'chapel town': 'an altar stands in the chapel',
      'overrun town': 'hostiles hold the streets behind barricades, and the gnomes hide in what is left of their houses',
      'burnt town': 'most houses are ruins, and only a few lamps still burn',
    };
    b.notes.push(
      `The Mine Town, ${variant}: ${what[variant] ?? variant}.`,
      `${houses.length} houses and ${shops} shop${shops === 1 ? '' : 's'} stand off ${town.streets.length} streets. Narrow lanes run between them. The town well is in the market square.`,
      `Old workings lie all round the town: ${workings.chambers} small dug chamber${workings.chambers === 1 ? '' : 's'}, joined by long narrow passages, with ${workings.loops === 1 ? '1 way' : `${workings.loops} ways`} round and ${workings.deadEnds} dead end${workings.deadEnds === 1 ? '' : 's'}. Some of them are dark.`,
    );
    return b;
  },
};

type Kind = 'home' | 'shop' | 'chapel';

interface House {
  /** The floor inside the walls. */
  readonly inside: Rect;
  readonly door: Point;
  /** One step from the door into the house. */
  readonly inward: Point;
  kind: Kind;
  ruined: boolean;
}

interface Chamber extends Rect {
  readonly role: 'up' | 'down' | 'store';
}

interface Street {
  readonly rect: Rect;
  readonly horizontal: boolean;
}

interface Town {
  readonly streets: Street[];
  readonly market: Rect;
  /** Every street and market square, for dressing and wreckage. */
  readonly paved: Point[];
  /** The first rows of the two main streets. */
  readonly upper: number;
  readonly lower: number;
  /** The row of the back lane between the houses of the two main streets. */
  readonly back: number;
  readonly left: number;
  readonly right: number;
}

const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

const lanes = (extra: Partial<CutOptions> = {}): CutOptions => ({
  bend: TUNING.bendCost,
  beside: TUNING.besideCost,
  wander: TUNING.wander,
  lit: true,
  ...extra,
});

function area(rect: Rect): number {
  return rect.width * rect.height;
}

function inRect(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && y >= rect.y && x < rect.x + rect.width && y < rect.y + rect.height;
}

/**
 * Two main streets the length of the town, side streets between them, and
 * the market square where the middle side street meets a main street.
 */
function layStreets(b: LevelBuilder): Town {
  const left = TUNING.townMargin;
  const right = b.width - 1 - TUNING.townMargin;
  const upper = between(b.random, TUNING.firstStreetRow);
  const lower = Math.min(b.height - 8, upper + 2 + between(b.random, TUNING.middleBand));
  const back = upper + 2 + Math.floor((lower - upper - 3) / 2);
  const streets: Street[] = [];
  const pave = (rect: Rect, made: Made): void => {
    b.fill(rect, 'floor', made, true);
  };
  for (const y of [upper, lower]) {
    const x = left + b.random.int(0, 2);
    const rect = { x, y, width: right - b.random.int(0, 2) - x + 1, height: 2 };
    pave(rect, 'built');
    streets.push({ rect, horizontal: true });
  }
  const count = between(b.random, TUNING.sideStreets);
  const xs: number[] = [];
  for (let i = 0; i < count; i++) xs.push(Math.round(left + ((i + 1) * (right - left)) / (count + 1)) + b.random.int(-2, 2));
  const middle = xs[Math.floor(count / 2)] ?? Math.floor(b.width / 2);
  for (const x of xs) {
    const rect = { x, y: upper + 2, width: 2, height: lower - upper - 2 };
    pave(rect, x !== middle && b.random.chance(TUNING.dugStreetChance) ? 'dug' : 'built');
    streets.push({ rect, horizontal: false });
  }
  // The market square sits across one main street, where the middle side street joins it,
  // clear of the other side streets so it stays one square of its own.
  const at = xs.indexOf(middle);
  const lo = at > 0 ? (xs[at - 1] ?? left) + 4 : left + 1;
  const hi = at < xs.length - 1 ? (xs[at + 1] ?? right) - 3 : right - 1;
  const width = Math.max(4, Math.min(between(b.random, TUNING.marketWidth), hi - lo + 1));
  const height = between(b.random, TUNING.marketHeight);
  const onUpper = b.random.chance(0.5);
  // Most of the square lies on the side street's side, so it reads as a square and not a bulge.
  const extra = height - 2;
  const inward = Math.min(extra, Math.ceil(extra / 2) + b.random.int(0, 1));
  const y = onUpper ? upper - (extra - inward) : lower - inward;
  const x = Math.max(lo, Math.min(hi - width + 1, middle + 1 - Math.floor(width / 2)));
  const market = { x, y, width, height };
  pave(market, 'built');
  const paved = [...streets.flatMap((s) => squaresOf(s.rect)), ...squaresOf(market)];
  return { streets, market, paved, upper, lower, back, left, right };
}

/** Whether a house's outer rectangle is solid rock, with nothing open round it but the street it faces. */
function plotIsFree(b: LevelBuilder, rect: Rect, keepClear: number): boolean {
  if (keepClear >= rect.y && keepClear < rect.y + rect.height) return false;
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) if (!b.interior(x, y) || b.ground(x, y) !== 'rock') return false;
  }
  return true;
}

/** Houses along both sides of every street, their walls on the street and their doors onto it. */
function buildHouses(b: LevelBuilder, town: Town): House[] {
  const houses: House[] = [];
  // Side streets first, so their corners get houses, then the main streets.
  const order = [...town.streets].sort((p, q) => Number(p.horizontal) - Number(q.horizontal));
  for (const street of order) {
    for (const facing of [-1, 1]) {
      const { rect } = street;
      const start = street.horizontal ? rect.x : rect.y;
      const end = street.horizontal ? rect.x + rect.width : rect.y + rect.height;
      // For the main streets, the room the houses have between them and the next street or the map's edge.
      let room = between(b.random, TUNING.houseDepth);
      // Houses between the main streets stop short of the back lane.
      if (street.horizontal && rect.y === town.upper && facing > 0) room = town.back - town.upper - 2;
      if (street.horizontal && rect.y === town.lower && facing < 0) room = town.lower - town.back - 1;
      let at = start + b.random.int(0, 2);
      while (at < end) {
        const length = between(b.random, TUNING.houseWidth);
        const depth = Math.min(room, between(b.random, TUNING.houseDepth));
        if (depth < 4) break;
        if (at + length > end) {
          at++;
          continue;
        }
        const outer = street.horizontal
          ? { x: at, y: facing < 0 ? rect.y - depth : rect.y + rect.height, width: length, height: depth }
          : { x: facing < 0 ? rect.x - depth : rect.x + rect.width, y: at, width: depth, height: length };
        if (!plotIsFree(b, outer, street.horizontal ? -1 : town.back)) {
          at++;
          continue;
        }
        const inside = { x: outer.x + 1, y: outer.y + 1, width: outer.width - 2, height: outer.height - 2 };
        b.room(inside, true, 'built');
        // The door is on the street side, not at a corner.
        const offset = b.random.int(0, (street.horizontal ? inside.width : inside.height) - 1);
        const door = street.horizontal
          ? { x: inside.x + offset, y: facing < 0 ? outer.y + outer.height - 1 : outer.y }
          : { x: facing < 0 ? outer.x + outer.width - 1 : outer.x, y: inside.y + offset };
        b.set(door.x, door.y, 'door', 'built', true);
        const inward = street.horizontal ? { x: door.x, y: door.y - facing } : { x: door.x - facing, y: door.y };
        houses.push({ inside, door, inward, kind: 'home', ruined: false });
        at += length + between(b.random, TUNING.houseGap);
      }
    }
  }
  // A few houses set back from the streets, reached by a lane.
  for (let n = between(b.random, TUNING.backHouses); n > 0; n--) {
    for (let tries = 0; tries < 80; tries++) {
      const outer = { x: b.random.int(2, b.width - 9), y: b.random.int(2, b.height - 8), width: between(b.random, TUNING.houseWidth), height: between(b.random, TUNING.houseDepth) };
      if (!b.isClear(outer, 2)) continue;
      const inside = { x: outer.x + 1, y: outer.y + 1, width: outer.width - 2, height: outer.height - 2 };
      b.room(inside, true, 'built');
      const path = cut(b, squaresOf(inside), town.paved, lanes({ doorways: doorwaysOf(b, inside), longest: TUNING.laneLongest }));
      if (!path) {
        b.fill(outer, 'rock', 'natural', false);
        continue;
      }
      const door = path.find((p) => b.ground(p.x, p.y) === 'door');
      if (!door) break;
      const side = SIDES.find((s) => inRect(inside, door.x + s.x, door.y + s.y)) ?? { x: 0, y: 1 };
      houses.push({ inside, door, inward: { x: door.x + side.x, y: door.y + side.y }, kind: 'home', ruined: false });
      break;
    }
  }
  return houses;
}

/**
 * The back lane: a narrow lane behind the houses, between the two main
 * streets. Only stretches that meet a street are cut, so none is shut off.
 */
function backLane(b: LevelBuilder, town: Town): void {
  const y = town.back;
  let x = town.left;
  while (x <= town.right) {
    if (b.ground(x, y) !== 'rock') {
      x++;
      continue;
    }
    let end = x;
    while (end + 1 <= town.right && b.ground(end + 1, y) === 'rock') end++;
    const opens = (px: number): boolean => b.ground(px, y) === 'floor';
    if ((opens(x - 1) || opens(end + 1)) && end - x >= 2) {
      for (let i = x; i <= end; i++) b.set(i, y, 'corridor', 'dug', true);
    }
    x = end + 1;
  }
}

/** The dug chambers outside the town: the stairs at each end, and a store or two. */
function outerChambers(b: LevelBuilder, town: Town): Chamber[] {
  const chambers: Chamber[] = [];
  const upLeft = b.random.chance(0.5);
  const roles: Chamber['role'][] = ['up', 'down', ...Array<Chamber['role']>(between(b.random, TUNING.stores)).fill('store')];
  for (const role of roles) {
    for (let tries = 0; tries < 200; tries++) {
      const width = between(b.random, TUNING.stairChamberWidth);
      const height = between(b.random, TUNING.stairChamberHeight);
      const wantLeft = role === 'up' ? upLeft : role === 'down' ? !upLeft : b.random.chance(0.5);
      const x = role === 'store' ? b.random.int(2, b.width - width - 3) : wantLeft ? b.random.int(2, Math.max(2, town.left - width - 3)) : b.random.int(Math.min(b.width - width - 3, town.right + 3), b.width - width - 3);
      const y = b.random.int(2, b.height - height - 3);
      const rect = { x, y, width, height };
      if (!b.isClear(rect, 2)) continue;
      b.fill(rect, 'floor', 'dug', true);
      if (!cut(b, squaresOf(rect), town.paved, lanes({ ground: 'corridor', made: 'dug' }))) {
        b.fill(rect, 'rock', 'natural', false);
        continue;
      }
      chambers.push({ ...rect, role });
      break;
    }
  }
  return chambers;
}

/** Narrow lanes between the main streets, through the blocks of houses, and short dead ends off the streets. */
function cutLanes(b: LevelBuilder, town: Town): void {
  const upperRow = town.paved.filter((p) => p.y === town.upper + 1 && !inRect(town.market, p.x, p.y));
  const lowerRow = town.paved.filter((p) => p.y === town.lower && !inRect(town.market, p.x, p.y));
  const backRow: Point[] = [];
  for (let x = town.left; x <= town.right; x++) if (b.ground(x, town.back) === 'corridor') backRow.push({ x, y: town.back });
  let made = 0;
  const wanted = between(b.random, TUNING.lanes);
  // Lanes keep apart from each other and from the side streets.
  const taken = town.streets.filter((s) => !s.horizontal).map((s) => s.rect.x);
  for (let tries = 0; tries < 80 && made < wanted; tries++) {
    const row = b.random.chance(0.5) ? upperRow : lowerRow;
    if (row.length === 0) continue;
    const from = b.random.pick(row);
    if (taken.some((x) => Math.abs(x - from.x) < 4)) continue;
    // Through a gap between the houses to the back lane, or across to the other main street where there is none.
    const target = backRow.length > 0 ? backRow : row === upperRow ? lowerRow : upperRow;
    const near = target.filter((p) => Math.abs(p.x - from.x) <= 2);
    if (near.length === 0) continue;
    if (cut(b, [from], near, lanes({ ground: 'corridor', made: 'dug', longest: TUNING.laneLongest }))) {
      made++;
      taken.push(from.x);
    }
  }
  const ways = SIDES;
  let ends = between(b.random, TUNING.deadEnds);
  for (let tries = 0; tries < 200 && ends > 0; tries++) {
    const start = b.random.pick(town.paved);
    if (drift(b, start, b.random.pick(ways), between(b.random, TUNING.deadEndLength), 2, 'dug', 0.3)) ends--;
  }
}

/** The rectangle the town covers: its streets and the houses on them, with a little rock round. */
function townBox(houses: readonly House[], town: Town): Rect {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const p of town.paved) {
    xs.push(p.x);
    ys.push(p.y);
  }
  const paved = new Set(town.paved.map((p) => `${p.x},${p.y}`));
  // Only the houses on the streets: one set back on its own lane is part of the rock round the town.
  for (const h of houses) {
    if (!SIDES.some((s) => paved.has(`${h.door.x + s.x},${h.door.y + s.y}`))) continue;
    xs.push(h.inside.x - 1, h.inside.x + h.inside.width);
    ys.push(h.inside.y - 1, h.inside.y + h.inside.height);
  }
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x + 1, height: Math.max(...ys) - y + 1 };
}

interface OldWorkings {
  readonly list: Working[];
  readonly rail: ReturnType<Mine['railLine']>;
  readonly chambers: number;
  readonly loops: number;
  readonly deadEnds: number;
}

/**
 * The old mine workings round the town, as in the Old Mine: small dug
 * chambers spread one to a cell over the rock above, below and beside the
 * town, joined to each other and to the town by long winding passages,
 * with loops, dead-end chambers, dead-end passages and drifts.
 */
function oldWorkings(b: LevelBuilder, mine: Mine, town: Town, chambers: readonly Chamber[]): OldWorkings {
  const t = TUNING.workings;
  const box = mine.avoid ?? { x: 0, y: 0, width: 0, height: 0 };
  const townWorking: Working = { rect: box, kind: 'town', lit: true, built: false, squares: town.paved };
  const list: Working[] = [townWorking];
  const tree: Tree = new Map([[townWorking, new Set<Working>()]]);
  // The stair chambers and stores are already joined to the town.
  for (const c of chambers) {
    const w: Working = { rect: c, kind: 'chamber', lit: true, built: false, squares: squaresOf(c) };
    list.push(w);
    tree.set(w, new Set());
    link(tree, townWorking, w);
  }
  const kinds: WorkingKind[] = [];
  if (b.random.chance(t.naturalPocketChance)) kinds.push('pocket');
  const total = between(b.random, t.chambers);
  while (kinds.length < total) kinds.push('chamber');
  const before = list.length;
  mine.layWorkings(list, kinds, t.darkChamberChance);
  for (const w of list.slice(before)) tree.set(w, new Set());
  const rail = mine.railLine(list.slice(before), tree);
  mine.joinAll(list, tree);
  const loops = mine.addLoops(list, tree);
  const dug = list.length - 1 - chambers.length;
  const sides = mine.addDeadEndRooms(list, t.darkChamberChance);
  const deadEnds = sides + mine.addBlindPassages() + mine.addDrifts(list);
  mine.addCrosscuts();
  return { list: list.slice(1 + chambers.length), rail, chambers: dug, loops, deadEnds };
}

/** Lamps in the lit workings, and a few props, kept off the track. */
function dressWorkings(b: LevelBuilder, workings: readonly Working[], rails: ReadonlySet<number>, lampChance: number): void {
  for (const w of workings) {
    if (w.kind === 'pocket') continue;
    const { rect } = w;
    const edge = w.squares.filter((p) => (p.y === rect.y || p.y === rect.y + rect.height - 1) && !rails.has(p.y * b.width + p.x) && b.ground(p.x, p.y) === 'floor');
    if (edge.length === 0) continue;
    if (w.lit && b.random.chance(lampChance)) {
      const p = b.random.pick(edge);
      b.feature('hanging-lamp', p.x, p.y, false);
    }
    for (const p of b.random.shuffle(edge).slice(0, b.random.int(0, 2))) block(b, b.random.pick(['barrel', 'crate', 'spoil-heap', 'leaning-tools']), p.x, p.y);
  }
}

function placeStairs(b: LevelBuilder, chambers: readonly Chamber[]): void {
  const spot = (role: Chamber['role']): Point | null => {
    const chamber = chambers.find((c) => c.role === role);
    return chamber ? centreOf(chamber) : null;
  };
  const up = spot('up');
  const down = spot('down');
  if (up && down) {
    b.start = up;
    b.set(up.x, up.y, 'stairsUp');
    b.exit = down;
    b.set(down.x, down.y, 'stairsDown');
  } else b.placeStairs();
}

/** The market square: the town well in the middle, stalls round it, a notice board and lamps. */
function market(b: LevelBuilder, square: Rect): void {
  const centre = centreOf(square);
  block(b, 'well-winch', centre.x, centre.y);
  const edge: Point[] = [];
  for (let x = square.x + 1; x < square.x + square.width - 1; x += 2) {
    edge.push({ x, y: square.y }, { x, y: square.y + square.height - 1 });
  }
  const stalls = between(b.random, TUNING.stallsInMarket);
  let placed = 0;
  for (const p of b.random.shuffle(edge)) {
    if (placed >= stalls) break;
    if (b.ground(p.x, p.y) === 'floor' && block(b, 'market-stall', p.x, p.y, p.y === square.y ? 0 : 2)) placed++;
  }
  const board = { x: square.x, y: square.y + b.random.int(0, square.height - 1) };
  block(b, 'notice-board', board.x, board.y, 1);
  b.feature('hanging-lamp', centre.x - 2, centre.y, false);
  b.feature('hanging-lamp', centre.x + 2, centre.y, false);
  const barrels = b.random.int(1, 3);
  for (let i = 0; i < barrels; i++) {
    const x = square.x + square.width - 1;
    const y = square.y + b.random.int(0, square.height - 1);
    block(b, b.random.pick(['barrel', 'crate']), x, y);
  }
}

/** Squares inside a house, by how far they are from the door's wall: 0 is the front row. */
function rowsOf(house: House): Point[][] {
  const { inside, door, inward } = house;
  const n = { x: inward.x - door.x, y: inward.y - door.y };
  const rows: Point[][] = [];
  for (let y = inside.y; y < inside.y + inside.height; y++) {
    for (let x = inside.x; x < inside.x + inside.width; x++) {
      const depth = n.x !== 0 ? (n.x > 0 ? x - inside.x : inside.x + inside.width - 1 - x) : n.y > 0 ? y - inside.y : inside.y + inside.height - 1 - y;
      (rows[depth] ??= []).push({ x, y });
    }
  }
  return rows;
}

function sideways(house: House, p: Point): number {
  return house.inward.x === house.door.x ? Math.abs(p.x - house.door.x) : Math.abs(p.y - house.door.y);
}

/** Fit out a house as a home, a shop or the chapel. */
function furnish(b: LevelBuilder, house: House, lampChance: number): void {
  const rows = rowsOf(house);
  const back = rows[rows.length - 1] ?? [];
  const front = rows[0] ?? [];
  const floor = (p: Point): boolean => b.ground(p.x, p.y) === 'floor';
  if (!house.ruined && b.random.chance(lampChance)) {
    const p = b.random.pick(rows.flat());
    b.feature('hanging-lamp', p.x, p.y, false);
  }
  if (house.kind === 'shop') {
    // Shelves along the back wall, a counter by the door, the shopkeeper behind it, and stock on the floor.
    if (rows.length >= 2) for (const p of back) if (floor(p)) block(b, 'shop-shelves', p.x, p.y, 0);
    const counterAt = [...front].sort((p, q) => sideways(house, q) - sideways(house, p))[0];
    if (counterAt && sideways(house, counterAt) >= 2 && block(b, 'shop-counter', counterAt.x, counterAt.y)) {
      const behind = (rows[1] ?? []).find((p) => Math.abs(p.x - counterAt.x) + Math.abs(p.y - counterAt.y) === 1);
      const keeper = behind ?? front.find((p) => Math.abs(p.x - counterAt.x) + Math.abs(p.y - counterAt.y) === 1);
      if (keeper) b.feature('shopkeeper', keeper.x, keeper.y, false);
    } else {
      const keeper = front.find((p) => p.x !== house.inward.x || p.y !== house.inward.y) ?? front[0];
      if (keeper) b.feature('shopkeeper', keeper.x, keeper.y, false);
    }
    const taken = new Set(b.features.map((f) => `${f.x},${f.y}`));
    const stock = b.random.shuffle(rows.slice(1, Math.max(2, rows.length - 1)).flat().filter((p) => floor(p) && !taken.has(`${p.x},${p.y}`)));
    const count = Math.min(stock.length, between(b.random, TUNING.shopItems));
    for (let i = 0; i < count; i++) {
      const p = stock[i];
      if (p) b.items.push({ id: b.random.pick(TUNING.shopStock), x: p.x, y: p.y });
    }
    b.notes.push(`A gnome trader keeps a shop at ${house.door.x},${house.door.y}: picks, lantern oil, food and odds and ends.`);
    return;
  }
  if (house.kind === 'chapel') {
    const altar = [...back].sort((p, q) => sideways(house, p) - sideways(house, q))[0];
    if (altar) block(b, 'altar', altar.x, altar.y);
    for (const p of back) if (p !== altar && sideways(house, p) === sideways(house, altar ?? p) + 1) block(b, 'brazier', p.x, p.y);
    // Benches in rows, leaving the aisle from the door to the altar clear.
    for (let depth = 1; depth < rows.length - 1; depth += 2) {
      for (const p of rows[depth] ?? []) if (sideways(house, p) >= 1) block(b, 'carved-bench', p.x, p.y);
    }
    b.notes.push('A chapel with an altar stands in the town.');
    return;
  }
  if (house.ruined) {
    const p = b.random.pick(rows.flat());
    if (floor(p)) block(b, 'spoil-heap', p.x, p.y);
    return;
  }
  // A home: a table and stools, a bunk and a barrel or crate.
  const middle = rows[Math.floor(rows.length / 2)] ?? [];
  const table = middle.find((p) => sideways(house, p) >= 1);
  if (table) block(b, 'table-and-stools', table.x, table.y);
  const corner = back[0];
  if (corner && rows.length >= 2) block(b, 'bunk-bed', corner.x, corner.y);
  if (b.random.chance(0.5)) {
    const other = back[back.length - 1];
    if (other && other !== corner) block(b, b.random.pick(['barrel', 'crate']), other.x, other.y);
  }
}

function dressChambers(b: LevelBuilder, chambers: readonly Chamber[], lampChance: number): void {
  for (const chamber of chambers) {
    if (b.random.chance(lampChance)) b.feature('hanging-lamp', chamber.x, chamber.y, false);
    if (chamber.role !== 'store') continue;
    const count = b.random.int(1, 3);
    for (let i = 0; i < count; i++) {
      const x = chamber.x + b.random.int(0, chamber.width - 1);
      const y = chamber.y + (b.random.chance(0.5) ? 0 : chamber.height - 1);
      block(b, b.random.pick(['barrel', 'crate', 'spoil-heap', 'leaning-tools', 'mine-ladder']), x, y);
    }
  }
}

/** Wall torches on the rock beside the streets, and the odd lamp hanging over them. */
function lightTheStreets(b: LevelBuilder, town: Town, lampChance: number): void {
  let count = 0;
  const done = new Set<number>();
  for (const p of town.paved) {
    if (b.ground(p.x, p.y) !== 'floor') continue;
    if (b.random.chance(TUNING.streetLampChance * lampChance)) b.feature('hanging-lamp', p.x, p.y, false);
    for (const [i, s] of SIDES.entries()) {
      const x = p.x + s.x;
      const y = p.y + s.y;
      const k = y * b.width + x;
      if (b.ground(x, y) !== 'rock' || done.has(k)) continue;
      done.add(k);
      // Facing the street: east, west, south or north of the rock.
      if (count++ % TUNING.torchEvery === 0 && b.random.chance(lampChance)) b.feature('wall-torch', x, y, false, [3, 1, 2, 0][i] ?? 0);
    }
  }
}

/** Street and market squares still open, outside any house. */
function streetSquares(b: LevelBuilder, town: Town): Point[] {
  return town.paved.filter((p) => b.ground(p.x, p.y) === 'floor');
}

/** Knock holes in a house's walls: rubble or open gaps, and a broken door. */
function wreck(b: LevelBuilder, house: House, share: number, lit: boolean): void {
  const { inside } = house;
  for (let y = inside.y - 1; y <= inside.y + inside.height; y++) {
    for (let x = inside.x - 1; x <= inside.x + inside.width; x++) {
      if (b.ground(x, y) !== 'wall' || !b.random.chance(share)) continue;
      // Gaps in the outer walls only where they open onto the street, never into the cavern wall.
      const outward = SIDES.some((s) => b.ground(x + s.x, y + s.y) === 'rock');
      if (outward) continue;
      b.set(x, y, b.random.chance(TUNING.wreckRubbleShare) ? 'rubble' : 'floor', 'built', lit);
    }
  }
  if (b.ground(house.door.x, house.door.y) === 'door') b.set(house.door.x, house.door.y, 'floor', 'built', lit);
  house.ruined = true;
}

/** The overrun town: barricades across the streets, broken carts, rubble, houses half wrecked. */
function overrun(b: LevelBuilder, houses: House[], town: Town): void {
  for (const house of houses) if (house.kind === 'home' && b.random.chance(TUNING.wreckedHouseShare)) wreck(b, house, 0.25, true);
  const streets = streetSquares(b, town);
  const pickStreet = (): Point | null => (streets.length > 0 ? b.random.pick(streets) : null);
  for (let n = between(b.random, TUNING.barricades); n > 0; n--) {
    const start = pickStreet();
    if (!start) break;
    // A line across the street, as far as the stairs allow.
    const street = town.streets.find((s) => inRect(s.rect, start.x, start.y));
    const across = street ? (street.horizontal ? { x: 0, y: 1 } : { x: 1, y: 0 }) : b.random.pick([{ x: 1, y: 0 }, { x: 0, y: 1 }]);
    const line: Point[] = [];
    for (let i = -2; i <= 2; i++) {
      const x = start.x + across.x * i;
      const y = start.y + across.y * i;
      if (b.ground(x, y) === 'floor' && town.paved.some((p) => p.x === x && p.y === y)) line.push({ x, y });
    }
    // A barricade never shuts any part of the town off: there is always a way round.
    if (line.length > 0 && leavesAllJoined(b, line)) for (const p of line) b.feature('barricade', p.x, p.y, true, across.x === 1 ? 0 : 1);
  }
  for (let n = between(b.random, TUNING.brokenCarts); n > 0; n--) {
    const p = pickStreet();
    if (p && leavesAllJoined(b, [p])) b.feature('broken-cart', p.x, p.y, true, b.random.int(0, 3));
  }
  for (let n = between(b.random, TUNING.rubbleHeaps); n > 0; n--) {
    const p = pickStreet();
    if (p && !b.features.some((f) => f.x === p.x && f.y === p.y)) rubble(b, p);
  }
}

/** Place a blocking scenery piece, unless it would shut part of the town off. */
function block(b: LevelBuilder, id: string, x: number, y: number, turn = 0): boolean {
  return leavesAllJoined(b, [{ x, y }]) && b.feature(id, x, y, true, turn);
}

/** Rubble on a square, unless it would shut part of the town off. */
function rubble(b: LevelBuilder, p: Point): void {
  const before = b.at(p.x, p.y);
  b.set(p.x, p.y, 'rubble');
  if (!leavesAllJoined(b, [])) b.set(p.x, p.y, before.ground, before.made, before.lit);
}

/** Whether blocking these squares leaves every other walkable square reachable from the stairs up. */
function leavesAllJoined(b: LevelBuilder, squares: readonly Point[]): boolean {
  const w = b.width;
  const size = w * b.height;
  // 0: not walkable, 1: walkable and not yet reached, 2: reached.
  const state = new Uint8Array(size);
  let left = 0;
  for (let y = 1; y < b.height - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (!isWalkable(b.ground(x, y))) continue;
      state[y * w + x] = 1;
      left++;
    }
  }
  for (const p of [...b.features.filter((f) => f.blocks), ...squares]) {
    const k = p.y * w + p.x;
    if (state[k] === 1) left--;
    state[k] = 0;
  }
  const start = b.start.y * w + b.start.x;
  const queue = new Int32Array(size);
  let tail = 0;
  queue[tail++] = start;
  if (state[start] === 1) left--;
  state[start] = 2;
  for (let i = 0; i < tail; i++) {
    const here = queue[i]!;
    for (const step of [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1]) {
      const k = here + step;
      if (state[k] !== 1) continue;
      state[k] = 2;
      left--;
      queue[tail++] = k;
    }
  }
  return left === 0;
}

/** The burnt town: most houses ruined, spoil and rubble in the streets. */
function burn(b: LevelBuilder, houses: House[], town: Town): void {
  for (const house of houses) if (house.kind === 'home' && b.random.chance(TUNING.burntHouseShare)) wreck(b, house, TUNING.burntWallLoss, false);
  const streets = streetSquares(b, town);
  for (let n = between(b.random, TUNING.rubbleHeaps); n > 0 && streets.length > 0; n--) {
    const p = b.random.pick(streets);
    if (b.random.chance(0.5)) rubble(b, p);
    else block(b, 'spoil-heap', p.x, p.y);
  }
}

/** After the fire, only squares near a surviving lamp or torch are lit. */
function relight(b: LevelBuilder): void {
  const lights = b.features.filter((f) => f.id === 'hanging-lamp' || f.id === 'wall-torch' || f.id === 'brazier');
  const r = TUNING.burntLightRadius;
  for (let y = 0; y < b.height; y++) {
    for (let x = 0; x < b.width; x++) {
      if (b.ground(x, y) === 'rock') continue;
      b.light(x, y, lights.some((l) => Math.abs(l.x - x) <= r && Math.abs(l.y - y) <= r));
    }
  }
}
