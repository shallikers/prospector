import TUNING from '../../../data/levels/mine-town.json';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, between, centreOf, type LevelId, type Rect } from '../level';

/**
 * The Mine Town, level 5: where the gnome miners still live. A great dug
 * cavern holds the town, laid out on a rough grid of paved streets: small
 * built houses on their plots, a market square with stalls round the town
 * well, and at least one shop. Dug passages lead out of the cavern to side
 * chambers, two of which hold the stairs. It is the last well-lit place.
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
    const town = carveCavern(b);
    const plan = layStreets(b, town);
    const houses = buildHouses(b, plan.blocks, centreOf(plan.market));
    const chambers = sideChambers(b);
    b.connect({ wander: 0.2, made: 'dug' });
    placeStairs(b, chambers);
    b.edgeWithWalls();
    for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) if (b.ground(x, y) !== 'rock') b.light(x, y, true);

    // Who lives where: shops first, then the chapel, then homes.
    const byRoom = [...houses].sort((p, q) => area(q.inside) - area(p.inside));
    const shopCount = between(b.random, (TUNING.shops as Record<string, number[]>)[variant] ?? [1, 1]);
    const roomy = byRoom.filter((h) => h.inside.width >= 3 && h.inside.height >= 3);
    if (variant === 'chapel town' && roomy[0]) roomy.shift()!.kind = 'chapel';
    // Roomy houses make the best shops; smaller ones make up the number, so every town has at least one.
    const homes = [...b.random.shuffle(roomy), ...byRoom].filter((h, i, all) => h.kind === 'home' && all.indexOf(h) === i);
    for (const house of homes.slice(0, shopCount)) house.kind = 'shop';

    const lampChance = variant === 'burnt town' ? 0.3 : 1;
    if (variant === 'burnt town') burn(b, houses);
    if (variant === 'overrun town') overrun(b, houses);
    market(b, plan.market);
    for (const house of houses) furnish(b, house, lampChance);
    for (const yard of plan.yards) dressYard(b, yard);
    dressChambers(b, chambers, lampChance);
    lightTheStreets(b, lampChance);
    if (variant === 'burnt town') relight(b);

    const shops = houses.filter((h) => h.kind === 'shop').length;
    const what: Record<string, string> = {
      'market town': `a busy market town with ${shops} shops`,
      'chapel town': 'a chapel town: an altar stands in the chapel',
      'overrun town': 'an overrun town: hostiles hold the streets behind barricades, and the gnomes hide in what is left of their houses',
      'burnt town': 'a burnt town: most houses are ruins, and only a few lamps still burn',
    };
    b.notes.push(`The Mine Town, ${variant}: ${what[variant] ?? variant}. ${houses.length} houses, ${shops} shop${shops === 1 ? '' : 's'}, a market square and the town well.`);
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

const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

function area(rect: Rect): number {
  return rect.width * rect.height;
}

function inRect(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && y >= rect.y && x < rect.x + rect.width && y < rect.y + rect.height;
}

/**
 * The great cavern: a rough oval, dug by the gnomes, with the town's
 * rectangle inside it. Returns the town's rectangle.
 */
function carveCavern(b: LevelBuilder): Rect {
  const cx = Math.floor(b.width / 2);
  const cy = Math.floor(b.height / 2);
  const rx = b.width * TUNING.cavernRadiusX;
  const ry = b.height * TUNING.cavernRadiusY;
  // A few gentle waves round the edge make it rough rather than a perfect oval.
  const waves = [2, 3, 5, 7].map((k) => ({ k, size: b.random.range(-1, 1) * TUNING.cavernRoughness * (3 / k), phase: b.random.range(0, Math.PI * 2) }));
  for (let y = 2; y < b.height - 2; y++) {
    for (let x = 2; x < b.width - 2; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const angle = Math.atan2(dy, dx);
      const reach = 1 + waves.reduce((sum, w) => sum + w.size * Math.sin(w.k * angle + w.phase), 0) + b.random.range(-0.04, 0.04);
      if (dx * dx + dy * dy <= reach * reach) b.set(x, y, 'floor', 'dug', true);
    }
  }
  const halfWidth = Math.floor(rx * TUNING.townShare);
  const halfHeight = Math.floor(ry * TUNING.townShare);
  const town = { x: cx - halfWidth, y: cy - halfHeight, width: halfWidth * 2, height: halfHeight * 2 };
  b.fill(town, 'floor', 'dug', true);
  return town;
}

/**
 * Paved streets on a rough grid across the town, cutting it into blocks.
 * The two blocks nearest the middle, and the street between them, become
 * the market square.
 */
