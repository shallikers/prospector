import type { Point } from '../rules/grid';
import type { TileMap } from '../rules/tileMap';
import { openTest, type Strip, type WallPlan } from './wallPlan';

/**
 * Where each stone of the dungeon's stonework goes: blocks in room walls,
 * rocks in corridor walls, pebbles on corridor floors, kerb stones along the
 * foot of room walls, and the floor tiles' small differences.
 *
 * It is plain layout with no three.js, so it can be tested on its own. Every
 * stone's size and tone comes from a hash of where it is, so the same level
 * always looks the same, as the seeded dungeons need.
 */

/** Which way a wall face looks: the direction you would walk to leave the wall. */
export type Facing = 'north' | 'south' | 'east' | 'west';

/** A face of a wall that looks onto open floor. */
export interface WallFace {
  readonly kind: 'room' | 'corridor';
  readonly facing: Facing;
  /** Where the face stands: its x for east and west faces, its z for north and south. */
  readonly plane: number;
  /** Its extent along the wall, in x for north and south faces, in z for east and west. */
  readonly from: number;
  readonly to: number;
}

/** One stone, placed in world units. Width runs along a wall face, depth out of it. */
export interface Stone {
  /** The map square whose light it takes. */
  readonly cell: Point;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  /** Turn about the upright axis, in radians, so a stone's depth points out of its wall. */
  readonly turn: number;
  /** A small extra tilt, for rough rocks and pebbles. */
  readonly tilt: readonly [number, number];
  /** Its colour as a share of its surface's colour. */
  readonly tone: number;
}

/** The sizes the layout works to, from the look lab data file. */
export interface StoneSizes {
  readonly courseHeight: number;
  readonly blockLength: number;
  readonly blockGap: number;
  readonly blockDepth: number;
  readonly shortestBlock: number;
  readonly blockTone: number;
  readonly rockSpacing: number;
  readonly rockRow: number;
  readonly rockSize: number;
  readonly rockDepth: number;
  readonly rockTone: number;
  readonly rockSizeSpread: number;
  readonly rockWander: number;
  readonly rockRowWander: number;
  readonly rockRowOverlap: number;
  readonly rockHeightSpread: number;
  readonly rockDepthSpread: number;
  readonly rockTwist: number;
  readonly rockTilt: number;
  readonly pebbleFlatness: number;
  readonly kerbHeight: number;
  readonly pebblesPerSquare: number;
  readonly pebbleSmallest: number;
  readonly pebbleLargest: number;
  readonly pebbleTone: number;
  readonly kerbLength: number;
  readonly kerbGap: number;
  readonly kerbRise: number;
  readonly kerbTone: number;
}

const OUT: Readonly<Record<Facing, readonly [number, number]>> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
/** The turn that points a stone's depth (local +z) out of a face. */
const TURN: Readonly<Record<Facing, number>> = { south: 0, north: Math.PI, east: Math.PI / 2, west: -Math.PI / 2 };

