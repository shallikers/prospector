import TUNING from '../../../data/levels/river-argand.json';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, between, type LevelId, type Rect } from '../level';
import {
  AROUND,
  SIDES,
  blob,
  blockedBy,
  deadEndCaves,
  farthest,
  joinAll,
  joinChambers,
  layChambers,
  placeBlocking,
  type Chamber,
  type RouteOptions,
} from './wildDeep/caves';

/**
 * The River Argand, level 10: the great river the gnomes could never bridge.
 * It flows in at the north edge of the level and out at the south, four to
 * six squares of deep water with a strip of shallows along each bank. The
 * dwarves' one grand bridge crosses it: three squares wide, built of stone,
 * with statues and banners at each end and wide built ways leading up to it
 * from a hall on each bank. There is no other way across: no ford, and no
 * second bridge. On each bank, side caves open off winding tunnels, some of
 * them dead ends, and a few caves open onto the water. The stairs up are on
 * one bank and the stairs down on the other, so the bridge must be crossed.
 *
 * Variants: a straight gorge; a winding gorge; split banks, where dry
 * chasms crack off the river into the banks, and the tunnels go round them.
 *
 * This generator never calls connect() or tunnel(), which would throw extra
 * bridges across the river. Its tunnels cut only through rock.
 */
export const generator: BiomeGenerator = {
  biome: 'river-argand',
  variants: ['straight gorge', 'winding gorge', 'split banks'],
  build(_level: LevelId, variant: string, seed: number): LevelBuilder {
    const b = new LevelBuilder(TUNING.width, TUNING.height, seed);
    const bridgeRow = b.random.int(Math.round(b.height * (TUNING.bridgeBand[0] ?? 0.35)), Math.round(b.height * (TUNING.bridgeBand[1] ?? 0.65)) - TUNING.bridge.width);
    const gorge = carveRiver(b, variant === 'winding gorge', bridgeRow);
    const bridge = buildBridge(b, gorge, bridgeRow);
    if (variant === 'split banks') sideChasms(b, gorge, bridge);
    const tunnel: RouteOptions = {
      made: 'natural',
      bend: TUNING.bend,
      scale: TUNING.bendScale,
      jitter: TUNING.jitter,
      hug: TUNING.hug,
      rim: TUNING.rim,
      apart: TUNING.apart,
      widen: TUNING.tunnelWidth,
    };
    let caves = 0;
    let shore = 0;
    let tunnels = 0;
    let deadEnds = 0;
    for (const side of ['west', 'east'] as const) {
      const hall = side === 'west' ? bridge.westHall : bridge.eastHall;
      const area = bankArea(b, gorge, side);
      const banks = shoreCaves(b, gorge, side, bridge);
      const chambers = layChambers(b, between(b.random, TUNING.chambers), {
        width: TUNING.chamberWidth,
        height: TUNING.chamberHeight,
        gap: TUNING.chamberGap,
        rough: TUNING.roughness,
        area,
      });
      const network = joinChambers(b, [hall, ...banks, ...chambers], {
        loops: between(b.random, TUNING.loops),
        branches: between(b.random, TUNING.forks),
        spurs: between(b.random, TUNING.deadEnds),
        spurLength: TUNING.deadEndLength,
        stretch: TUNING.stretch,
        detour: TUNING.detour,
        detourOver: TUNING.detourOver,
        tunnel,
      });
      const ends = deadEndCaves(b, network.tunnels.flat(), between(b.random, TUNING.deadEndCaves), { ...TUNING.deadEndCave, rough: TUNING.roughness, area }, tunnel);
      caves += chambers.length + ends.length;
      shore += banks.length;
      tunnels += network.tunnels.length;
      deadEnds += network.deadEnds.length + ends.length;
    }
    joinAll(b, bridge.west, tunnel);
    placeStairs(b, gorge, bridge);
    dress(b, gorge, bridge);

    const what: Record<string, string> = {
      'straight gorge': 'the river runs nearly straight down the level',
      'winding gorge': 'the river winds down the level',
      'split banks': 'dry chasms crack off the river into both banks, and the tunnels go round them',
    };
    b.notes.unshift(`The River Argand, ${variant}: ${what[variant] ?? variant}.`);
    b.notes.push('The river flows in at the north edge and out at the south. Its deep middle, four to six squares wide, cannot be crossed on foot. A strip of shallows along each bank can be waded.');
    b.notes.push("The dwarves' grand stone bridge is the only way across: three squares wide, with statues and banners at each end. A wide built way leads up to it from a hall on each bank.");
    b.notes.push(`${caves} side caves open off ${tunnels} winding tunnels; ${deadEnds} of the tunnels are dead ends. ${shore === 1 ? 'One cave opens' : `${shore} caves open`} onto the water.`);
    b.notes.push('Mist hangs over the water. Gems glint in the rock at the water\'s edge.');
    b.notes.push('Something lives under the bridge.');
    return b;
  },
};

