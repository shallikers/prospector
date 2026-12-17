import TUNING from '../../../data/levels/old-mine.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between, centreOf, type LevelId, type Rect } from '../level';


/**
 * The Old Mine, levels 1 to 4: the gnomes' shoddy workings. Classic Hack
 * rooms and passages: rooms set out on a rough three-by-three plan, joined
 * in turn by dug passages, with more dark rooms each level down.
 *
 * Variants: plain workings; a cave-in, with rubble to dig through; a shaft
 * level, with old shafts as extra chasms; flooded workings, with shallow
 * water. Any of them may have a haulage way with rails and an odd sealed
 * vault, reached only by digging.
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
    const dark = along(TUNING.darkRoomChance, depth, levels);

    const rooms = layRooms(b, dark);
    // Join each room to the next, then a few extra links, so there is more than one way round.
    for (let i = 1; i < rooms.length; i++) joinRooms(b, rooms[i - 1], rooms[i]);
    // The extra links skip a room, so they never run beside the chain's own passages.
  for (let extra = b.random.int(1, 2); extra > 0 && rooms.length > 3; extra--) {
    const i = b.random.int(0, rooms.length - 3);
    joinRooms(b, rooms[i], rooms[i + 2]);
  }
    if (b.random.chance(TUNING.haulageChance) && rooms.length >= 2) haulageWay(b, rooms);
    b.connect({ wander: 0.2 });
    b.placeStairs();

    if (variant === 'cave-in') caveIn(b, rooms);
    if (variant === 'shaft level') shafts(b, rooms);
    if (variant === 'flooded workings') flood(b, rooms);
    dress(b, rooms);
    if (b.random.chance(TUNING.vaultChance)) sealedVault(b);
    b.notes.push(`The Old Mine, ${variant}: ${rooms.length} rooms, about ${Math.round(dark * 100)}% of them dark.`);
    return b;
  },
};

interface Room extends Rect {
  readonly lit: boolean;
}

/** Rooms on a rough three-by-three plan, as Hack sets them out. Some cells stay empty. */
function layRooms(b: LevelBuilder, darkChance: number): Room[] {
  const rooms: Room[] = [];
  const columns = 3;
  const rows = 3;
  const cellWidth = Math.floor((b.width - 2) / columns);
  const cellHeight = Math.floor((b.height - 2) / rows);
  const wanted = between(b.random, TUNING.rooms);
  const cells = b.random.shuffle([...Array(columns * rows).keys()]).slice(0, Math.min(wanted, columns * rows));
  // Keep the plan's reading order, so joining each room to the next makes a sensible chain.
  cells.sort((a, c) => a - c);
  for (const cell of cells) {
    const cx = 1 + (cell % columns) * cellWidth;
    const cy = 1 + Math.floor(cell / columns) * cellHeight;
    const width = Math.min(between(b.random, TUNING.roomWidth), cellWidth - 3);
    const height = Math.min(between(b.random, TUNING.roomHeight), cellHeight - 3);
    if (width < 2 || height < 2) continue;
    const x = cx + 1 + b.random.int(0, Math.max(0, cellWidth - width - 3));
    const y = cy + 1 + b.random.int(0, Math.max(0, cellHeight - height - 3));
    const room: Room = { x, y, width, height, lit: !b.random.chance(darkChance) };
    b.room(room, room.lit);
    rooms.push(room);
  }
  return rooms;
}

/** A door on the side of a room that faces a point. */
function doorToward(b: LevelBuilder, room: Rect, toward: Point): Point {
  const c = centreOf(room);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (Math.abs(dx) * room.height > Math.abs(dy) * room.width) {
    const x = dx > 0 ? room.x + room.width : room.x - 1;
    return { x, y: room.y + b.random.int(0, room.height - 1) };
  }
  const y = dy > 0 ? room.y + room.height : room.y - 1;
  return { x: room.x + b.random.int(0, room.width - 1), y };
}

function joinRooms(b: LevelBuilder, a: Room | undefined, c: Room | undefined): void {
  if (!a || !c || a === c) return;
  const doorA = doorToward(b, a, centreOf(c));
  const doorC = doorToward(b, c, centreOf(a));
  b.set(doorA.x, doorA.y, 'door');
  b.set(doorC.x, doorC.y, 'door');
  // Step out of each door into the rock, then dig between the two.
  const out = (door: Point, room: Rect): Point => ({
    x: door.x < room.x ? door.x - 1 : door.x >= room.x + room.width ? door.x + 1 : door.x,
    y: door.y < room.y ? door.y - 1 : door.y >= room.y + room.height ? door.y + 1 : door.y,
  });
  const from = out(doorA, a);
  const to = out(doorC, c);
  if (b.ground(from.x, from.y) === 'rock') b.set(from.x, from.y, 'corridor', 'dug');
  if (b.ground(to.x, to.y) === 'rock') b.set(to.x, to.y, 'corridor', 'dug');
  b.dig(from, to, { wander: 0.4 });
}