function layStreets(b: LevelBuilder, town: Rect): { blocks: Rect[]; market: Rect; yards: Rect[] } {
  const spans = (start: number, length: number, sizes: readonly number[]): [number, number][] => {
    const out: [number, number][] = [];
    let at = start + between(b.random, TUNING.streetWidth);
    for (;;) {
      const size = between(b.random, sizes);
      if (at + size > start + length) break;
      out.push([at, size]);
      at += size + between(b.random, TUNING.streetWidth);
    }
    return out;
  };
  const columns = spans(town.x, town.width, TUNING.blockWidth);
  const rows = spans(town.y, town.height, TUNING.blockHeight);
  // Everything in the town is paved; the blocks are then built on.
  b.fill(town, 'floor', 'built', true);
  const blocks: { rect: Rect; column: number; row: number }[] = [];
  columns.forEach(([x, width], column) => rows.forEach(([y, height], row) => blocks.push({ rect: { x, y, width, height }, column, row })));
  const middle = centreOf(town);
  const nearest = [...blocks].sort((p, q) => dist(centreOf(p.rect), middle) - dist(centreOf(q.rect), middle))[0];
  let market: Rect = nearest?.rect ?? town;
  const taken = new Set<Rect>();
  if (nearest) {
    taken.add(nearest.rect);
    const partner = blocks.find((k) => k.row === nearest.row && Math.abs(k.column - nearest.column) === 1 && (k.column > nearest.column) === centreOf(nearest.rect).x < middle.x);
    if (partner) {
      taken.add(partner.rect);
      const x = Math.min(nearest.rect.x, partner.rect.x);
      const right = Math.max(nearest.rect.x + nearest.rect.width, partner.rect.x + partner.rect.width);
      market = { x, y: nearest.rect.y, width: right - x, height: nearest.rect.height };
    }
  }
  const rest = blocks.filter((k) => !taken.has(k.rect)).map((k) => k.rect);
  const yards = rest.filter(() => b.random.chance(TUNING.yardChance));
  return { blocks: rest.filter((r) => !yards.includes(r)), market, yards };
}

function dist(a: Point, c: Point): number {
  return Math.abs(a.x - c.x) + Math.abs(a.y - c.y);
}

/** A house on each block: built walls, a door facing the market where it can. */
function buildHouses(b: LevelBuilder, blocks: readonly Rect[], market: Point): House[] {
  const houses: House[] = [];
  for (const block of blocks) {
    const width = b.random.int(Math.max(5, Math.round(block.width * TUNING.houseShareOfBlock) - 1), block.width);
    const height = b.random.int(Math.max(4, Math.round(block.height * TUNING.houseShareOfBlock) - 1), block.height);
    const x = block.x + b.random.int(0, block.width - width);
    const y = block.y + b.random.int(0, block.height - height);
    const inside = { x: x + 1, y: y + 1, width: width - 2, height: height - 2 };
    if (inside.width < 2 || inside.height < 2) continue;
    b.room(inside, true, 'built');
    const centre = centreOf(inside);
    const sides = [...SIDES].sort((p, q) => {
      const toward = (s: Point): number => s.x * (market.x - centre.x) + s.y * (market.y - centre.y) + b.random.range(0, 3);
      return toward(q) - toward(p);
    });
    for (const side of sides) {
      const along = side.x === 0;
      const span = along ? inside.width : inside.height;
      const offset = b.random.int(0, span - 1);
      const door = along
        ? { x: inside.x + offset, y: side.y > 0 ? inside.y + inside.height : inside.y - 1 }
        : { x: side.x > 0 ? inside.x + inside.width : inside.x - 1, y: inside.y + offset };
      const outside = b.ground(door.x + side.x, door.y + side.y);
      if (outside !== 'floor') continue;
      b.set(door.x, door.y, 'door', 'built', true);
      houses.push({ inside, door, inward: { x: door.x - side.x, y: door.y - side.y }, kind: 'home', ruined: false });
      break;
    }
  }
  return houses;
}

/** Small dug chambers off the cavern, two of them for the stairs, joined by dug passages. */
function sideChambers(b: LevelBuilder): Chamber[] {
  const chambers: Chamber[] = [];
  const wanted = between(b.random, TUNING.sideChambers);
  const upLeft = b.random.chance(0.5);
  const roles: Chamber['role'][] = ['up', 'down', ...Array<Chamber['role']>(Math.max(0, wanted - 2)).fill('store')];
  for (const role of roles) {
    for (let tries = 0; tries < 300; tries++) {
      const width = between(b.random, TUNING.sideChamberWidth);
      const height = between(b.random, TUNING.sideChamberHeight);
      const wantLeft = role === 'up' ? upLeft : role === 'down' ? !upLeft : b.random.chance(0.5);
      const band = Math.floor(b.width / 5);
      const x = role === 'store' ? b.random.int(2, b.width - width - 3) : wantLeft ? b.random.int(2, band) : b.random.int(b.width - band - width, b.width - width - 3);
      const y = b.random.int(2, b.height - height - 3);
      const rect = { x, y, width, height };
      if (!b.isClear(rect, 2)) continue;
      b.room(rect, true, 'dug');
      chambers.push({ ...rect, role });
      joinToCavern(b, rect);
      break;
    }
  }
  return chambers;
}

