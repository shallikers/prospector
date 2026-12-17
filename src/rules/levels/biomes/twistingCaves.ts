import TUNING from '../../../data/levels/twisting-caves.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between, type Made } from '../level';

/**
 * The Twisting Caves, levels 14 and 15: winding natural caves and old
 * tunnels, many alike, the nod to the text adventure's maze of twisty little
 * passages, all alike. Dim, not dark: glowing mushrooms and crystals give
 * pools of light, fewer on level 15 than on 14.
 *
 * Variants: twisty passages, a tangle of one-wide tunnels joining small
 * chambers that all look the same; crystal caves, rounder caverns full of
 * crystal and gems in the rock; the pillar maze, a grid of pillars each with
 * its eight squares open, joined as a maze, with side caves.
 */
export const generator: BiomeGenerator = {
  biome: 'twisting-caves',
  variants: ['twisty passages', 'crystal caves', 'the pillar maze'],
  build(level, variant, seed) {
    const depth = typeof level === 'number' ? level : 14;
    const levels = biomeFor(depth).levels;
    const width = Math.round(along(TUNING.width, depth, levels));
    const height = Math.round(along(TUNING.height, depth, levels));
    const b = new LevelBuilder(width, height, seed);
    const pools = Math.round(along(TUNING.lightPools, depth, levels));

    let note: string;
    let caverns = 0;
    if (variant === 'crystal caves') [note, caverns] = crystalCaves(b, depth, levels);
    else if (variant === 'the pillar maze') note = pillarMaze(b);
    else note = twistyPassages(b);

    b.connect({ wander: 0.4, dropBelow: 4 });
    b.edgeWithWalls();
    b.placeStairs();
    if (variant === 'crystal caves') dressCrystals(b, caverns, depth, levels);
    lightPools(b, pools);
    dress(b);
    b.notes.push(`The Twisting Caves, ${variant}: ${note} ${pools} pools of glowing mushroom light.`);
    return b;
  },
};

const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** Chamber shapes. Every chamber on one level has the same shape, so they look alike. */
const CHAMBERS: readonly (readonly string[])[] = [
  [' ... ', '.....', '.....', '.....', ' ... '],
  [' ... ', '.....', ' ... '],
  ['.. ..', '.....', ' ... '],
  [' . ', '...', '...', ' . '],
];

/** Squares to stay clear of the edge by, so carved shapes never touch it. */
const MARGIN = 2;

function clampInside(b: LevelBuilder, p: Point): Point {
  return { x: Math.min(b.width - 1 - MARGIN, Math.max(MARGIN, p.x)), y: Math.min(b.height - 1 - MARGIN, Math.max(MARGIN, p.y)) };
}

/** A perfect maze over a grid of cells, by a random walk that backs up when stuck: the pairs of cells it joins. */
function gridMaze(b: LevelBuilder, columns: number, rows: number): [number, number][] {
  const joined: [number, number][] = [];
  const seen = new Set<number>([0]);
  const stack = [0];
  while (stack.length > 0) {
    const here = stack[stack.length - 1] ?? 0;
    const cx = here % columns;
    const cy = Math.floor(here / columns);
    const next = b.random
      .shuffle(SIDES)
      .map((s) => ({ x: cx + s.x, y: cy + s.y }))
      .filter((p) => p.x >= 0 && p.y >= 0 && p.x < columns && p.y < rows && !seen.has(p.y * columns + p.x))[0];
    if (!next) {
      stack.pop();
      continue;
    }
    const k = next.y * columns + next.x;
    seen.add(k);
    joined.push([here, k]);
    stack.push(k);
  }
  return joined;
}

/** Extra links between neighbouring cells, so the maze has loops. */
function extraLinks(b: LevelBuilder, columns: number, rows: number, count: number, already: readonly [number, number][]): [number, number][] {
  const have = new Set(already.map(([p, q]) => `${Math.min(p, q)},${Math.max(p, q)}`));
  const links: [number, number][] = [];
  for (let tries = 0; links.length < count && tries < count * 20; tries++) {
    const a = b.random.int(0, columns * rows - 1);
    const s = b.random.pick(SIDES);
    const x = (a % columns) + s.x;
    const y = Math.floor(a / columns) + s.y;
    if (x < 0 || y < 0 || x >= columns || y >= rows) continue;
    const c = y * columns + x;
    const key = `${Math.min(a, c)},${Math.max(a, c)}`;
    if (have.has(key)) continue;
    have.add(key);
    links.push([a, c]);
  }
  return links;
}

/**
 * A one-wide tunnel that winds from one point to another: it heads for a
 * few points thrown off the straight line, so no two tunnels run alike.
 */
