import TUNING from '../../../data/levels/vault.json';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, between, type LevelId, type Rect } from '../level';

/**
 * The treasure vault, reached only by the PLOVER jump. A hoard room heaped
 * with gems, and a smaller strongroom beside it, joined by a walled
 * passage. A short tunnel was once dug towards the vault from outside; it
 * ends in rubble. The prospector arrives beside the PLOVER monolith in the
 * hoard room, and a second scroll of PLOVER lies beside them: reading it
 * takes them back to where they read the first. There are no stairs and no
 * door out: the other ways out are to dig with the pick, or to read a
 * scroll of XYZZY.
 *
 * Variants set the hoard room: a strongroom, one plain chamber; twin
 * chambers, two rooms joined by an arch; a pillared hoard, one hall set
 * with pillars.
 */
export const generator: BiomeGenerator = {
  biome: 'vault',
  variants: ['strongroom', 'twin chambers', 'pillared hoard'],
  populated: false,
  build(_level: LevelId, variant: string, seed: number): LevelBuilder {
    const b = new LevelBuilder(TUNING.width, TUNING.height, seed);
    const plan = layOut(b, variant);
    for (const room of plan.hoard) b.room(room, true);
    if (variant === 'twin chambers') twinArch(b, plan.hoard);
    if (variant === 'pillared hoard' && plan.hoard[0]) pillars(b, plan.hoard[0]);
    b.room(plan.inner, true);
    joinInner(b, plan);
    approach(b, plan.hoard);
    arrive(b, plan.hoard);
    heap(b);
    b.notes.push(
      `The vault, ${variant}: a hoard room heaped with gems, and a smaller strongroom joined to it by a walled passage. The prospector arrives beside the PLOVER monolith.`,
      'A short tunnel was dug towards the vault long ago. It ends in rubble.',
      'A scroll of PLOVER lies beside where you arrive. Reading it takes you back to where you read the first one.',
      'There are no stairs and no door out. The other ways out are to dig with the pick, or to read a scroll of XYZZY.',
    );
    return b;
  },
};

/** Where everything goes: the hoard room or rooms, the smaller strongroom, and the passage between. */
interface Plan {
  readonly hoard: Rect[];
  readonly inner: Rect;
  /** The side of the hoard the strongroom is on: 1 for east, -1 for west. */
  readonly side: 1 | -1;
  readonly passage: number;
}

/** Size the rooms from the tuning and set them out across the middle of the map. */
function layOut(b: LevelBuilder, variant: string): Plan {
  const r = b.random;
  const side: 1 | -1 = r.chance(0.5) ? 1 : -1;
  const passage = between(r, TUNING.passageLength);
  const innerWidth = between(r, TUNING.innerRoom.width);
  const innerHeight = between(r, TUNING.innerRoom.height);
  // The hoard's sizes, as one block; twin chambers split it in two.
  let width: number;
  let heights: number[];
  let roomWidth = 0;
  if (variant === 'twin chambers') {
    roomWidth = between(r, TUNING.twinChambers.width);
    heights = [between(r, TUNING.twinChambers.height), between(r, TUNING.twinChambers.height)];
    width = roomWidth * 2 + TUNING.twinChambers.gap;
  } else {
    const size = variant === 'pillared hoard' ? TUNING.pillaredHoard : TUNING.strongroom;
    width = between(r, size.width);
    heights = [between(r, size.height)];
  }
  const height = Math.max(...heights);
  // Hoard walls, passage, strongroom walls, and three squares of rock at each end.
  const total = width + 2 + passage + innerWidth + 2;
  const left = Math.max(3, Math.floor((b.width - total) / 2) + r.int(-1, 1));
  const top = Math.max(3, Math.min(b.height - 3 - height, Math.floor((b.height - height) / 2) + r.int(-1, 1)));
  const hoardX = side === 1 ? left + 1 : left + innerWidth + 2 + passage + 1;
  const innerX = side === 1 ? hoardX + width + 1 + passage + 1 : left + 1;
  const hoard: Rect[] =
    variant === 'twin chambers'
      ? heights.map((h, i) => ({ x: hoardX + i * (roomWidth + TUNING.twinChambers.gap), y: top + r.int(0, height - h), width: roomWidth, height: h }))
      : [{ x: hoardX, y: top, width, height }];
  const innerY = Math.max(3, Math.min(b.height - 3 - innerHeight, top + r.int(-1, height - innerHeight + 1)));
  return { hoard, inner: { x: innerX, y: innerY, width: innerWidth, height: innerHeight }, side, passage };
}