/** A dug passage from a chamber's wall to the nearest open floor of the town. */
function joinToCavern(b: LevelBuilder, rect: Rect): void {
  const centre = centreOf(rect);
  let best: Point | null = null;
  let bestDistance = Infinity;
  for (let y = 1; y < b.height - 1; y++) {
    for (let x = 1; x < b.width - 1; x++) {
      if (inRect(rect, x, y) || b.ground(x, y) !== 'floor' || b.at(x, y).made === 'built') continue;
      const d = dist({ x, y }, centre);
      if (d < bestDistance) {
        bestDistance = d;
        best = { x, y };
      }
    }
  }
  if (!best) return;
  // Leave by the wall facing the cavern.
  const dx = best.x - centre.x;
  const dy = best.y - centre.y;
  const sideways = Math.abs(dx) * rect.height > Math.abs(dy) * rect.width;
  const step = sideways ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) || 1 };
  const door = sideways
    ? { x: dx > 0 ? rect.x + rect.width : rect.x - 1, y: rect.y + b.random.int(0, rect.height - 1) }
    : { x: rect.x + b.random.int(0, rect.width - 1), y: step.y > 0 ? rect.y + rect.height : rect.y - 1 };
  const out = { x: door.x + step.x, y: door.y + step.y };
  b.set(door.x, door.y, 'corridor', 'dug', true);
  if (b.ground(out.x, out.y) === 'rock') b.set(out.x, out.y, 'corridor', 'dug', true);
  b.dig(out, best, { wander: 0.35 });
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
  b.feature('well-winch', centre.x, centre.y, true);
  const edge: Point[] = [];
  for (let x = square.x + 1; x < square.x + square.width - 1; x += 2) {
    edge.push({ x, y: square.y }, { x, y: square.y + square.height - 1 });
  }
  const stalls = between(b.random, TUNING.stallsInMarket);
  let placed = 0;
  for (const p of b.random.shuffle(edge)) {
    if (placed >= stalls) break;
    if (b.ground(p.x, p.y) === 'floor' && b.feature('market-stall', p.x, p.y, true, p.y === square.y ? 0 : 2)) placed++;
  }
  const board = { x: square.x, y: square.y + b.random.int(0, square.height - 1) };
  b.feature('notice-board', board.x, board.y, true, 1);
  b.feature('hanging-lamp', centre.x - 2, centre.y, false);
  b.feature('hanging-lamp', centre.x + 2, centre.y, false);
  const barrels = b.random.int(1, 3);
  for (let i = 0; i < barrels; i++) {
    const x = square.x + square.width - 1;
    const y = square.y + b.random.int(0, square.height - 1);
    b.feature(b.random.pick(['barrel', 'crate']), x, y, true);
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
    if (rows.length >= 2) for (const p of back) if (floor(p)) b.feature('shop-shelves', p.x, p.y, true, 0);
    const counterAt = [...front].sort((p, q) => sideways(house, q) - sideways(house, p))[0];
    if (counterAt && sideways(house, counterAt) >= 2 && b.feature('shop-counter', counterAt.x, counterAt.y, true)) {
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
    if (altar) b.feature('altar', altar.x, altar.y, true);
    for (const p of back) if (p !== altar && sideways(house, p) === sideways(house, altar ?? p) + 1) b.feature('brazier', p.x, p.y, true);
    // Benches in rows, leaving the aisle from the door to the altar clear.
    for (let depth = 1; depth < rows.length - 1; depth += 2) {
      for (const p of rows[depth] ?? []) if (sideways(house, p) >= 1) b.feature('carved-bench', p.x, p.y, true);
    }
    b.notes.push('A chapel with an altar stands in the town.');
    return;
  }
  if (house.ruined) {
    const p = b.random.pick(rows.flat());
    if (floor(p)) b.feature('spoil-heap', p.x, p.y, true);
    return;
  }
  // A home: a table and stools, a bunk and a barrel or crate.
  const middle = rows[Math.floor(rows.length / 2)] ?? [];
  const table = middle.find((p) => sideways(house, p) >= 1);
  if (table) b.feature('table-and-stools', table.x, table.y, true);
  const corner = back[0];
  if (corner && rows.length >= 2) b.feature('bunk-bed', corner.x, corner.y, true);
  if (b.random.chance(0.5)) {
    const other = back[back.length - 1];
    if (other && other !== corner) b.feature(b.random.pick(['barrel', 'crate']), other.x, other.y, true);
  }
}