/** A double-wide haulage way with rails, from one room to another, and a cart on it. */
function haulageWay(b: LevelBuilder, rooms: readonly Room[]): void {
  const sorted = [...rooms].sort((p, q) => p.x - q.x);
  const from = sorted[0];
  const to = sorted[sorted.length - 1];
  if (!from || !to) return;
  const y = centreOf(from).y;
  const startX = from.x + from.width;
  const endX = to.x - 1;
  if (endX - startX < 8) return;
  // Only where both rows cross rooms side to side: never along a room's top or bottom wall.
  for (let x = startX; x <= endX; x++) {
    for (const row of [y, y + 1]) {
      if (b.ground(x, row) === 'wall' && (b.ground(x - 1, row) === 'wall' || b.ground(x + 1, row) === 'wall')) return;
    }
  }
  for (let x = startX; x <= endX; x++) {
    for (const row of [y, y + 1]) {
      const g = b.ground(x, row);
      if (g === 'rock') b.set(x, row, 'corridor', 'dug');
      else if (g === 'wall') b.set(x, row, 'door', 'built');
    }
  }
  let cart = false;
  for (let x = startX + 1; x < endX; x += 2) {
    if (b.ground(x, y) !== 'corridor') continue;
    if (!cart && b.random.chance(0.12)) {
      b.feature('mine-cart', x, y, false, 1);
      cart = true;
    } else b.feature('rail-section', x, y, false, 1);
  }
  b.notes.push('A double-wide haulage way with rails crosses the level.');
}

/** Part of the mine has fallen in: rubble in some rooms and passages, never blocking the only way. */
function caveIn(b: LevelBuilder, rooms: readonly Room[]): void {
  const targets = b.random.shuffle(rooms).slice(0, Math.max(1, Math.floor(rooms.length / 2)));
  for (const room of targets) {
    const centre = { x: room.x + b.random.int(0, room.width - 1), y: room.y + b.random.int(0, room.height - 1) };
    for (let n = between(b.random, TUNING.rubblePerRoom); n > 0; n--) {
      const x = centre.x + b.random.int(-2, 2);
      const y = centre.y + b.random.int(-1, 1);
      if (b.ground(x, y) === 'floor') rubbleIfSafe(b, x, y);
    }
  }
  b.notes.push('A cave-in: rubble lies across rooms. Dig through it, or go round.');
}

/** Turn a square to rubble unless that cuts the stairs apart. */
function rubbleIfSafe(b: LevelBuilder, x: number, y: number): void {
  b.setIfSafe(x, y, 'rubble');
}

/** Old shafts: chasms in some rooms, an extra way down, with a ladder leaning by one. */
function shafts(b: LevelBuilder, rooms: readonly Room[]): void {
  const count = between(b.random, TUNING.shafts);
  const big = rooms.filter((r) => r.width >= 4 && r.height >= 3);
  for (const room of b.random.shuffle(big).slice(0, count)) {
    const x = room.x + b.random.int(1, room.width - 3);
    const y = room.y + b.random.int(0, room.height - 2);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      if (b.ground(x + dx, y + dy) === 'floor') b.setIfSafe(x + dx, y + dy, 'chasm');
    }
  }
  b.notes.push('A shaft level: old shafts drop to the level below.');
}

/** Flooded workings: shallow water over the floor of some rooms and the low passages. */
function flood(b: LevelBuilder, rooms: readonly Room[]): void {
  for (const room of rooms) {
    if (!b.random.chance(TUNING.floodedShare * 1.6)) continue;
    for (let y = room.y; y < room.y + room.height; y++) {
      for (let x = room.x; x < room.x + room.width; x++) if (b.ground(x, y) === 'floor' && b.random.chance(0.85)) b.set(x, y, 'shallowWater');
    }
  }
  for (const p of b.walkable()) if (b.ground(p.x, p.y) === 'corridor' && b.random.chance(TUNING.floodedShare)) b.set(p.x, p.y, 'shallowWater');
  b.notes.push('Flooded workings: shallow water slows you down.');
}

/** Scenery: lamps in lit rooms, props in the passages, barrels, crates, spoil heaps and ore seams. */
function dress(b: LevelBuilder, rooms: readonly Room[]): void {
  for (const room of rooms) {
    if (room.lit) {
      const wallX = room.x + b.random.int(0, room.width - 1);
      b.feature('hanging-lamp', wallX, room.y, false);
    }
    const props = b.random.int(0, 2);
    for (let i = 0; i < props; i++) {
      const x = room.x + b.random.int(0, room.width - 1);
      const y = room.y + (b.random.chance(0.5) ? 0 : room.height - 1);
      if (b.ground(x, y) === 'floor') b.feature(b.random.pick(['barrel', 'crate', 'spoil-heap', 'leaning-tools', 'broken-cart']), x, y, true);
    }
    if (b.random.chance(0.35)) b.feature('ore-seam', room.x + b.random.int(0, room.width - 1), room.y, false);
  }
  // Pit props along some passages.
  for (const p of b.walkable()) {
    if (b.ground(p.x, p.y) === 'corridor' && b.random.chance(0.04)) b.feature('pit-props', p.x, p.y, false);
  }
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