function winding(b: LevelBuilder, from: Point, to: Point, wander: number, made: Made, sway: number): void {
  const length = Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
  const bends = Math.max(1, Math.floor(length / 5));
  let here = from;
  for (let i = 1; i <= bends; i++) {
    const share = i / (bends + 1);
    const next = clampInside(b, {
      x: Math.round(from.x + (to.x - from.x) * share) + b.random.int(-sway, sway),
      y: Math.round(from.y + (to.y - from.y) * share) + b.random.int(-sway, sway),
    });
    b.passage(here, next, { wander, made, doors: false });
    here = next;
  }
  b.passage(here, to, { wander, made, doors: false });
}

/** A one-wide winding tunnel that ends in the rock: a dead end. */
function deadEnd(b: LevelBuilder, from: Point, length: readonly number[], wander: number, made: Made): void {
  const reach = between(b.random, length);
  const s = b.random.pick(SIDES);
  const side = b.random.int(-2, 2);
  const to = clampInside(b, { x: from.x + s.x * reach + (s.x === 0 ? side : 0), y: from.y + s.y * reach + (s.y === 0 ? side : 0) });
  winding(b, from, to, wander, made, 2);
}

/** Twisty passages: alike chambers on a rough grid, a maze of winding tunnels between them, dead ends and a few loops. */
function twistyPassages(b: LevelBuilder): string {
  const t = TUNING.twisty;
  const columns = between(b.random, t.columns);
  const rows = between(b.random, t.rows);
  const shape = b.random.pick(CHAMBERS);
  const cellWidth = (b.width - 2) / columns;
  const cellHeight = (b.height - 2) / rows;
  const nodes: Point[] = [];
  let chambers = 0;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const centre = clampInside(b, {
        x: Math.round(1 + cellWidth * (column + 0.5)) + b.random.int(-t.jitter, t.jitter),
        y: Math.round(1 + cellHeight * (row + 0.5)) + b.random.int(-t.jitter, t.jitter),
      });
      nodes.push(centre);
      if (b.random.chance(t.chamberShare)) {
        stamp(b, shape, centre);
        chambers++;
      } else b.set(centre.x, centre.y, 'corridor', 'dug');
    }
  }
  const tree = gridMaze(b, columns, rows);
  const links = [...tree, ...extraLinks(b, columns, rows, between(b.random, t.extraLoops), tree)];
  for (const [p, q] of links) {
    const from = nodes[p];
    const to = nodes[q];
    if (from && to) winding(b, from, to, t.wander, b.random.chance(t.dugShare) ? 'dug' : 'natural', t.sway);
  }
  for (let n = between(b.random, t.deadEnds); n > 0; n--) {
    deadEnd(b, b.random.pick(nodes), t.deadEndLength, t.wander, b.random.chance(t.dugShare) ? 'dug' : 'natural');
  }
  return `${chambers} chambers, all alike, in a maze of twisty little passages.`;
}

/** Carve a chamber shape centred on a point, as natural cave floor. */
function stamp(b: LevelBuilder, shape: readonly string[], centre: Point): void {
  const top = centre.y - Math.floor(shape.length / 2);
  shape.forEach((line, dy) => {
    const left = centre.x - Math.floor(line.length / 2);
    for (let dx = 0; dx < line.length; dx++) {
      if (line[dx] === '.' && b.interior(left + dx, top + dy)) b.set(left + dx, top + dy, 'floor', 'natural', false);
    }
  });
}

/** A rough oval of cave floor. */
function blob(b: LevelBuilder, centre: Point, rx: number, ry: number, roughness: number): void {
  for (let dy = -ry - 1; dy <= ry + 1; dy++) {
    for (let dx = -rx - 1; dx <= rx + 1; dx++) {
      const x = centre.x + dx;
      const y = centre.y + dy;
      if (x < MARGIN || y < MARGIN || x > b.width - 1 - MARGIN || y > b.height - 1 - MARGIN) continue;
      const d = (dx / (rx + 0.5)) ** 2 + (dy / (ry + 0.5)) ** 2;
      if (d <= 1 + (b.random.next() - 0.5) * roughness) b.set(x, y, 'floor', 'natural', false);
    }
  }
}

