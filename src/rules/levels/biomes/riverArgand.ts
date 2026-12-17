import TUNING from '../../../data/levels/river-argand.json';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, between, type LevelId } from '../level';

/**
 * The River Argand, level 10: the river the gnomes could never bridge. It
 * always runs right down the level through a deep chasm, the water standing
 * high between the chasm's lips, and the dwarves' stone bridge is always the
 * one crossing. The stairs up are on one bank and the stairs down on the
 * other, so the bridge must be crossed. Both banks are natural caves, dark,
 * with mist over the water.
 *
 * Each dive makes it afresh within those rules: the river's line, where the
 * bridge stands, and the caves and passages on the banks all change.
 *
 * Variants: a straight gorge; a winding gorge; split banks, where side
 * chasms break up the caves on the banks.
 *
 * This generator never calls connect() or tunnel(), which would throw extra
 * bridges across the river. It joins each bank up on its own side instead.
 */
export const generator: BiomeGenerator = {
  biome: 'river-argand',
  variants: ['straight gorge', 'winding gorge', 'split banks'],
  build(_level: LevelId, variant: string, seed: number): LevelBuilder {
    const b = new LevelBuilder(TUNING.width, TUNING.height, seed);
    b.caves({ x: 1, y: 1, width: b.width - 2, height: b.height - 2 }, b.random.range(TUNING.openness[0] ?? 0.45, TUNING.openness[1] ?? 0.45), 4, 'natural', false);
    const gorge = carveGorge(b, variant === 'winding gorge');
    const bridge = buildBridge(b, gorge);
    for (const side of ['west', 'east'] as const) {
      bankPassages(b, gorge, side);
      joinBank(b, gorge, side, side === 'west' ? bridge.west : bridge.east);
    }
    placeStairs(b, gorge, bridge);
    if (variant === 'split banks') sideChasms(b, gorge, bridge.row);
    b.edgeWithWalls('natural');
    dress(b, gorge, bridge);

    const what: Record<string, string> = {
      'straight gorge': 'the river runs nearly straight down a sheer gorge',
      'winding gorge': 'the river winds down the level in a bending gorge',
      'split banks': 'side chasms split the caves on both banks',
    };
    b.notes.push(`The River Argand, ${variant}: ${what[variant] ?? variant}. Deep water stands high in a chasm right across the level; the dwarves' stone bridge is the only crossing.`);
    b.notes.push('Mist hangs over the water. The water is clear: gems glint on the riverbed far below, and in the rock at the water\'s edge.');
    b.notes.push('Something lives under the bridge.');
    return b;
  },
};

/** For each row, the gorge's first and last square, and where its deep water lies. */
interface Row {
  readonly left: number;
  readonly right: number;
  readonly centre: number;
}

interface Bridge {
  readonly row: number;
  /** The landing squares at each end. */
  readonly west: Point;
  readonly east: Point;
}

const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/**
 * The gorge: for each row, chasm, then deep water, then chasm. A straight
 * gorge drifts a little; a winding one swings from side to side. It moves
 * at most a square a row, so there is never a gap to slip through.
 */
