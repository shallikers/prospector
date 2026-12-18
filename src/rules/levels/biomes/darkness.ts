import TUNING from '../../../data/levels/darkness.json';
import { SeededRandom } from '../../../core/random';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, between, type Rect } from '../level';
import { blob } from './twistingCaves/caves';
import { twistyMaze, type MazeTuning } from './twistingCaves/maze';
import { passageShare } from './twistingCaves/network';

/**
 * The Darkness, level 16: the spiders' lair. Built as the Twisting Caves
 * are: a maze of narrow twisty tunnels, one square wide, wiggling all over
 * a square map, with rock between any two. But here there is no light at
 * all: not a lit square, not a glowing patch. Only the lantern shows the
 * way.
 *
 * Webs lie on many squares: they can be walked through, but they are
 * sticky. Cocoons hold what the spiders caught, often loot. Near the middle
 * lies the great spider's lair, the one bigger cave, thick with web, egg
 * sacs, cocoons with gems in them, and bones. The monsters themselves, the
 * great spider among them, are placed by the population step.
 *
 * Variants, all round the lair: web maze, narrow tunnels in thick rock;
 * tunnel warren, tunnels that turn and branch more, with more loops;
 * great chasm lair, the lair beside a chasm crossed by narrow bridges of
 * web-covered rock.
 */
export const generator: BiomeGenerator = {
  biome: 'darkness',
  variants: ['web maze', 'tunnel warren', 'great chasm lair'],
  build(_level, variant, seed) {
    return buildLevel(variant, seed);
  },
};

const NEIGHBOURS: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
  { x: 1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: -1, y: -1 },
];
const SIDES = NEIGHBOURS.slice(0, 4);

function buildLevel(variant: string, seed: number): LevelBuilder {
  // The size comes from its own stream, so it does not shift the rest of the level.
  const sizer = new SeededRandom(seed ^ 0x5bd1e995);
  const b = new LevelBuilder(between(sizer, TUNING.width), between(sizer, TUNING.height), seed);
  const l = TUNING.lair;
  const chasm = variant === 'great chasm lair';
  const warren = variant === 'tunnel warren';

  // The lair near the middle; beside the chasm, it moves over to leave the chasm room.
  const lw = between(b.random, l.width);
  const lh = between(b.random, l.height);
  const side = b.random.chance(0.5) ? 1 : -1;
  const cx = Math.floor(b.width / 2) + b.random.int(-4, 4) - (chasm ? side * Math.floor(lw / 2 + 4) : 0);
  const cy = Math.floor(b.height / 2) + b.random.int(-2, 2);
  const lairRect = { x: cx - Math.floor(lw / 2), y: cy - Math.floor(lh / 2), width: lw, height: lh };
  const lairSquares = blob(b, lairRect, 'natural');
  const places = [{ squares: lairSquares, exits: between(b.random, l.ways) }];

  let note = '';
  if (chasm) {
    const bridges = chasmBeside(b, lairRect, side);
    places.push(...bridges.map((squares) => ({ squares, exits: 2 })));
    note = `A chasm runs down the level beside it, crossed by ${bridges.length} narrow bridge${bridges.length === 1 ? '' : 's'} of web-covered rock.`;
  }

  const tuning: MazeTuning = { ...TUNING.maze, ...(warren ? TUNING.warren : {}) };
  const maze = twistyMaze(b, tuning, 'natural', places);
  b.connect({ wander: 0.3, dropBelow: 6, made: 'natural' });
  // A join across the chasm is a narrow spine of rock hung with web, never a built bridge.
  for (const p of b.walkable()) if (b.ground(p.x, p.y) === 'bridge') b.set(p.x, p.y, 'web', 'natural');
  b.placeStairs();
  const share = passageShare(b);

  const lairSet = new Set(lairSquares.map((p) => p.y * b.width + p.x));
  hangWebs(b, lairSet);
  dressLair(b, lairSquares);
  dressCaves(b, lairSet);
  // Totally dark: no square is lit.
  for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) if (b.at(x, y).lit) b.light(x, y, false);
  const pockets = maze.pockets.length - places.length;
  const kind = warren
    ? 'A warren of tunnels that turn and branch more than elsewhere.'
    : 'Narrow tunnels wiggle through thick rock, all hung with web.';
  b.notes.push(
    `The Darkness, ${variant}: a maze of twisty little passages round the great spider's lair. The lair, about ${lw} by ${lh} squares, lies near the middle, thick with web, egg sacs and cocoons. ${kind} ${note}`.trim(),
    `About ${Math.round(share * 100)}% of the ground is tunnel. ${maze.loops} loops and ${maze.deadEnds} blind ends. ${pockets} small pockets where tunnels meet, with ${maze.pillars.length} stalagmite pillars. Totally dark: no square is lit and nothing glows. Only the lantern shows the way.`,
  );
  return b;
}