/** For each row: the deep water's first and last square, and the shallows' first and last. */
interface Row {
  readonly deepLeft: number;
  readonly deepRight: number;
  readonly left: number;
  readonly right: number;
}

/** The bridge: its rows and ends, and the hall on each bank that tunnels leave from. */
interface Bridge {
  readonly row: number;
  /** The bridgehead square at the middle of each end, on the bank. */
  readonly west: Point;
  readonly east: Point;
  readonly westHall: Chamber;
  readonly eastHall: Chamber;
  /** Every built square of the bridge, its heads, ways and halls. */
  readonly built: Set<number>;
  /** The statues, banners and braziers, placed once the tunnels are dug. */
  readonly blocks: readonly { readonly id: string; readonly x: number; readonly y: number; readonly turn: number }[];
}

/**
 * The river, top to bottom of the level. A straight river drifts a little;
 * a winding one swings from side to side. Its deep water changes width
 * slowly. It is at its widest under the bridge, and holds still for a few
 * rows each side of it. Along each
 * bank is a strip of shallows, widened where the river steps sideways so
 * the strip never breaks. Where the river meets the top and bottom edges,
 * all of it is deep: it flows on off the map.
 */
function carveRiver(b: LevelBuilder, winding: boolean, bridgeRow: number): Row[] {
  const low = Math.round(b.width * (TUNING.riverBand[0] ?? 0.4));
  const high = Math.round(b.width * (TUNING.riverBand[1] ?? 0.6));
  const start = b.random.int(Math.round(b.width * 0.47), Math.round(b.width * 0.53));
  const [least = 4, most = 6] = TUNING.deepWidth;
  const still = (y: number): boolean => y >= bridgeRow - TUNING.bridge.still && y < bridgeRow + TUNING.bridge.width + TUNING.bridge.still;
  const lefts: number[] = new Array<number>(b.height).fill(0);
  const rights: number[] = new Array<number>(b.height).fill(0);
  // The river is laid from the bridge outwards, up to the north edge and down to the south, so it is at its widest under the bridge.
  for (const step of [-1, 1]) {
    let x = start;
    let deep = most;
    let way = b.random.chance(0.5) ? 1 : -1;
    for (let y = bridgeRow; y >= 0 && y < b.height; y += step) {
      // Each row the river either shifts a square or changes width by one, never both, so its banks step one square at most.
      if (!still(y)) {
        if (b.random.chance(TUNING.widthChange)) {
          deep = Math.min(most, Math.max(least, deep + (b.random.chance(0.5) ? 1 : -1)));
        } else if (winding) {
          if (b.random.chance(TUNING.windFlip) || x + way < low || x + way > high) way = -way;
          if (b.random.chance(TUNING.windMove)) x += way;
        } else if (b.random.chance(TUNING.straightDrift)) {
          const shift = b.random.chance(0.5) ? 1 : -1;
          if (Math.abs(x + shift - start) <= TUNING.straightLimit) x += shift;
        }
      }
      const left = x - Math.floor(deep / 2);
      lefts[y] = left;
      rights[y] = left + deep - 1;
    }
  }
  const rows: Row[] = [];
  for (let y = 0; y < b.height; y++) {
    const deepLeft = lefts[y] ?? 0;
    const deepRight = rights[y] ?? 0;
    const near = [y - 1, y, y + 1].filter((r) => r >= 0 && r < b.height);
    const left = Math.min(...near.map((r) => lefts[r] ?? deepLeft)) - TUNING.shallows;
    const right = Math.max(...near.map((r) => rights[r] ?? deepRight)) + TUNING.shallows;
    rows.push({ deepLeft, deepRight, left, right });
    const edge = y === 0 || y === b.height - 1;
    for (let gx = left; gx <= right; gx++) b.set(gx, y, edge || (gx >= deepLeft && gx <= deepRight) ? 'deepWater' : 'shallowWater', 'natural', false);
  }
  return rows;
}

/** Which bank a square is on. */
function sideOf(gorge: readonly Row[], p: Point): 'west' | 'east' {
  const row = gorge[p.y];
  return row && p.x < (row.deepLeft + row.deepRight) / 2 ? 'west' : 'east';
}