/** Crystal caves: rounder caverns, joined in a tree by winding tunnels, with a loop or two and dead ends. */
function crystalCaves(b: LevelBuilder, depth: number, levels: readonly [number, number]): [string, number] {
  const t = TUNING.crystal;
  const wanted = between(b.random, t.caverns);
  const caverns: { centre: Point; rx: number; ry: number }[] = [];
  for (let tries = 0; caverns.length < wanted && tries < 400; tries++) {
    const rx = between(b.random, t.radiusX);
    const ry = between(b.random, t.radiusY);
    const centre = { x: b.random.int(rx + 3, b.width - rx - 4), y: b.random.int(ry + 3, b.height - ry - 4) };
    const fits = caverns.every((c) => Math.abs(c.centre.x - centre.x) > c.rx + rx + t.spacing || Math.abs(c.centre.y - centre.y) > c.ry + ry + t.spacing);
    if (fits) caverns.push({ centre, rx, ry });
  }
  for (const c of caverns) blob(b, c.centre, c.rx, c.ry, t.roughness);
  // Join each cavern to the nearest one already joined: a tree, so the way through is a maze.
  const joined = caverns.slice(0, 1);
  const rest = caverns.slice(1);
  const distance = (p: Point, q: Point): number => Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
  while (rest.length > 0) {
    let bestFrom = joined[0];
    let bestIndex = 0;
    let best = Infinity;
    rest.forEach((c, i) => {
      for (const j of joined) {
        const d = distance(c.centre, j.centre);
        if (d < best) {
          best = d;
          bestFrom = j;
          bestIndex = i;
        }
      }
    });
    const [next] = rest.splice(bestIndex, 1);
    if (!next || !bestFrom) break;
    winding(b, bestFrom.centre, next.centre, t.wander, 'natural', t.sway);
    joined.push(next);
  }
  for (let n = between(b.random, t.extraLoops); n > 0 && caverns.length > 2; n--) {
    const a = b.random.pick(caverns);
    const c = b.random.pick(caverns);
    if (a !== c) winding(b, a.centre, c.centre, t.wander, 'natural', t.sway);
  }
  for (let n = between(b.random, t.deadEnds); n > 0 && caverns.length > 0; n--) {
    deadEnd(b, b.random.pick(caverns).centre, t.deadEndLength, t.wander, 'natural');
  }
  const glow = Math.round(along(t.crystalGlow, depth, levels));
  return [`${caverns.length} crystal caverns; the crystals light ${glow} square${glow === 1 ? '' : 's'} round them.`, caverns.length];
}

/** Floor squares with a wall on one side, and the turn that faces away from it. */
function besideWall(b: LevelBuilder): { x: number; y: number; turn: number }[] {
  const spots: { x: number; y: number; turn: number }[] = [];
  const turns = [3, 1, 2, 0];
  for (const p of b.walkable()) {
    if (b.ground(p.x, p.y) !== 'floor') continue;
    const side = SIDES.findIndex((s) => b.ground(p.x + s.x, p.y + s.y) === 'wall');
    if (side >= 0) spots.push({ x: p.x, y: p.y, turn: turns[side] ?? 0 });
  }
  return spots;
}

/** Crystal clusters in every cavern, each a small pool of light, and gems showing in the rock. */
function dressCrystals(b: LevelBuilder, caverns: number, depth: number, levels: readonly [number, number]): void {
  const t = TUNING.crystal;
  const glow = Math.round(along(t.crystalGlow, depth, levels));
  const spots = b.random.shuffle(besideWall(b));
  const away = [b.start, ...(b.exit ? [b.exit] : [])];
  const clear = (p: Point): boolean => away.every((a) => Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) > 1);
  const crystals = Array.from({ length: caverns }, () => between(b.random, t.crystalsPerCavern)).reduce((sum, n) => sum + n, 0);
  let placed = 0;
  for (const spot of spots) {
    if (placed >= crystals) break;
    if (!clear(spot) || b.features.some((f) => Math.abs(f.x - spot.x) < 3 && Math.abs(f.y - spot.y) < 3)) continue;
    if (!b.feature('crystal-cluster', spot.x, spot.y, true, spot.turn)) continue;
    lightRound(b, spot, glow);
    placed++;
  }
  let gems = between(b.random, t.gemsInRock);
  for (const spot of b.random.shuffle(besideWall(b))) {
    if (gems <= 0) break;
    if (b.features.some((f) => f.x === spot.x && f.y === spot.y)) continue;
    b.feature('gem-in-rock', spot.x, spot.y, false, spot.turn);
    gems--;
  }
}