/**
 * A winding chasm down the level beside the lair, crossed by narrow bridges
 * of web-covered rock. Each bridge runs on as a short tunnel either side, so
 * the maze can grow from it. Returns each bridge's squares.
 */
function chasmBeside(b: LevelBuilder, lair: Rect, side: number): Point[][] {
  const t = TUNING.chasm;
  const width = between(b.random, t.width);
  const near = side > 0 ? lair.x + lair.width + 4 : lair.x - 4 - width;
  let x = near;
  const rows: number[] = [];
  for (let y = 1; y < b.height - 1; y++) {
    if (b.random.chance(0.35)) x += b.random.int(-1, 1);
    // Never closer to the lair than it started, and never near the edge.
    x = side > 0 ? Math.max(near, Math.min(b.width - 6 - width, x)) : Math.min(near, Math.max(5, x));
    for (let dx = 0; dx < width; dx++) b.set(x + dx, y, 'chasm', 'natural', false);
    rows.push(x);
  }
  const bridges: Point[][] = [];
  const count = between(b.random, t.bridges);
  const span = (b.height - 8) / count;
  for (let i = 0; i < count; i++) {
    const y = Math.round(4 + span * (i + 0.2 + b.random.next() * 0.6));
    const left = rows[y - 1];
    if (left === undefined) continue;
    const squares: Point[] = [];
    for (let bx = left - t.reach; bx < left + width + t.reach; bx++) {
      const g = b.ground(bx, y);
      if (g === 'chasm') b.set(bx, y, 'web', 'natural', false);
      else if (g === 'rock') b.set(bx, y, 'corridor', 'natural', false);
      squares.push({ x: bx, y });
    }
    bridges.push(squares);
  }
  return bridges;
}

/** Webs over many squares: thickest in the lair, then in the chambers and along the tunnels. */
function hangWebs(b: LevelBuilder, lair: ReadonlySet<number>): void {
  for (const p of b.walkable()) {
    const ground = b.ground(p.x, p.y);
    if (ground !== 'floor' && ground !== 'corridor') continue;
    const share = lair.has(p.y * b.width + p.x) ? TUNING.lair.webShare : ground === 'floor' ? TUNING.chamberWebShare : TUNING.webShare;
    if (b.random.chance(share)) b.set(p.x, p.y, 'web');
  }
  for (const p of b.walkable()) {
    if (b.ground(p.x, p.y) === 'web' && b.random.chance(TUNING.webSquareShare)) b.feature('web-square', p.x, p.y, false);
  }
}

/** Whether nothing stands on a square and it is open ground, away from the stairs. */
function free(b: LevelBuilder, p: Point): boolean {
  const ground = b.ground(p.x, p.y);
  if (ground !== 'floor' && ground !== 'web' && ground !== 'corridor') return false;
  const stairs = [b.start, ...(b.exit ? [b.exit] : [])];
  if (stairs.some((s) => Math.max(Math.abs(s.x - p.x), Math.abs(s.y - p.y)) < 2)) return false;
  return ![...b.features, ...b.items, ...b.monsters].some((f) => f.x === p.x && f.y === p.y && f.id !== 'web-square');
}

