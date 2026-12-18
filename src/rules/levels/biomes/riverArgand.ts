import TUNING from '../../../data/levels/river-argand.json';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, between, type LevelId, type Rect } from '../level';
import { SIDES, blockedBy, farthest, joinAll, joinChambers, layChambers, placeBlocking, route, type Chamber, type RouteOptions } from './wildDeep/caves';

/**
 * The River Argand, level 10: the river the gnomes could never bridge. It
 * is the spine of the level, running right down it in a deep channel with
 * sheer lips. The dwarves' stone bridge crosses it, and a ford or two lets
 * you wade. On each bank a passage runs beside the water, from end to end.
 * Small side caves open off winding tunnels behind the bank passages. The
 * stairs up are on one bank and the stairs down on the other, so the river
 * must be crossed. It is dark, with mist over the water.
 *
 * Variants: a straight gorge; a winding gorge; split banks, where side
 * chasms crack off the gorge into the banks, crossed by narrow bridges.
 *
 * This generator never calls connect() or tunnel(), which would throw extra
 * bridges across the river. Its tunnels cut only through rock.
 */
export const generator: BiomeGenerator = {
  biome: 'river-argand',
  variants: ['straight gorge', 'winding gorge', 'split banks'],
  build(_level: LevelId, variant: string, seed: number): LevelBuilder {
    const b = new LevelBuilder(TUNING.width, TUNING.height, seed);
    const gorge = carveGorge(b, variant === 'winding gorge');
    const bridge = buildBridge(b, gorge);
    const fords = makeFords(b, gorge, bridge.row);
    const cracks = new Set<number>();
    if (variant === 'split banks') sideChasms(b, gorge, [bridge.row, ...fords.map((f) => f.row)], cracks);
    const tunnel: RouteOptions = {
      made: 'natural',
      bend: TUNING.bend,
      scale: TUNING.bendScale,
      jitter: TUNING.jitter,
      hug: TUNING.hug,
      rim: TUNING.rim,
      apart: TUNING.apart,
      cross: (x, y) => (cracks.has(y * b.width + x) && b.ground(x, y) === 'chasm' ? 'bridge' : null),
      crossCost: TUNING.crackCost,
    };
    let caves = 0;
    let tunnels = 0;
    let deadEnds = 0;
    for (const side of ['west', 'east'] as const) {
      const landings = [side === 'west' ? bridge.west : bridge.east, ...fords.map((f) => (side === 'west' ? f.west : f.east))];
      const bank = bankPassage(b, gorge, side, landings, tunnel);
      const chambers = layChambers(b, between(b.random, TUNING.chambers), {
        width: TUNING.chamberWidth,
        height: TUNING.chamberHeight,
        gap: TUNING.chamberGap,
        rough: TUNING.roughness,
        area: bankArea(b, gorge, side),
      });
      const network = joinChambers(b, [bank, ...chambers], {
        loops: between(b.random, TUNING.loops),
        branches: between(b.random, TUNING.forks),
        spurs: between(b.random, TUNING.deadEnds),
        spurLength: TUNING.deadEndLength,
        stretch: TUNING.stretch,
        detour: TUNING.detour,
        detourOver: TUNING.detourOver,
        tunnel,
      });
      caves += chambers.length;
      tunnels += network.tunnels.length;
      deadEnds += network.deadEnds.length;
    }
    joinAll(b, bridge.west, tunnel);
    placeStairs(b, gorge, bridge);
    dress(b, gorge, bridge);

    const what: Record<string, string> = {
      'straight gorge': 'the river runs nearly straight down the level',
      'winding gorge': 'the river winds down the level',
      'split banks': 'side chasms crack off the gorge into both banks, crossed by narrow bridges',
    };
    b.notes.push(`The River Argand, ${variant}: ${what[variant] ?? variant}. Deep water runs right down the level between sheer lips.`);
    b.notes.push(`The dwarves' stone bridge crosses it, and ${fords.length === 1 ? 'one ford lets' : `${fords.length} fords let`} you wade. A passage runs along each bank.`);
    b.notes.push(`${caves} small side caves open off ${tunnels} winding tunnels; ${deadEnds} of them end in the rock.`);
    b.notes.push('Mist hangs over the water. The water is clear: gems glint on the riverbed far below, and in the rock at the water\'s edge.');
    b.notes.push('Something lives under the bridge.');
    return b;
  },
};

/** For each row, the gorge's first and last square, and the middle of its deep water. */
interface Row {
  readonly left: number;
  readonly right: number;
  readonly centre: number;
}

/** A crossing: its row, and the bank square at each end. */
interface Crossing {
  readonly row: number;
  readonly west: Point;
  readonly east: Point;
}

/**
 * The gorge: for each row, a sheer lip, then deep water, then a lip. A
 * straight gorge drifts a little; a winding one swings from side to side.
 * It moves at most a square a row, so there is never a gap to slip through.
 */