/** The arch between twin chambers: a square of floor through the wall, on a row both share. */
function twinArch(b: LevelBuilder, rooms: readonly Rect[]): void {
  const [left, right] = rooms;
  if (!left || !right) return;
  const top = Math.max(left.y, right.y);
  const bottom = Math.min(left.y + left.height, right.y + right.height) - 1;
  const row = b.random.int(top, Math.max(top, bottom));
  for (let x = left.x + left.width; x < right.x; x++) b.set(x, row, 'floor', 'built', true);
}

/** Pillars standing in rows, every other square, clear of the walls. */
function pillars(b: LevelBuilder, rect: Rect): void {
  const step = TUNING.pillaredHoard.pillarSpacing;
  for (let y = rect.y + 1; y < rect.y + rect.height - 1; y += step) {
    for (let x = rect.x + 1; x < rect.x + rect.width - 1; x += step) b.set(x, y, 'pillar', 'built', true);
  }
}

/**
 * The walled passage from the hoard room to the smaller strongroom: out of
 * a door, along, a bend if the rows differ, and in at the other door. Rock
 * beside it becomes built wall, so it has stone on both sides.
 */
function joinInner(b: LevelBuilder, plan: Plan): void {
  const r = b.random;
  const near = plan.side === 1 ? plan.hoard[plan.hoard.length - 1] : plan.hoard[0];
  if (!near) return;
  const inner = plan.inner;
  const fromX = plan.side === 1 ? near.x + near.width : near.x - 1;
  const toX = plan.side === 1 ? inner.x - 1 : inner.x + inner.width;
  const fromY = r.int(near.y, near.y + near.height - 1);
  const toY = r.int(inner.y, inner.y + inner.height - 1);
  b.set(fromX, fromY, 'door', 'built', true);
  b.set(toX, toY, 'door', 'built', true);
  const turnAt = fromX + plan.side * r.int(1, plan.passage);
  const cut: Point[] = [];
  for (let x = fromX + plan.side; x !== turnAt + plan.side; x += plan.side) cut.push({ x, y: fromY });
  for (let y = fromY; y !== toY; y += Math.sign(toY - fromY)) cut.push({ x: turnAt, y: y + Math.sign(toY - fromY) });
  for (let x = turnAt + plan.side; x !== toX; x += plan.side) cut.push({ x, y: toY });
  for (const p of cut) if (b.ground(p.x, p.y) === 'rock') b.set(p.x, p.y, 'corridor', 'built', true);
  for (const p of cut) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) if (b.ground(p.x + dx, p.y + dy) === 'rock') b.set(p.x + dx, p.y + dy, 'wall', 'built', true);
    }
  }
}

/**
 * The old tunnel: broken through the north or south wall of the hoard room,
 * dug a few squares out into the rock, and choked with rubble at its end.
 */
function approach(b: LevelBuilder, hoard: readonly Rect[]): void {
  const r = b.random;
  const room = r.pick(hoard);
  // Towards the side with more rock, or either when they match.
  const above = room.y - 2;
  const below = b.height - (room.y + room.height) - 1;
  const north = above === below ? r.chance(0.5) : above > below;
  const dir = north ? -1 : 1;
  const x = r.int(room.x + 1, room.x + Math.max(1, room.width - 2));
  const wallY = north ? room.y - 1 : room.y + room.height;
  const length = between(r, TUNING.tunnelLength);
  const endY = Math.max(1, Math.min(b.height - 2, wallY + dir * length));
  const endX = Math.max(1, Math.min(b.width - 2, x + r.int(-3, 3)));
  const startY = wallY + dir;
  if (b.ground(x, startY) !== 'rock' || b.ground(endX, endY) !== 'rock') return;
  b.set(x, wallY, 'corridor', 'dug', false);
  if (!b.dig({ x, y: startY }, { x: endX, y: endY }, { wander: TUNING.tunnelWander })) {
    b.set(x, wallY, 'wall', 'built', true);
    return;
  }
  b.set(endX, endY, 'rubble', 'dug', false);
}