/** A cocoon, blocking where it can, with what the spiders caught beside it or inside it. */
function cocoon(b: LevelBuilder, p: Point, loot: readonly string[], chance: number): void {
  const blocking = b.feature('cocoon', p.x, p.y, true);
  if (!blocking) b.feature('cocoon', p.x, p.y, false);
  if (!b.random.chance(chance)) return;
  const item = b.random.pick(loot);
  if (!blocking) {
    b.items.push({ id: item, x: p.x, y: p.y });
    return;
  }
  const beside = b.random.shuffle(NEIGHBOURS).map((n) => ({ x: p.x + n.x, y: p.y + n.y })).find((q) => free(b, q));
  if (beside) b.items.push({ id: item, x: beside.x, y: beside.y });
}

/** The great spider's lair: egg sacs, cocoons full of gems, bones, and a gem heap. */
function dressLair(b: LevelBuilder, lair: readonly Point[]): void {
  const l = TUNING.lair;
  const spots = b.random.shuffle(lair);
  const next = (): Point | undefined => {
    while (spots.length > 0) {
      const p = spots.pop();
      if (p && free(b, p)) return p;
    }
    return undefined;
  };
  for (let n = between(b.random, l.eggSacs); n > 0; n--) {
    const p = next();
    if (p && !b.feature('egg-sacs', p.x, p.y, true)) b.feature('egg-sacs', p.x, p.y, false);
  }
  for (let n = between(b.random, l.cocoons); n > 0; n--) {
    const p = next();
    if (p) cocoon(b, p, TUNING.lairLoot, 1);
  }
  for (let n = between(b.random, l.boneHeaps); n > 0; n--) {
    const p = next();
    if (p) b.feature('bone-pile', p.x, p.y, false);
  }
  const heap = next();
  if (heap) b.items.push({ id: 'gem-heap', x: heap.x, y: heap.y });
}

/** Egg sacs and cocoons out in the caves and tunnels, and webs strung across corners. */
function dressCaves(b: LevelBuilder, lair: ReadonlySet<number>): void {
  const outside = b.random.shuffle(b.walkable().filter((p) => !lair.has(p.y * b.width + p.x)));
  const next = (): Point | undefined => {
    while (outside.length > 0) {
      const p = outside.pop();
      if (p && free(b, p)) return p;
    }
    return undefined;
  };
  for (let n = between(b.random, TUNING.eggSacs); n > 0; n--) {
    const p = next();
    if (p && !b.feature('egg-sacs', p.x, p.y, true)) b.feature('egg-sacs', p.x, p.y, false);
  }
  for (let n = between(b.random, TUNING.cocoons); n > 0; n--) {
    const p = next();
    if (p) cocoon(b, p, TUNING.cocoonLoot, TUNING.cocoonLootChance);
  }
  // A corner: rock on two sides that meet, such as north and east.
  const turns: Record<string, number> = { '0,3': 3, '1,3': 2, '0,2': 0, '1,2': 1 };
  let corners = between(b.random, TUNING.webCorners);
  for (const p of b.random.shuffle(b.walkable())) {
    if (corners <= 0) break;
    if (!free(b, p)) continue;
    const walls = SIDES.map((s, i) => (b.ground(p.x + s.x, p.y + s.y) === 'rock' ? i : -1)).filter((i) => i >= 0);
    const across = walls.find((i) => i < 2);
    const upDown = walls.find((i) => i >= 2);
    if (walls.length !== 2 || across === undefined || upDown === undefined) continue;
    b.feature('web-corner', p.x, p.y, false, turns[`${across},${upDown}`] ?? 0);
    corners--;
  }
}