function carveGorge(b: LevelBuilder, winding: boolean): Row[] {
  const low = Math.round(b.width * (TUNING.riverBand[0] ?? 0.3));
  const high = Math.round(b.width * (TUNING.riverBand[1] ?? 0.7));
  const start = b.random.int(Math.round(b.width * 0.45), Math.round(b.width * 0.55));
  let x = start;
  let way = b.random.chance(0.5) ? 1 : -1;
  const rows: Row[] = [];
  for (let y = 0; y < b.height; y++) {
    if (y > 1) {
      if (winding) {
        if (b.random.chance(TUNING.windFlip) || x + way < low || x + way > high) way = -way;
        if (b.random.chance(TUNING.windMove)) x += way;
      } else if (b.random.chance(TUNING.straightDrift)) {
        const step = b.random.chance(0.5) ? 1 : -1;
        if (Math.abs(x + step - start) <= TUNING.straightLimit) x += step;
      }
    }
    const deep = between(b.random, TUNING.deepWidth);
    const deepLeft = x - Math.floor(deep / 2);
    const deepRight = deepLeft + deep - 1;
    const left = deepLeft - between(b.random, TUNING.chasmWidth);
    const right = deepRight + between(b.random, TUNING.chasmWidth);
    rows.push({ left, right, centre: x });
    if (y < 1 || y > b.height - 2) continue;
    for (let gx = left; gx <= right; gx++) b.set(gx, y, gx >= deepLeft && gx <= deepRight ? 'deepWater' : 'chasm', 'natural', false);
  }
  return rows;
}

/** Which bank a square is on. */
function sideOf(gorge: readonly Row[], p: Point): 'west' | 'east' {
  const row = gorge[p.y];
  return row && p.x < row.centre ? 'west' : 'east';
}

/** The dwarves' stone bridge: built across the whole gorge on one row, with a landing at each end. */
function buildBridge(b: LevelBuilder, gorge: readonly Row[]): Crossing {
  const row = b.random.int(Math.round(b.height * (TUNING.bridgeBand[0] ?? 0.25)), Math.round(b.height * (TUNING.bridgeBand[1] ?? 0.75)));
  const span = gorge[row] ?? { left: 1, right: 2, centre: 1 };
  for (let x = span.left; x <= span.right; x++) b.set(x, row, 'bridge', 'built', false);
  const west = { x: span.left - 1, y: row };
  const east = { x: span.right + 1, y: row };
  b.set(west.x, west.y, 'floor', 'built', false);
  b.set(east.x, east.y, 'floor', 'built', false);
  b.feature('stone-bridge', Math.floor((span.left + span.right) / 2), row, false, 1);
  return { row, west, east };
}

/** Fords: rows where the river runs shallow from bank to bank, away from the bridge and each other. */
function makeFords(b: LevelBuilder, gorge: readonly Row[], bridgeRow: number): Crossing[] {
  const fords: Crossing[] = [];
  const used = [bridgeRow];
  const wanted = between(b.random, TUNING.fords);
  for (let tries = 0; tries < 60 && fords.length < wanted; tries++) {
    const row = b.random.int(3, b.height - 4);
    if (used.some((r) => Math.abs(r - row) < TUNING.fordGap)) continue;
    const span = gorge[row];
    if (!span) continue;
    for (let x = span.left; x <= span.right; x++) b.set(x, row, 'shallowWater', 'natural', false);
    const west = { x: span.left - 1, y: row };
    const east = { x: span.right + 1, y: row };
    b.set(west.x, west.y, 'corridor', 'natural', false);
    b.set(east.x, east.y, 'corridor', 'natural', false);
    used.push(row);
    fords.push({ row, west, east });
  }
  return fords;
}

/** The rock of one bank, for its side caves, kept back from the gorge. */
function bankArea(b: LevelBuilder, gorge: readonly Row[], side: 'west' | 'east'): Rect {
  const lefts = gorge.map((r) => r.left);
  const rights = gorge.map((r) => r.right);
  if (side === 'west') return { x: 1, y: 1, width: Math.min(...lefts) - 4, height: b.height - 2 };
  const x = Math.max(...rights) + 4;
  return { x, y: 1, width: b.width - 1 - x, height: b.height - 2 };
}

/**
 * The bank passage: a one-wide way running beside the river from one end of
 * the level to the other, through the bridge landing and the ford ends. It
 * keeps close to the water, behind one square of rock, wandering a square
 * or two further back.
 */
