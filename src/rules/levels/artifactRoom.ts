import type { Point } from '../grid';
import { isWalkable, type LevelBuilder } from './level';

/**
 * An artifact room: a small built shrine cut into solid rock after the
 * biome's generator has made the level. An obelisk stands on the middle
 * square with open floor round it, inside a ring of built wall with one
 * door. A short dug passage joins the door to the nearest passage or room.
 *
 * The usual room is 3 by 3 inside a 5 by 5 ring. The larger one is 5 by 5
 * inside a 7 by 7 ring, with a brazier on each corner of the floor.
 */

export interface ArtifactRoomOptions {
  /** A 5 by 5 floor with braziers at the corners, instead of the usual 3 by 3. */
  readonly large: boolean;
  /** A scroll left on the floor beside the obelisk, by its item id, if any. */
  readonly scroll?: string | undefined;
}

export interface ArtifactRoom {
  /** The obelisk's square, the room's centre. */
  readonly centre: Point;
  readonly door: Point;
  /** Where the scroll lies, if one was asked for. */
  readonly scroll: Point | null;
}

const SIDES: readonly Point[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

/**
 * Cut an artifact room into the level, or do nothing and return null when
 * there is no block of plain rock big enough. It never touches the outer
 * edge, cuts only plain rock, and joins the room to ground the prospector
 * can already walk to from the stairs up, so the stairs stay joined.
 */
export function cutArtifactRoom(b: LevelBuilder, options: ArtifactRoomOptions): ArtifactRoom | null {
  const size = options.large ? 7 : 5;
  const w = b.width;
  const h = b.height;
  const occupied = new Set([...b.features, ...b.items, ...b.monsters].map((p) => p.y * w + p.x));
  const plain = (x: number, y: number): boolean => b.interior(x, y) && b.ground(x, y) === 'rock' && !occupied.has(y * w + x);

  // Steps through plain rock from ground the prospector can reach: 0 on that ground, then 1, 2, ... outwards.
  const reach = isWalkable(b.ground(b.start.x, b.start.y)) ? b.distances(b.start) : new Map<number, number>();
  const steps = new Int32Array(w * h).fill(-1);
  const back = new Int32Array(w * h).fill(-1);
  const queue: number[] = [];
  for (const k of reach.keys()) {
    const g = b.ground(k % w, Math.floor(k / w));
    if (g !== 'floor' && g !== 'corridor') continue;
    steps[k] = 0;
    queue.push(k);
  }
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i] ?? 0;
    const hx = here % w;
    const hy = Math.floor(here / w);
    for (const s of SIDES) {
      const x = hx + s.x;
      const y = hy + s.y;
      const k = y * w + x;
      if (!plain(x, y) || (steps[k] ?? 0) !== -1) continue;
      steps[k] = (steps[here] ?? 0) + 1;
      back[k] = here;
      queue.push(k);
    }
  }

  // How many plain rock squares lie above and left of each corner, to test a block in one look.
  const sums = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      sums[(y + 1) * (w + 1) + x + 1] = (plain(x, y) ? 1 : 0) + (sums[y * (w + 1) + x + 1] ?? 0) + (sums[(y + 1) * (w + 1) + x] ?? 0) - (sums[y * (w + 1) + x] ?? 0);
    }
  }
  const rockIn = (x: number, y: number, n: number): number =>
    (sums[(y + n) * (w + 1) + x + n] ?? 0) - (sums[y * (w + 1) + x + n] ?? 0) - (sums[(y + n) * (w + 1) + x] ?? 0) + (sums[y * (w + 1) + x] ?? 0);

  // Every place the room fits, with its door in the middle of one side, scored by how far the door's
  // passage must run. A block with a ring of rock round it as well is preferred, so the shrine stands alone.
  interface Place { readonly x: number; readonly y: number; readonly door: Point; readonly out: Point; readonly cost: number }
  const half = (size - 1) / 2;
  const places: Place[] = [];
  for (let y = 1; y + size <= h - 1; y++) {
    for (let x = 1; x + size <= w - 1; x++) {
      if (rockIn(x, y, size) !== size * size) continue;
      const alone = x >= 2 && y >= 2 && x + size <= w - 2 && y + size <= h - 2 && rockIn(x - 1, y - 1, size + 2) === (size + 2) * (size + 2);
      for (const s of SIDES) {
        const door = { x: x + half + s.x * half, y: y + half + s.y * half };
        const out = { x: door.x + s.x, y: door.y + s.y };
        const k = out.y * w + out.x;
        let run: number;
        if (b.inside(out.x, out.y) && reach.has(k) && (b.ground(out.x, out.y) === 'floor' || b.ground(out.x, out.y) === 'corridor')) run = 0;
        else if ((steps[k] ?? -1) > 0) run = steps[k] ?? 0;
        else continue;
        // A short dug passage looks best; a door straight onto a passage is fine too.
        places.push({ x, y, door, out, cost: run + (alone ? 0 : 4) + (run === 0 ? 2 : 0) });
      }
    }
  }
  // The passage runs back along the steps; it must not cut through the room's own block.
  const passageOf = (p: Place): number[] => {
    const path: number[] = [];
    for (let k = p.out.y * w + p.out.x; k !== -1 && (steps[k] ?? 0) > 0; k = back[k] ?? -1) path.push(k);
    return path;
  };
  const clearOfRoom = (p: Place): boolean =>
    passageOf(p).every((k) => {
      const x = k % w;
      const y = Math.floor(k / w);
      return x < p.x || y < p.y || x >= p.x + size || y >= p.y + size;
    });
  places.sort((a, c) => a.cost - c.cost);
  let best: Place[] = [];
  for (const p of places) {
    if (best.length > 0 && p.cost > (best[0]?.cost ?? 0)) break;
    if (clearOfRoom(p)) best.push(p);
  }
  if (best.length === 0) return null;
  const place = b.random.pick(best);

  // The room: a ring of built wall, lit floor inside, the obelisk in the middle.
  b.room({ x: place.x + 1, y: place.y + 1, width: size - 2, height: size - 2 }, true, 'built');
  b.set(place.door.x, place.door.y, 'door', 'built', true);
  // The passage, back along the steps to the nearest walkable ground.
  for (const k of passageOf(place)) b.set(k % w, Math.floor(k / w), 'corridor', 'dug', false);
  const centre = { x: place.x + half, y: place.y + half };
  b.feature('obelisk', centre.x, centre.y, true);
  if (options.large) {
    for (const dx of [-2, 2]) for (const dy of [-2, 2]) b.feature('brazier', centre.x + dx, centre.y + dy, true);
  }
  let scroll: Point | null = null;
  if (options.scroll) {
    // On the floor beside the obelisk, on the side away from the door.
    const away = { x: centre.x - Math.sign(place.door.x - centre.x), y: centre.y - Math.sign(place.door.y - centre.y) };
    const spot = away.x !== centre.x || away.y !== centre.y ? away : { x: centre.x + 1, y: centre.y };
    scroll = spot;
    b.items.push({ id: options.scroll, x: spot.x, y: spot.y });
  }
  return { centre, door: place.door, scroll };
}