/** An empty plot: a woodpile of crates and barrels, tools, perhaps a cart. */
function dressYard(b: LevelBuilder, yard: Rect): void {
  const count = b.random.int(1, 3);
  for (let i = 0; i < count; i++) {
    const x = yard.x + b.random.int(0, yard.width - 1);
    const y = yard.y + b.random.int(0, yard.height - 1);
    b.feature(b.random.pick(['crate', 'barrel', 'leaning-tools', 'mine-cart']), x, y, true);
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
      b.feature(b.random.pick(['barrel', 'crate', 'spoil-heap', 'leaning-tools', 'mine-ladder']), x, y, true);
    }
  }
}

/** Wall torches round the cavern's dug walls, and the odd lamp in the streets. */
function lightTheStreets(b: LevelBuilder, lampChance: number): void {
  let count = 0;
  for (let y = 1; y < b.height - 1; y++) {
    for (let x = 1; x < b.width - 1; x++) {
      const square = b.at(x, y);
      if (square.ground === 'wall' && square.made === 'dug' && SIDES.some((s) => b.ground(x + s.x, y + s.y) === 'floor') && count++ % TUNING.torchEvery === 0 && b.random.chance(lampChance)) {
        b.feature('wall-torch', x, y, false);
      }
      if (square.ground === 'floor' && square.made === 'built' && b.random.chance(TUNING.streetLampChance * lampChance)) b.feature('hanging-lamp', x, y, false);
    }
  }
}

/** Streets the paving covers, outside any house. */
function streetSquares(b: LevelBuilder, houses: readonly House[]): Point[] {
  const out: Point[] = [];
  for (let y = 1; y < b.height - 1; y++) {
    for (let x = 1; x < b.width - 1; x++) {
      const square = b.at(x, y);
      if (square.ground !== 'floor' || square.made !== 'built') continue;
      if (houses.some((h) => inRect(h.inside, x, y))) continue;
      out.push({ x, y });
    }
  }
  return out;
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
      b.set(x, y, b.random.chance(0.5) ? 'rubble' : 'floor', 'built', lit);
    }
  }
  if (b.ground(house.door.x, house.door.y) === 'door') b.set(house.door.x, house.door.y, 'floor', 'built', lit);
  house.ruined = true;
}

/** The overrun town: barricades across the streets, broken carts, rubble, houses half wrecked. */
function overrun(b: LevelBuilder, houses: House[]): void {
  for (const house of houses) if (house.kind === 'home' && b.random.chance(TUNING.wreckedHouseShare)) wreck(b, house, 0.25, true);
  const streets = streetSquares(b, houses);
  const pickStreet = (): Point | null => (streets.length > 0 ? b.random.pick(streets) : null);
  for (let n = between(b.random, TUNING.barricades); n > 0; n--) {
    const start = pickStreet();
    if (!start) break;
    // A short line across the street, as far as the stairs allow.
    const across = b.random.chance(0.5) ? { x: 1, y: 0 } : { x: 0, y: 1 };
    for (let i = 0; i < 3; i++) {
      const x = start.x + across.x * i;
      const y = start.y + across.y * i;
      if (b.ground(x, y) === 'floor') b.feature('barricade', x, y, true, across.x === 1 ? 0 : 1);
    }
  }
  for (let n = between(b.random, TUNING.brokenCarts); n > 0; n--) {
    const p = pickStreet();
    if (p) b.feature('broken-cart', p.x, p.y, true, b.random.int(0, 3));
  }
  for (let n = between(b.random, TUNING.rubbleHeaps); n > 0; n--) {
    const p = pickStreet();
    if (p && !b.features.some((f) => f.x === p.x && f.y === p.y)) b.setIfSafe(p.x, p.y, 'rubble');
  }
}

/** The burnt town: most houses ruined, spoil and rubble in the streets. */
function burn(b: LevelBuilder, houses: House[]): void {
  for (const house of houses) if (house.kind === 'home' && b.random.chance(TUNING.burntHouseShare)) wreck(b, house, TUNING.burntWallLoss, false);
  const streets = streetSquares(b, houses);
  for (let n = between(b.random, TUNING.rubbleHeaps); n > 0 && streets.length > 0; n--) {
    const p = b.random.pick(streets);
    if (b.random.chance(0.5)) b.setIfSafe(p.x, p.y, 'rubble');
    else b.feature('spoil-heap', p.x, p.y, true);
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