/** The pillar maze: rings of eight open squares round a pillar, four apart, joined as a grid maze, with side caves. */
function pillarMaze(b: LevelBuilder): string {
  const t = TUNING.pillarMaze;
  const pitch = t.pitch;
  const columns = Math.floor((b.width - 2 * MARGIN - 2 * t.sideCaveWidth + 1) / pitch);
  const rows = Math.floor((b.height - 2 * MARGIN + 1) / pitch);
  const mazeWidth = columns * pitch - 1;
  const mazeHeight = rows * pitch - 1;
  const left = Math.floor((b.width - mazeWidth) / 2);
  const top = Math.floor((b.height - mazeHeight) / 2);
  const ring = (cell: number): Point => ({ x: left + (cell % columns) * pitch, y: top + Math.floor(cell / columns) * pitch });
  const pillars: Point[] = [];
  for (let cell = 0; cell < columns * rows; cell++) {
    const corner = ring(cell);
    b.fill({ x: corner.x, y: corner.y, width: 3, height: 3 }, 'floor', 'dug');
    b.set(corner.x + 1, corner.y + 1, 'pillar', 'dug');
    pillars.push({ x: corner.x + 1, y: corner.y + 1 });
  }
  const tree = gridMaze(b, columns, rows);
  const loops = extraLinks(b, columns, rows, Math.round(tree.length * t.loopShare), tree);
  for (const [p, q] of [...tree, ...loops]) {
    const a = pillars[p];
    const c = pillars[q];
    if (!a || !c) continue;
    // The one square between two rings, on the line through their pillars.
    const gap = { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 };
    b.set(gap.x, gap.y, 'floor', 'dug');
  }
  let markers = between(b.random, t.markers);
  for (const p of b.random.shuffle(pillars)) {
    if (markers-- <= 0) break;
    b.feature('pillar-crossroads', p.x, p.y, false);
  }
  // Side caves either side of the maze, and a few ways out of the maze into them.
  const sides = [
    { x: MARGIN, width: left - MARGIN - 1, door: left - 1, out: -1 },
    { x: left + mazeWidth + 1, width: b.width - MARGIN - (left + mazeWidth + 1), door: left + mazeWidth, out: 1 },
  ];
  for (const side of sides) {
    if (side.width < 4) continue;
    b.caves({ x: side.x, y: MARGIN, width: side.width, height: b.height - 2 * MARGIN }, t.sideCaveOpenness, 4, 'natural');
    for (let n = between(b.random, t.exitsEachSide); n > 0; n--) {
      const row = top + 1 + b.random.int(0, rows - 1) * pitch;
      b.passage({ x: side.door, y: row }, { x: side.door + side.out * Math.max(2, Math.floor(side.width / 2)), y: row + b.random.int(-3, 3) }, { wander: 0.3, made: 'natural', doors: false });
    }
  }
  return `A pillar crossroads maze of ${columns} by ${rows} pillars, each with its eight squares open, with side caves.`;
}

/** Light every open square and wall within a radius of a point. */
function lightRound(b: LevelBuilder, centre: Point, radius: number): void {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius + radius) continue;
      if (b.ground(centre.x + dx, centre.y + dy) !== 'rock') b.light(centre.x + dx, centre.y + dy, true);
    }
  }
}

/** Patches of glowing mushroom or glowcap rocks, each lighting a pool round it. The rest stays dim. */
function lightPools(b: LevelBuilder, count: number): void {
  const away = [b.start, ...(b.exit ? [b.exit] : [])];
  for (let n = 0; n < count; n++) {
    const spot = b.freeSquare(away, 2);
    if (!spot) return;
    if (b.features.some((f) => f.id !== 'gem-in-rock' && Math.abs(f.x - spot.x) < 5 && Math.abs(f.y - spot.y) < 5)) continue;
    const rock = b.random.chance(0.35);
    if (!b.feature(rock ? 'glowcap-rock' : 'glowing-mushroom-patch', spot.x, spot.y, rock)) b.feature('glowing-mushroom-patch', spot.x, spot.y, false);
    lightRound(b, spot, between(b.random, TUNING.lightRadius));
  }
}

/** Rough cave scenery: stalagmites that block, stalactites overhead, and the odd pile of bones. */
function dress(b: LevelBuilder): void {
  const away = [b.start, ...(b.exit ? [b.exit] : [])];
  for (let n = between(b.random, TUNING.stalagmites); n > 0; n--) {
    const spot = b.freeSquare(away, 2);
    if (spot) b.feature('stalagmites', spot.x, spot.y, true);
    const above = b.freeSquare(away, 2, ['floor', 'corridor']);
    if (above) b.feature('stalactite', above.x, above.y, false);
  }
  if (b.random.chance(TUNING.boneChance)) {
    const spot = b.freeSquare(away, 4, ['corridor', 'floor']);
    if (spot) b.feature('bone-pile', spot.x, spot.y, false);
  }
}