function carveGorge(b: LevelBuilder, winding: boolean): Row[] {
  const low = Math.round(b.width * (TUNING.riverBand[0] ?? 0.3));
  const high = Math.round(b.width * (TUNING.riverBand[1] ?? 0.7));
  const start = b.random.int(Math.round(b.width * 0.42), Math.round(b.width * 0.58));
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
function buildBridge(b: LevelBuilder, gorge: readonly Row[]): Bridge {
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

/** Floor squares on one bank. */
function bankFloor(b: LevelBuilder, gorge: readonly Row[], side: 'west' | 'east'): Point[] {
  return b.walkable().filter((p) => b.ground(p.x, p.y) === 'floor' && sideOf(gorge, p) === side);
}

/** A few old dug passages on a bank, between caves on the same side. */
function bankPassages(b: LevelBuilder, gorge: readonly Row[], side: 'west' | 'east'): void {
  for (let n = between(b.random, TUNING.bankPassages); n > 0; n--) {
    const floor = bankFloor(b, gorge, side);
    if (floor.length < 2) return;
    const from = b.random.pick(floor);
    const to = b.random.pick(floor);
    b.dig(from, to, { wander: 0.6, made: 'dug', through: ['rock', 'corridor', 'floor'] });
  }
}

/**
 * Join every cave on one bank to the bridge's landing, digging only through
 * rock, so no passage can cross the gorge. Caves too small to bother with,
 * or that cannot be reached, are filled back in.
 */
function joinBank(b: LevelBuilder, gorge: readonly Row[], side: 'west' | 'east', landing: Point): void {
  const key = (p: Point): number => p.y * b.width + p.x;
  for (let guard = 0; guard < 200; guard++) {
    const reached = b.distances(landing);
    const loose = b.regions().find((region) => region.every((p) => sideOf(gorge, p) === side) && !reached.has(key(region[0] ?? landing)));
    if (!loose) return;
    const mainland = [...reached.keys()].map((k) => ({ x: k % b.width, y: Math.floor(k / b.width) })).filter((p) => sideOf(gorge, p) === side && b.ground(p.x, p.y) !== 'bridge');
    const from = b.random.pick(loose);
    let best: Point | null = null;
    let bestDistance = Infinity;
    for (const p of mainland) {
      const d = Math.abs(p.x - from.x) + Math.abs(p.y - from.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = p;
      }
    }
    const joined = loose.length >= TUNING.dropBelow && best !== null && b.dig(from, best, { wander: 0.4, made: 'natural', ground: 'floor', through: ['rock', 'floor'] });
    if (!joined) for (const p of loose) b.set(p.x, p.y, 'rock', 'natural', false);
  }
}

/** The stairs: up on one bank, down on the other, each as far from the bridge as its bank allows. */
function placeStairs(b: LevelBuilder, gorge: readonly Row[], bridge: Bridge): void {
  const farthest = (landing: Point, side: 'west' | 'east'): Point => {
    let best = landing;
    let most = -1;
    for (const [k, steps] of b.distances(landing)) {
      const p = { x: k % b.width, y: Math.floor(k / b.width) };
      if (sideOf(gorge, p) !== side || b.ground(p.x, p.y) !== 'floor') continue;
      if (steps > most) {
        most = steps;
        best = p;
      }
    }
    return best;
  };
  const westStairs = farthest(bridge.west, 'west');
  const eastStairs = farthest(bridge.east, 'east');
  const [up, down] = b.random.chance(0.5) ? [westStairs, eastStairs] : [eastStairs, westStairs];
  b.set(up.x, up.y, 'stairsUp');
  b.set(down.x, down.y, 'stairsDown');
  b.start = up;
  b.exit = down;
}

/**
 * Split banks: side chasms run off the gorge into the caves, breaking them
 * up. A chasm only crosses floor where the stairs stay joined, so the way
 * round is always left open.
 */
function sideChasms(b: LevelBuilder, gorge: readonly Row[], bridgeRow: number): void {
  for (let n = between(b.random, TUNING.sideChasms); n > 0; n--) {
    let y = b.random.int(2, b.height - 3);
    if (Math.abs(y - bridgeRow) < 3) continue;
    const row = gorge[y];
    if (!row) continue;
    const way = b.random.chance(0.5) ? -1 : 1;
    let x = way < 0 ? row.left - 1 : row.right + 1;
    const width = between(b.random, TUNING.sideChasmWidth);
    for (let i = between(b.random, TUNING.sideChasmLength); i > 0; i--) {
      for (let dy = 0; dy < width; dy++) crack(b, x, y + dy, bridgeRow);
      x += way;
      if (b.random.chance(0.35)) {
        const ny = y + (b.random.chance(0.5) ? 1 : -1);
        if (ny >= 2 && ny < b.height - 3 && Math.abs(ny - bridgeRow) >= 2) {
          crack(b, x, ny, bridgeRow);
          y = ny;
        }
      }
    }
  }
  b.notes.push('Side chasms split the banks. Find the way round them.');
}

function crack(b: LevelBuilder, x: number, y: number, bridgeRow: number): void {
  if (!b.interior(x, y) || Math.abs(y - bridgeRow) < 2) return;
  const g = b.ground(x, y);
  if (g === 'rock' || g === 'wall') b.set(x, y, 'chasm', 'natural', false);
  else if (g === 'floor' || g === 'corridor') b.setIfSafe(x, y, 'chasm', 'natural');
}

/**
 * Scenery: carved pillars by the bridge's landings, gems in the rock at the
 * water's edge, stalagmites and bones on the banks.
 */
function dress(b: LevelBuilder, gorge: readonly Row[], bridge: Bridge): void {
  for (const landing of [bridge.west, bridge.east]) {
    for (const dy of [-1, 1]) {
      const p = { x: landing.x, y: landing.y + dy };
      if (b.ground(p.x, p.y) === 'floor') b.feature('carved-pillar', p.x, p.y, true);
    }
  }
  // Gems in the rock where the chasm meets the water.
  const edge: Point[] = [];
  for (let y = 1; y < b.height - 1; y++) {
    const row = gorge[y];
    if (!row || Math.abs(y - bridge.row) < 1) continue;
    for (let x = row.left; x <= row.right; x++) {
      if (b.ground(x, y) === 'chasm' && SIDES.some((s) => b.ground(x + s.x, y + s.y) === 'deepWater')) edge.push({ x, y });
    }
  }
  for (const p of b.random.shuffle(edge).slice(0, between(b.random, TUNING.gemSeams))) b.feature('gem-in-rock', p.x, p.y, false);
  // Bones by the bridge: something under it eats well.
  const near = bankFloorNear(b, bridge.west).concat(bankFloorNear(b, bridge.east));
  for (const p of b.random.shuffle(near).slice(0, 2)) b.feature('bone-pile', p.x, p.y, false);
  const away = [b.start, ...(b.exit ? [b.exit] : []), bridge.west, bridge.east];
  for (let i = between(b.random, TUNING.stalagmites); i > 0; i--) {
    const p = b.freeSquare(away, 2);
    if (p) b.feature('stalagmites', p.x, p.y, true);
  }
  for (let i = between(b.random, TUNING.bonePiles); i > 0; i--) {
    const p = b.freeSquare(away, 2);
    if (p) b.feature('bone-pile', p.x, p.y, false);
  }
}

function bankFloorNear(b: LevelBuilder, at: Point): Point[] {
  const out: Point[] = [];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const x = at.x + dx;
      const y = at.y + dy;
      if ((dx !== 0 || dy !== 0) && b.ground(x, y) === 'floor' && b.at(x, y).made === 'natural') out.push({ x, y });
    }
  }
  return out;
}