/**
 * Where there is no rock left for a shrine, a lone obelisk on one square: at
 * the far end of a dead end, where it blocks nobody's way. A scroll, if one is
 * asked for, lies on the square before it. Returns null only if the level has
 * no dead end and no quiet corner at all.
 */
export function placeLoneObelisk(b: LevelBuilder, scroll: string | undefined, awayFrom: readonly Point[], minimum: number): ArtifactRoom | null {
  const taken = new Set([...b.features, ...b.monsters, ...b.items].map((p) => p.y * b.width + p.x));
  const reachable = b.distances(b.start);
  const blocked = new Set(b.features.filter((f) => f.blocks).map((f) => f.y * b.width + f.x));
  const open = (x: number, y: number): boolean => b.interior(x, y) && isWalkable(b.ground(x, y)) && !blocked.has(y * b.width + x);
  const neighbours = (p: Point): Point[] => {
    const out: Point[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && open(p.x + dx, p.y + dy)) out.push({ x: p.x + dx, y: p.y + dy });
    return out;
  };
  const candidates = b.walkable().filter((p) => {
    const g = b.ground(p.x, p.y);
    return (
      (g === 'floor' || g === 'corridor') &&
      reachable.has(p.y * b.width + p.x) &&
      !taken.has(p.y * b.width + p.x) &&
      awayFrom.every((a) => Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) >= minimum)
    );
  });
  // A dead end's last square has one way in; failing that, a corner with few ways round it.
  for (const most of [1, 2, 3]) {
    const ends = candidates.filter((p) => neighbours(p).length <= most);
    while (ends.length > 0) {
      const spot = ends.splice(b.random.int(0, ends.length - 1), 1)[0]!;
      if (!b.feature('obelisk', spot.x, spot.y, true)) continue;
      const before = neighbours(spot).find((n) => !taken.has(n.y * b.width + n.x) && b.ground(n.x, n.y) !== 'stairsUp' && b.ground(n.x, n.y) !== 'stairsDown') ?? null;
      if (scroll && before) b.items.push({ id: scroll, x: before.x, y: before.y });
      return { centre: spot, door: before ?? spot, scroll: scroll ? before : null };
    }
  }
  return null;
}
