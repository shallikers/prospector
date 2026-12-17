import TUNING from '../../../data/levels/vault.json';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, between, type LevelId, type Rect } from '../level';

/**
 * The treasure vault, reached only by the PLOVER jump: a small sealed room
 * with no door, heaped with gems. The prospector arrives beside the PLOVER
 * monolith. There are no stairs: the way out is to dig with the pick, or to
 * read the scroll of XYZZY.
 *
 * Variants: a strongroom, one plain chamber; twin chambers, two rooms
 * joined by an arch; a pillared hoard, one hall set with pillars.
 */
export const generator: BiomeGenerator = {
  biome: 'vault',
  variants: ['strongroom', 'twin chambers', 'pillared hoard'],
  populated: false,
  build(_level: LevelId, variant: string, seed: number): LevelBuilder {
    const b = new LevelBuilder(TUNING.width, TUNING.height, seed);
    if (variant === 'twin chambers') twinChambers(b);
    else if (variant === 'pillared hoard') pillaredHoard(b);
    else strongroom(b);
    arrive(b);
    heap(b);
    b.notes.push(
      `The vault, ${variant}: a sealed room with no door, heaped with gems. The prospector arrives beside the PLOVER monolith.`,
      'There are no stairs. The way out is to dig with the pick, or to read the scroll of XYZZY.',
    );
    return b;
  },
};

/** A rectangle of a size from the tuning, set near the middle of the map with a little drift. */
function placed(b: LevelBuilder, width: number, height: number): Rect {
  // At least two squares of rock between the walls and the map's edge.
  const w = Math.min(width, b.width - 6);
  const h = Math.min(height, b.height - 6);
  const x = Math.floor((b.width - w) / 2) + b.random.int(-1, 1);
  const y = Math.floor((b.height - h) / 2) + b.random.int(-1, 1);
  return { x: Math.max(3, Math.min(x, b.width - 3 - w)), y: Math.max(3, Math.min(y, b.height - 3 - h)), width: w, height: h };
}

/** One plain chamber. */
function strongroom(b: LevelBuilder): void {
  const size = TUNING.strongroom;
  b.room(placed(b, between(b.random, size.width), between(b.random, size.height)), true);
}

/** Two chambers side by side, one wall between them, joined by an arch. */
function twinChambers(b: LevelBuilder): void {
  const size = TUNING.twinChambers;
  const w = between(b.random, size.width);
  const leftHeight = between(b.random, size.height);
  const rightHeight = between(b.random, size.height);
  const whole = placed(b, w * 2 + size.gap, Math.max(leftHeight, rightHeight));
  const left: Rect = { x: whole.x, y: whole.y + b.random.int(0, whole.height - leftHeight), width: w, height: leftHeight };
  const right: Rect = { x: whole.x + w + size.gap, y: whole.y + b.random.int(0, whole.height - rightHeight), width: w, height: rightHeight };
  b.room(left, true);
  b.room(right, true);
  // The arch: a square of floor through the wall, on a row both chambers share.
  const top = Math.max(left.y, right.y);
  const bottom = Math.min(left.y + left.height, right.y + right.height) - 1;
  const row = b.random.int(top, Math.max(top, bottom));
  for (let x = left.x + w; x < right.x; x++) b.set(x, row, 'floor', 'built', true);
}

/** One hall with pillars standing in rows, every other square. */
function pillaredHoard(b: LevelBuilder): void {
  const size = TUNING.pillaredHoard;
  const rect = placed(b, between(b.random, size.width), between(b.random, size.height));
  b.room(rect, true);
  const step = size.pillarSpacing;
  for (let y = rect.y + 1; y < rect.y + rect.height - 1; y += step) {
    for (let x = rect.x + 1; x < rect.x + rect.width - 1; x += step) b.set(x, y, 'pillar', 'built', true);
  }
}

const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** The PLOVER monolith against a wall, and the prospector arriving on the floor beside it. */
function arrive(b: LevelBuilder): void {
  const floor = b.walkable().filter((p) => b.ground(p.x, p.y) === 'floor');
  const byWall = floor.filter((p) => SIDES.some((s) => b.ground(p.x + s.x, p.y + s.y) === 'wall'));
  const shuffled = b.random.shuffle(byWall.length > 0 ? byWall : floor);
  for (const spot of shuffled) {
    const beside = b.random.shuffle(SIDES).map((s) => ({ x: spot.x + s.x, y: spot.y + s.y })).find((p) => b.ground(p.x, p.y) === 'floor');
    if (!beside) continue;
    b.start = beside;
    b.feature('plover-monolith', spot.x, spot.y, true);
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