/** A number from 0 to 1 that depends only on its inputs: the same place always gives the same stone. */
export function hash(a: number, b: number, salt: number): number {
  let h = Math.imul(Math.round(a * 1000) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(Math.round(b * 1000) + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(salt + 1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** A tone of 1, give or take `spread`. */
const toneAt = (a: number, b: number, salt: number, spread: number): number => 1 + (hash(a, b, salt) * 2 - 1) * spread;

/**
 * Every wall face that looks onto open floor, joined along its wall so that
 * stonework can run across squares without a break.
 */
export function wallFaces(
  map: TileMap,
  plan: WallPlan,
  kindOf: (cell: Point) => WallFace['kind'] = (cell) => (map.at(cell).kind === 'wall' ? 'room' : 'corridor'),
): WallFace[] {
  const isOpen = openTest(map, plan);
  const pieces: WallFace[] = [];
  const nudge = 0.01;
  for (const box of plan.boxes) {
    const kind = kindOf(box.cell);
    // East and west faces span one band, so one look past the middle settles them.
    const midZ = (box.north + box.south) / 2;
    if (isOpen(box.east + nudge, midZ)) pieces.push({ kind, facing: 'east', plane: box.east, from: box.north, to: box.south });
    if (isOpen(box.west - nudge, midZ)) pieces.push({ kind, facing: 'west', plane: box.west, from: box.north, to: box.south });
    // North and south faces can run across several bands, so each band is looked at on its own.
    for (const [from, to] of bandsAcross(box.west, box.east, box.cell.x)) {
      const mid = (from + to) / 2;
      if (isOpen(mid, box.south + nudge)) pieces.push({ kind, facing: 'south', plane: box.south, from, to });
      if (isOpen(mid, box.north - nudge)) pieces.push({ kind, facing: 'north', plane: box.north, from, to });
    }
  }
  return joinFaces(pieces);
}

/** Split a span into the pieces that fall in each quarter of its square, at most four. */
function bandsAcross(from: number, to: number, centre: number): [number, number][] {
  const cuts = [-0.5, -0.25, 0, 0.25, 0.5].map((c) => centre + c).filter((c) => c > from + 1e-6 && c < to - 1e-6);
  const edges = [from, ...cuts, to];
  return edges.slice(1).map((end, i) => [edges[i] ?? from, end]);
}

/** Join faces that stand in the same plane, look the same way and touch end to end. */
function joinFaces(pieces: WallFace[]): WallFace[] {
  const groups = new Map<string, WallFace[]>();
  for (const piece of pieces) {
    const key = `${piece.kind}|${piece.facing}|${piece.plane.toFixed(4)}`;
    groups.set(key, [...(groups.get(key) ?? []), piece]);
  }
  const joined: WallFace[] = [];
  for (const group of groups.values()) {
    group.sort((a, b) => a.from - b.from);
    const run: WallFace[] = [];
    for (const piece of group) {
      const last = run.at(-1);
      if (last && Math.abs(piece.from - last.to) < 1e-6) run[run.length - 1] = { ...last, to: piece.to };
      else run.push(piece);
    }
    joined.push(...run);
  }
  return joined;
}

/** The point on a face at `along` its length, `out` in front of it. */
function onFace(face: WallFace, along: number, out: number): { x: number; z: number } {
  const [ox, oz] = OUT[face.facing];
  return ox !== 0 ? { x: face.plane + ox * out, z: along } : { x: along, z: face.plane + oz * out };
}

/** The square a stone on a face takes its light from: the wall square just behind the face. */
function cellBehind(face: WallFace, along: number): Point {
  const { x, z } = onFace(face, along, -0.05);
  return { x: Math.round(x), y: Math.round(z) };
}

/**
 * Blocks for a room wall face, laid in courses like brickwork: each course
 * starts half a block on from the one below. Joints are placed by world
 * position, so blocks line up from one square to the next.
 */
export function blocksFor(face: WallFace, wallHeight: number, sizes: StoneSizes): Stone[] {
  const stones: Stone[] = [];
  const courses = Math.max(1, Math.round(wallHeight / sizes.courseHeight));
  const course = wallHeight / courses;
  const gap = sizes.blockGap;
  for (let k = 0; k < courses; k++) {
    const offset = (k % 2) * (sizes.blockLength / 2);
    // The joints in this course, keeping clear of the face's ends so no block is a sliver.
    const joints: number[] = [];
    for (let m = Math.floor((face.from - offset) / sizes.blockLength) + 1; ; m++) {
      const joint = offset + m * sizes.blockLength;
      if (joint >= face.to - sizes.shortestBlock) break;
      if (joint > face.from + sizes.shortestBlock) joints.push(joint);
    }
    const edges = [face.from, ...joints, face.to];
    for (let n = 0; n + 1 < edges.length; n++) {
      const start = edges[n] ?? face.from;
      const end = edges[n + 1] ?? face.to;
      const along = (start + end) / 2;
      // Half the block sits inside the wall, half stands proud of it.
      const { x, z } = onFace(face, along, 0);
      stones.push({
        cell: cellBehind(face, along),
        x,
        y: k * course + course / 2,
        z,
        width: end - start - gap,
        height: course - gap,
        depth: sizes.blockDepth * 2,
        turn: TURN[face.facing],
        tilt: [0, 0],
        tone: toneAt(along, k, 1, sizes.blockTone),
      });
    }
  }
  return stones;
}

/** Rough rocks for a corridor wall face: lumps bedded into the face in loose rows. */
export function rocksFor(face: WallFace, wallHeight: number, sizes: StoneSizes): Stone[] {
  const stones: Stone[] = [];
  const rows = Math.max(1, Math.round(wallHeight / sizes.rockRow));
  const row = wallHeight / rows;
  const count = Math.max(1, Math.round((face.to - face.from) / sizes.rockSpacing));
  const spacing = (face.to - face.from) / count;
  for (let k = 0; k < rows; k++) {
    for (let n = 0; n < count; n++) {
      const seed = face.from + n * spacing;
      const size = sizes.rockSize * (1 - sizes.rockSizeSpread / 2 + hash(seed, k, 3) * sizes.rockSizeSpread);
      const width = Math.min(size, spacing * 1.25);
      // Wander a little from the even spacing, but never past the face's ends, so no rock pokes round a corner.
      const wandered = face.from + (n + 0.5 + (hash(seed, k, 2) - 0.5) * sizes.rockWander) * spacing;
      const along = Math.min(face.to - width * 0.35, Math.max(face.from + width * 0.35, wandered));
      const height = Math.min(row * (1 + sizes.rockRowOverlap + hash(seed, k, 4) * sizes.rockHeightSpread), size);
      // The top row stays under the wall's top, so rocks never poke above it.
      const y = Math.min(k * row + row / 2 + (hash(seed, k, 5) - 0.5) * row * sizes.rockRowWander, wallHeight - height * 0.4);
      const { x, z } = onFace(face, along, 0);
      stones.push({
        cell: cellBehind(face, along),
        x,
        y,
        z,
        width,
        height,
        depth: sizes.rockDepth * (1 - sizes.rockDepthSpread / 2 + hash(seed, k, 6) * sizes.rockDepthSpread),
        turn: TURN[face.facing] + (hash(seed, k, 7) - 0.5) * sizes.rockTwist,
        tilt: [(hash(seed, k, 8) - 0.5) * sizes.rockTilt, (hash(seed, k, 9) - 0.5) * sizes.rockTilt],
        tone: toneAt(seed, k, 10, sizes.rockTone),
      });
    }
  }
  return stones;
}

/** How a damaged built place breaks its stone, at full damage, from the look lab data file. */
export interface DamageSizes {
  readonly blockTilt: number;
  readonly blockTwist: number;
  readonly blockChip: number;
  readonly blockPush: number;
  readonly blockDarken: number;
  readonly blockMissing: number;
  readonly rubblePerSquare: number;
  readonly rubbleSmallest: number;
  readonly rubbleLargest: number;
  readonly rubbleReach: number;
}

/**
 * A wall block or kerb as damage leaves it: tipped, turned, chipped smaller, pushed in or out and darkened, by up
 * to `amount` of the full damage. Some fall out altogether, and give nothing.
 */
export function damaged(stone: Stone, amount: number, sizes: DamageSizes): Stone | null {
  if (amount <= 0) return stone;
  const at = (salt: number): number => hash(stone.x + stone.y * 7.3, stone.z - stone.y * 3.1, salt);
  if (at(30) < amount * sizes.blockMissing) return null;
  const spread = (salt: number): number => (at(salt) * 2 - 1) * amount;
  const chip = 1 - at(31) * amount * sizes.blockChip;
  return {
    ...stone,
    width: stone.width * chip,
    height: stone.height * (1 - at(32) * amount * sizes.blockChip),
    depth: stone.depth + spread(33) * sizes.blockPush * 2,
    turn: stone.turn + spread(34) * sizes.blockTwist,
    tilt: [stone.tilt[0] + spread(35) * sizes.blockTilt, stone.tilt[1] + spread(36) * sizes.blockTilt],
    tone: stone.tone * (1 - at(37) * amount * sizes.blockDarken),
  };
}

/** Chunks of stone fallen from a wall face, lying on the floor in front of it, more where it is more damaged. */
export function rubbleFor(face: WallFace, amountAt: (cell: Point) => number, sizes: DamageSizes): Stone[] {
  const stones: Stone[] = [];
  const tries = Math.round((face.to - face.from) * sizes.rubblePerSquare);
  for (let n = 0; n < tries; n++) {
    const along = face.from + hash(face.plane, face.from + n, 40) * (face.to - face.from);
    const amount = amountAt(cellBehind(face, along));
    // Each chunk is kept by chance, so a lightly damaged wall has a few and a ruined one many.
    if (hash(along, face.plane, 41) >= amount) continue;
    // Bigger chunks lie nearer the wall, small ones roll further.
    const size = sizes.rubbleSmallest + hash(along, n, 42) * (sizes.rubbleLargest - sizes.rubbleSmallest);
    const out = size / 2 + hash(face.plane + n, along, 43) ** 2 * sizes.rubbleReach;
    const { x, z } = onFace(face, along, out);
    stones.push({
      cell: { x: Math.round(x), y: Math.round(z) },
      x,
      y: size * 0.2,
      z,
      width: size * (0.8 + hash(x, z, 44) * 0.5),
      height: size * (0.5 + hash(x, z, 45) * 0.4),
      depth: size,
      turn: hash(x, z, 46) * Math.PI * 2,
      tilt: [(hash(x, z, 47) - 0.5) * 0.8, (hash(x, z, 48) - 0.5) * 0.8],
      tone: toneAt(x, z, 49, 0.15),
    });
  }
  return stones;
}

/** An area of floor, as edges in world units, with the square it takes its light from. */
export interface FloorArea {
  readonly cell: Point;
  readonly west: number;
  readonly east: number;
  readonly north: number;
  readonly south: number;
}

/** The whole of an open square, as a floor area. */
export const squareArea = (cell: Point): FloorArea => ({ cell, west: cell.x - 0.5, east: cell.x + 0.5, north: cell.y - 0.5, south: cell.y + 0.5 });

/** Pebbles scattered over an area of corridor floor, half sunk into its packed base. */
export function pebblesFor(area: FloorArea, sizes: StoneSizes): Stone[] {
  const stones: Stone[] = [];
  const width = area.east - area.west;
  const length = area.south - area.north;
  const count = Math.round(sizes.pebblesPerSquare * width * length);
  for (let n = 0; n < count; n++) {
    const size = sizes.pebbleSmallest + hash(area.west + area.north, n, 11) * (sizes.pebbleLargest - sizes.pebbleSmallest);
    // Keep each pebble inside its area, so none pokes into a wall.
    const x = area.west + size / 2 + hash(area.west, area.north + n, 12) * Math.max(0, width - size);
    const z = area.north + size / 2 + hash(area.north, area.west + n, 13) * Math.max(0, length - size);
    stones.push({
      cell: area.cell,
      x,
      y: 0,
      z,
      width: size * (0.9 + hash(x, z, 14) * 0.5),
      height: size * sizes.pebbleFlatness,
      depth: size,
      turn: hash(x, z, 15) * Math.PI * 2,
      tilt: [(hash(x, z, 16) - 0.5) * 0.3, 0],
      tone: toneAt(x, z, 17, sizes.pebbleTone),
    });
  }
  return stones;
}

/**
 * Join strips of floor that line up end to end into longer runs, so kerb
 * stones can be cut evenly along a whole wall. Strips side by side in a row
 * join first, then strips one above the other in a column.
 */
export function joinStrips(strips: readonly Strip[]): Strip[] {
  // Strips are grouped by the line they lie on and sorted along it, so each join is found in one pass.
  const key = (n: number): string => n.toFixed(5);
  const merge = (list: readonly Strip[], inRow: boolean): Strip[] => {
    const groups = new Map<string, Strip[]>();
    for (const strip of list) {
      const k = inRow ? `${key(strip.north)} ${key(strip.south)}` : `${key(strip.west)} ${key(strip.east)}`;
      const group = groups.get(k);
      if (group) group.push(strip);
      else groups.set(k, [strip]);
    }
    const runs: Strip[] = [];
    for (const group of groups.values()) {
      group.sort((a, b) => (inRow ? a.west - b.west : a.north - b.north));
      let run = null as Strip | null;
      for (const strip of group) {
        const touches = run && (inRow ? Math.abs(run.east - strip.west) < 1e-6 : Math.abs(run.south - strip.north) < 1e-6);
        if (run && touches) run = inRow ? { ...run, east: strip.east } : { ...run, south: strip.south };
        else {
          if (run) runs.push(run);
          run = strip;
        }
      }
      if (run) runs.push(run);
    }
    return runs;
  };
  return merge(merge(strips, true), false);
}

/**
 * Kerb stones along a strip of floor at the foot of a room wall. The strip's
 * long side is cut into stones about `kerbLength` long.
 */
export function kerbsFor(strip: Strip, sizes: StoneSizes): Stone[] {
  const stones: Stone[] = [];
  const alongX = strip.east - strip.west >= strip.south - strip.north;
  const from = alongX ? strip.west : strip.north;
  const to = alongX ? strip.east : strip.south;
  const count = Math.max(1, Math.round((to - from) / sizes.kerbLength));
  const length = (to - from) / count;
  const across = alongX ? strip.south - strip.north : strip.east - strip.west;
  for (let n = 0; n < count; n++) {
    const mid = from + (n + 0.5) * length;
    const x = alongX ? mid : (strip.west + strip.east) / 2;
    const z = alongX ? (strip.north + strip.south) / 2 : mid;
    stones.push({
      // A run can cross several squares: each stone takes the light of the square it lies in.
      cell: { x: Math.round(x), y: Math.round(z) },
      x,
      y: sizes.kerbRise,
      z,
      width: (alongX ? length : across) - sizes.kerbGap,
      height: sizes.kerbHeight,
      depth: (alongX ? across : length) - sizes.kerbGap,
      turn: 0,
      tilt: [0, 0],
      tone: toneAt(x, z, 18, sizes.kerbTone),
    });
  }
  return stones;
}

/** The map squares a stone's footprint reaches into, seen from above. A stone just touching an edge does not count. */
export function coveredSquares(stone: Stone): Point[] {
  const cos = Math.abs(Math.cos(stone.turn));
  const sin = Math.abs(Math.sin(stone.turn));
  const margin = 0.01;
  const halfX = Math.max(0, (cos * stone.width + sin * stone.depth) / 2 - margin);
  const halfZ = Math.max(0, (sin * stone.width + cos * stone.depth) / 2 - margin);
  const cells: Point[] = [];
  // `|| 0` turns the minus zero that rounding gives just below zero into a plain zero.
  for (let y = Math.round(stone.z - halfZ) || 0; y <= Math.round(stone.z + halfZ); y++) {
    for (let x = Math.round(stone.x - halfX) || 0; x <= Math.round(stone.x + halfX); x++) cells.push({ x, y });
  }
  return cells;
}