function bankPassage(b: LevelBuilder, gorge: readonly Row[], side: 'west' | 'east', landings: readonly Point[], tunnel: RouteOptions): Chamber {
  const back = (y: number, by: number): Point => {
    const row = gorge[y] ?? { left: 2, right: 2, centre: 2 };
    return side === 'west' ? { x: row.left - by, y } : { x: row.right + by, y };
  };
  const top = back(2, b.random.int(2, 3));
  const bottom = back(b.height - 3, b.random.int(2, 3));
  b.set(top.x, top.y, 'corridor', 'natural', false);
  const squares: Point[] = [top];
  const pull = (x: number, y: number): number => {
    const row = gorge[y];
    if (!row) return 0;
    const d = side === 'west' ? row.left - x : x - row.right;
    // One square of rock always stands between the passage and the lip, so the passage has rock on both sides.
    return d <= 1 ? TUNING.bankLipCost : (d - 2) * TUNING.bankPull;
  };
  const stops = [...[...landings].sort((p, q) => p.y - q.y), bottom];
  for (const stop of stops) {
    const cut = route(b, squares, [stop], { ...tunnel, hug: 0, rim: 0, extra: pull });
    if (cut) squares.push(...cut);
    if (b.ground(stop.x, stop.y) === 'rock') b.set(stop.x, stop.y, 'corridor', 'natural', false);
    if (!squares.some((p) => p.x === stop.x && p.y === stop.y)) squares.push(stop);
  }
  const centre = squares[Math.floor(squares.length / 2)] ?? top;
  return { rect: { x: centre.x, y: 1, width: 1, height: b.height - 2 }, centre, squares, kind: 'bank' };
}

/** The stairs: up on one bank, down on the other, each as far from the bridge as its bank allows, in a cave if it can be. */
function placeStairs(b: LevelBuilder, gorge: readonly Row[], bridge: Crossing): void {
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
 * Split banks: side chasms crack off the gorge into the rock of the banks.
 * They are cut before the tunnels, which cross them on narrow bridges.
 */
function sideChasms(b: LevelBuilder, gorge: readonly Row[], crossings: readonly number[], cracks: Set<number>): void {
  for (let n = between(b.random, TUNING.sideChasms); n > 0; n--) {
    let y = b.random.int(3, b.height - 4);
    if (crossings.some((r) => Math.abs(y - r) < 3)) continue;
    const row = gorge[y];
    if (!row) continue;
    const way = b.random.chance(0.5) ? -1 : 1;
    let x = way < 0 ? row.left - 1 : row.right + 1;
    for (let i = between(b.random, TUNING.sideChasmLength); i > 0; i--) {
      if (!b.interior(x, y) || x < 2 || x > b.width - 3 || b.ground(x, y) !== 'rock') break;
      b.set(x, y, 'chasm', 'natural', false);
      cracks.add(y * b.width + x);
      if (b.random.chance(0.35)) {
        const ny = y + (b.random.chance(0.5) ? 1 : -1);
        if (ny >= 3 && ny < b.height - 3 && crossings.every((r) => Math.abs(ny - r) >= 2) && b.ground(x, ny) === 'rock') {
          b.set(x, ny, 'chasm', 'natural', false);
          cracks.add(ny * b.width + x);
          y = ny;
        }
      }
      x += way;
    }
  }
  b.notes.push('Side chasms split the banks. Narrow bridges cross them.');
}

/** Scenery: gems in the rock at the water's edge, bones by the bridge, stalagmites in the caves, bones on the banks. */
function dress(b: LevelBuilder, gorge: readonly Row[], bridge: Crossing): void {
  const edge: Point[] = [];
  for (let y = 1; y < b.height - 1; y++) {
    const row = gorge[y];
    if (!row || y === bridge.row) continue;
    for (let x = row.left; x <= row.right; x++) {
      if (b.ground(x, y) === 'chasm' && SIDES.some((s) => b.ground(x + s.x, y + s.y) === 'deepWater')) edge.push({ x, y });
    }
  }
  for (const p of b.random.shuffle(edge).slice(0, between(b.random, TUNING.gemSeams))) b.feature('gem-in-rock', p.x, p.y, false);
  // Bones by the bridge: something under it eats well.
  const near: Point[] = [];
  for (const landing of [bridge.west, bridge.east]) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const g = b.ground(landing.x + dx, landing.y + dy);
        if ((dx !== 0 || dy !== 0) && (g === 'corridor' || g === 'floor')) near.push({ x: landing.x + dx, y: landing.y + dy });
      }
    }
  }
  for (const p of b.random.shuffle(near).slice(0, 2)) b.feature('bone-pile', p.x, p.y, false);
  const away = [b.start, ...(b.exit ? [b.exit] : []), bridge.west, bridge.east];
  const blocked = blockedBy(b);
  let left = between(b.random, TUNING.stalagmites);
  for (const p of b.random.shuffle(b.walkable())) {
    if (left <= 0) break;
    if (b.ground(p.x, p.y) !== 'floor' || away.some((a) => Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) < 2)) continue;
    if (placeBlocking(b, blocked, 'stalagmites', p)) left--;
  }
  for (let i = between(b.random, TUNING.bonePiles); i > 0; i--) {
    const p = b.freeSquare(away, 2, ['floor', 'corridor']);
    if (p) b.feature('bone-pile', p.x, p.y, false);
  }
}