const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** The PLOVER monolith against a wall, and the prospector arriving on the floor beside it. */
function arrive(b: LevelBuilder, hoard: readonly Rect[]): void {
  const inHoard = (p: Point): boolean => hoard.some((r) => p.x >= r.x && p.y >= r.y && p.x < r.x + r.width && p.y < r.y + r.height);
  const floor = b.walkable().filter((p) => b.ground(p.x, p.y) === 'floor' && inHoard(p));
  const byWall = floor.filter((p) => SIDES.some((s) => b.ground(p.x + s.x, p.y + s.y) === 'wall'));
  const shuffled = b.random.shuffle(byWall.length > 0 ? byWall : floor);
  for (const spot of shuffled) {
    const beside = b.random.shuffle(SIDES).map((s) => ({ x: spot.x + s.x, y: spot.y + s.y })).find((p) => b.ground(p.x, p.y) === 'floor' && inHoard(p));
    if (!beside) continue;
    b.start = beside;
    b.feature('plover-monolith', spot.x, spot.y, true);
    // The scroll of PLOVER home lies on the floor next to where the prospector arrives.
    const home = b.random.shuffle(SIDES).map((s) => ({ x: beside.x + s.x, y: beside.y + s.y })).find((p) => b.ground(p.x, p.y) === 'floor' && inHoard(p) && (p.x !== spot.x || p.y !== spot.y));
    if (home) b.items.push({ id: 'plover-scroll', x: home.x, y: home.y });
    return;
  }
  // No room for the monolith: still arrive somewhere on the floor.
  const first = floor[0];
  if (first) b.start = first;
}

/** The hoard: the great heap far from the way in, chests, gem heaps and loose gems on the floor. */
function heap(b: LevelBuilder): void {
  const steps = b.distances(b.start);
  let farthest = b.start;
  let most = -1;
  for (const [k, d] of steps) {
    const p = { x: k % b.width, y: Math.floor(k / b.width) };
    if (d > most && b.ground(p.x, p.y) === 'floor') {
      most = d;
      farthest = p;
    }
  }
  b.feature('vault-hoard', farthest.x, farthest.y, false);
  const away = [b.start];
  for (let n = between(b.random, TUNING.chests); n > 0; n--) {
    const spot = b.freeSquare(away, 2);
    if (spot) b.feature('treasure-chest', spot.x, spot.y, false);
  }
  for (let n = between(b.random, TUNING.gemHeapScenery); n > 0; n--) {
    const spot = b.freeSquare(away, 2);
    if (spot) b.feature('gem-heap', spot.x, spot.y, false);
  }
  for (let n = between(b.random, TUNING.gemHeapItems); n > 0; n--) {
    const spot = b.freeSquare(away, 1);
    if (spot) b.items.push({ id: 'gem-heap', x: spot.x, y: spot.y });
  }
  // Loose gems gather round the great heap first, then anywhere.
  const centre = farthest;
  for (let n = between(b.random, TUNING.gems); n > 0; n--) {
    const near = b.random.chance(0.5) ? { x: centre.x + b.random.int(-2, 2), y: centre.y + b.random.int(-2, 2) } : null;
    const taken = (p: Point): boolean => [...b.features, ...b.items].some((t) => t.x === p.x && t.y === p.y) || (p.x === b.start.x && p.y === b.start.y);
    const spot = near && b.ground(near.x, near.y) === 'floor' && !taken(near) ? near : b.freeSquare(away, 1);
    if (spot) b.items.push({ id: b.random.pick(TUNING.gemKinds), x: spot.x, y: spot.y });
  }
}