/**
 * The grand bridge, three squares wide, built across the deep water and the
 * shallows. At each end a bridgehead, wider than the bridge, holds a statue
 * at each corner by the water and a banner at each far corner. From it a
 * wide built way, lit by wall torches, runs back to a hall in the rock, with
 * braziers in its corners. Tunnels leave each hall by its doors.
 */
function buildBridge(b: LevelBuilder, gorge: readonly Row[], row: number): Bridge {
  const span = gorge[row] ?? { deepLeft: 30, deepRight: 34, left: 29, right: 35 };
  const size = TUNING.bridge;
  const built = new Set<number>();
  const floor = (x: number, y: number): void => {
    if (!b.interior(x, y)) return;
    b.set(x, y, 'floor', 'built', true);
    built.add(y * b.width + x);
  };
  for (let y = row; y < row + size.width; y++) {
    for (let x = span.left; x <= span.right; x++) {
      b.set(x, y, 'bridge', 'built', true);
      built.add(y * b.width + x);
    }
  }
  const mid = row + Math.floor(size.width / 2);
  const halls: Chamber[] = [];
  const blocks: { id: string; x: number; y: number; turn: number }[] = [];
  const torches: { x: number; y: number; turn: number }[] = [];
  for (const dir of [-1, 1] as const) {
    const edge = dir < 0 ? span.left - 1 : span.right + 1;
    const out = (n: number): number => edge + dir * n;
    // The bridgehead: wider than the bridge by a square each side.
    for (let n = 0; n < size.headDepth; n++) for (let y = row - 1; y <= row + size.width; y++) floor(out(n), y);
    // The way: as wide as the bridge, back to the hall.
    const length = between(b.random, size.wayLength);
    for (let n = size.headDepth; n < size.headDepth + length; n++) for (let y = row; y < row + size.width; y++) floor(out(n), y);
    // The hall.
    const hw = between(b.random, size.hallWidth);
    const hh = between(b.random, size.hallHeight);
    const near = out(size.headDepth + length);
    const far = out(size.headDepth + length + hw - 1);
    const hall: Rect = { x: Math.min(near, far), y: mid - Math.floor(hh / 2), width: hw, height: hh };
    for (let y = hall.y; y < hall.y + hall.height; y++) for (let x = hall.x; x < hall.x + hall.width; x++) floor(x, y);
    // Statues by the water, banners at the far corners of the bridgehead.
    blocks.push({ id: 'dwarf-king-statue', x: out(0), y: row - 1, turn: dir < 0 ? 3 : 1 });
    blocks.push({ id: 'dwarf-king-statue', x: out(0), y: row + size.width, turn: dir < 0 ? 3 : 1 });
    blocks.push({ id: 'banner-pole', x: out(size.headDepth - 1), y: row - 1, turn: 0 });
    blocks.push({ id: 'banner-pole', x: out(size.headDepth - 1), y: row + size.width, turn: 0 });
    for (const [cx, cy] of [
      [hall.x, hall.y],
      [hall.x + hall.width - 1, hall.y],
      [hall.x, hall.y + hall.height - 1],
      [hall.x + hall.width - 1, hall.y + hall.height - 1],
    ] as const) {
      // A brazier in each corner of the hall, except where the way comes in.
      if (cy >= row && cy < row + size.width) continue;
      blocks.push({ id: 'brazier', x: cx, y: cy, turn: 0 });
    }
    for (let n = size.headDepth + 1; n < size.headDepth + length; n += 3) {
      torches.push({ x: out(n), y: row - 1, turn: 0 }, { x: out(n), y: row + size.width, turn: 2 });
    }
    halls.push({ rect: hall, centre: { x: hall.x + Math.floor(hall.width / 2), y: mid }, squares: [], kind: 'hall' });
  }
  // Built walls round everything built, but never on the water.
  for (const k of built) {
    const x = k % b.width;
    const y = Math.floor(k / b.width);
    for (const n of AROUND) if (b.ground(x + n.x, y + n.y) === 'rock') b.set(x + n.x, y + n.y, 'wall', 'built', true);
  }
  for (const t of torches) if (b.ground(t.x, t.y) === 'wall') b.feature('wall-torch', t.x, t.y, false, t.turn);
  // Doors out of each hall: on its far wall and its two long sides.
  for (const hall of halls) {
    const r = hall.rect;
    const westward = hall.centre.x < (span.left + span.right) / 2;
    const doors: Point[] = [
      { x: westward ? r.x - 1 : r.x + r.width, y: r.y + b.random.int(1, r.height - 2) },
      { x: r.x + b.random.int(1, r.width - 2), y: r.y - 1 },
      { x: r.x + b.random.int(1, r.width - 2), y: r.y + r.height },
    ];
    for (const d of doors) {
      if (!b.interior(d.x, d.y) || b.ground(d.x, d.y) !== 'wall') continue;
      b.set(d.x, d.y, 'door', 'built', true);
      hall.squares.push(d);
    }
    b.feature('wall-banner', r.x + Math.floor(r.width / 2), r.y - 1, false, 0);
  }
  // The deck and its parapets are drawn from the bridge squares themselves.
  const [westHall, eastHall] = halls as [Chamber, Chamber];
  return { row, west: { x: span.left - 1, y: mid }, east: { x: span.right + 1, y: mid }, westHall, eastHall, built, blocks };
}

/** The rock of one bank, for its side caves, kept back from the river. */
function bankArea(b: LevelBuilder, gorge: readonly Row[], side: 'west' | 'east'): Rect {
  if (side === 'west') return { x: 1, y: 1, width: Math.min(...gorge.map((r) => r.left)) - 3, height: b.height - 2 };
  const x = Math.max(...gorge.map((r) => r.right)) + 3;
  return { x, y: 1, width: b.width - 1 - x, height: b.height - 2 };
}

/**
 * Caves that open onto the water: each sits against the shallows of its
 * bank, away from the bridge, so the shallows lead into it.
 */
function shoreCaves(b: LevelBuilder, gorge: readonly Row[], side: 'west' | 'east', bridge: Bridge): Chamber[] {
  const caves: Chamber[] = [];
  const wanted = between(b.random, TUNING.shoreCaves);
  for (let tries = 0; tries < 60 && caves.length < wanted; tries++) {
    const width = between(b.random, TUNING.chamberWidth);
    const height = between(b.random, TUNING.chamberHeight);
    const y = b.random.int(3, b.height - height - 3);
    if (y + height >= bridge.row - TUNING.shoreGap && y <= bridge.row + TUNING.bridge.width + TUNING.shoreGap) continue;
    const rows = gorge.slice(y, y + height);
    const x = side === 'west' ? Math.min(...rows.map((r) => r.left)) - width : Math.max(...rows.map((r) => r.right)) + 1;
    const rect = { x, y, width, height };
    if (x < 3 || x + width > b.width - 3) continue;
    // Rock all round it, but for the river itself.
    let clear = true;
    for (let yy = y - TUNING.chamberGap; yy < y + height + TUNING.chamberGap && clear; yy++) {
      for (let xx = x - TUNING.chamberGap; xx < x + width + TUNING.chamberGap && clear; xx++) {
        const g = b.ground(xx, yy);
        if (b.interior(xx, yy) && g !== 'rock' && g !== 'shallowWater' && g !== 'deepWater') clear = false;
      }
    }
    if (!clear) continue;
    const cave = blob(b, rect, { rough: TUNING.roughness, kind: 'shore' });
    if (!cave) continue;
    if (!cave.squares.some((p) => SIDES.some((s) => b.ground(p.x + s.x, p.y + s.y) === 'shallowWater'))) {
      for (const p of cave.squares) b.set(p.x, p.y, 'rock', 'natural', false);
      continue;
    }
    caves.push(cave);
  }
  return caves;
}

/** The stairs: up on one bank, down on the other, each as far from the bridge as its bank allows, in a cave if it can be. */
function placeStairs(b: LevelBuilder, gorge: readonly Row[], bridge: Bridge): void {
  const pick = (landing: Point, side: 'west' | 'east'): Point =>
    farthest(b, landing, ['floor'], (p) => sideOf(gorge, p) === side && b.at(p.x, p.y).made === 'natural') ??
    farthest(b, landing, ['corridor'], (p) => sideOf(gorge, p) === side) ??
    landing;
  const westStairs = pick(bridge.west, 'west');
  const eastStairs = pick(bridge.east, 'east');
  const [up, down] = b.random.chance(0.5) ? [westStairs, eastStairs] : [eastStairs, westStairs];
  b.set(up.x, up.y, 'stairsUp');
  b.set(down.x, down.y, 'stairsDown');
  b.start = up;
  b.exit = down;
}

/**
 * Split banks: dry chasms crack off the river into the rock of the banks,
 * away from the bridge. They are cut before the tunnels, which go round
 * them: there is no bridge over them.
 */
function sideChasms(b: LevelBuilder, gorge: readonly Row[], bridge: Bridge): void {
  let made = 0;
  for (let n = between(b.random, TUNING.sideChasms), tries = 0; n > 0 && tries < 30; tries++) {
    let y = b.random.int(4, b.height - 5);
    if (Math.abs(y - bridge.row) < TUNING.bridge.width + TUNING.shoreGap + 2) continue;
    const row = gorge[y];
    if (!row) continue;
    const way = b.random.chance(0.5) ? -1 : 1;
    let x = way < 0 ? row.left - 1 : row.right + 1;
    let cut = 0;
    for (let i = between(b.random, TUNING.sideChasmLength); i > 0; i--) {
      if (!b.interior(x, y) || x < 3 || x > b.width - 4 || b.ground(x, y) !== 'rock') break;
      b.set(x, y, 'chasm', 'natural', false);
      cut++;
      if (b.random.chance(0.35)) {
        const ny = y + (b.random.chance(0.5) ? 1 : -1);
        if (ny >= 3 && ny < b.height - 3 && Math.abs(ny - bridge.row) >= TUNING.bridge.width + 3 && b.ground(x, ny) === 'rock') {
          b.set(x, ny, 'chasm', 'natural', false);
          y = ny;
        }
      }
      x += way;
    }
    if (cut > 0) {
      made++;
      n--;
    }
  }
  if (made > 0) b.notes.push(`${made} dry chasms split the banks. There is no way over them: the tunnels go round.`);
}

/** Scenery: gems in the rock at the water's edge, bones by the bridge, mooring posts, stalagmites in the caves, bones on the banks. */
function dress(b: LevelBuilder, gorge: readonly Row[], bridge: Bridge): void {
  for (const p of bridge.blocks) b.feature(p.id, p.x, p.y, true, p.turn);
  const edge: Point[] = [];
  for (let y = 2; y < b.height - 2; y++) {
    const row = gorge[y];
    if (!row || Math.abs(y - bridge.row) < 5) continue;
    for (const x of [row.left - 1, row.right + 1]) if (b.ground(x, y) === 'rock') edge.push({ x, y });
  }
  for (const p of b.random.shuffle(edge).slice(0, between(b.random, TUNING.gemSeams))) b.feature('gem-in-rock', p.x, p.y, false);
  // Bones by the bridge: something under it eats well.
  const near: Point[] = [];
  for (const landing of [bridge.west, bridge.east]) {
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const g = b.ground(landing.x + dx, landing.y + dy);
        if (g === 'shallowWater' || (g === 'floor' && !b.features.some((f) => f.x === landing.x + dx && f.y === landing.y + dy))) near.push({ x: landing.x + dx, y: landing.y + dy });
      }
    }
  }
  for (const p of b.random.shuffle(near).slice(0, 3)) b.feature('bone-pile', p.x, p.y, false);
  const away = [b.start, ...(b.exit ? [b.exit] : []), bridge.west, bridge.east];
  // Stalagmites stand only where blockSafe keeps the squares round them joined, so they cannot cut the stairs apart.
  // The stairs down are recorded again afterwards, which spares a walk of the whole level for each one.
  const exit = b.exit;
  b.exit = null;
  const blocked = blockedBy(b);
  let left = between(b.random, TUNING.stalagmites);
  for (const p of b.random.shuffle(b.walkable())) {
    if (left <= 0) break;
    if (b.ground(p.x, p.y) !== 'floor' || b.at(p.x, p.y).made !== 'natural' || away.some((a) => Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) < 2)) continue;
    if (placeBlocking(b, blocked, 'stalagmites', p)) left--;
  }
  b.exit = exit;
  // Bones on free floor reached from the stairs up, found once for them all.
  const reach = b.distances(b.start);
  const taken = new Set([...b.features, ...b.items, ...b.monsters].map((p) => p.y * b.width + p.x));
  const free = b.random.shuffle(
    [...reach.keys()]
      .filter((k) => !taken.has(k))
      .map((k) => ({ x: k % b.width, y: Math.floor(k / b.width) }))
      .filter((p) => (b.ground(p.x, p.y) === 'floor' || b.ground(p.x, p.y) === 'corridor') && away.every((a) => Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) >= 2)),
  );
  for (const p of free.slice(0, between(b.random, TUNING.bonePiles))) b.feature('bone-pile', p.x, p.y, false);
}
