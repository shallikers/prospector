import TUNING from '../../../data/levels/darkness.json';
import { SeededRandom } from '../../../core/random';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, between, type Made, type Rect } from '../level';
import { bore, deadEnd, linkPlan, passageShare, pocket, route, scatter, solid, worm } from './twistingCaves/network';

/**
 * The Darkness, level 16: the spiders' lair. Winding tunnels and small
 * chambers hung with webs, with no light but the lantern and the odd
 * glowing mushroom. Every tunnel has rock on both sides.
 * Webs lie on many squares: they can be walked through, but they are sticky.
 * Cocoons hold what the spiders caught, often loot.
 *
 * Near the middle lies the great spider's lair, the one larger chamber, thick with web,
 * egg sacs, cocoons with gems in them, and bones. The monsters themselves,
 * the great spider among them, are placed by the population step.
 *
 * Variants, all round the lair: web caves, winding natural tunnels and
 * small chambers; tunnel warren, old dug galleries and square-cut chambers;
 * great chasm lair, the lair beside a chasm crossed by narrow bridges of
 * web-covered rock.
 */
export const generator: BiomeGenerator = {
  biome: 'darkness',
  variants: ['web caves', 'tunnel warren', 'great chasm lair'],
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
  const t = TUNING.tunnels;
  const chasm = variant === 'great chasm lair';
  const dug = variant === 'tunnel warren';
  const made: Made = dug ? 'dug' : 'natural';

  // The lair near the middle; beside the chasm, it moves over to leave the chasm room.
  const lw = between(b.random, l.width);
  const lh = between(b.random, l.height);
  const side = b.random.chance(0.5) ? 1 : -1;
  const cx = Math.floor(b.width / 2) + b.random.int(-3, 3) - (chasm ? side * Math.floor(lw / 2 + 3) : 0);
  const cy = Math.floor(b.height / 2) + b.random.int(-2, 2);
  const lairRect = { x: cx - Math.floor(lw / 2), y: cy - Math.floor(lh / 2), width: lw, height: lh };
  const lairSquares = dug ? squareChamber(b, lairRect) : pocket(b, lairRect, 'natural', 0.25);
  const places: Point[][] = [lairSquares];

  let note = '';
  if (chasm) {
    const bridges = chasmBeside(b, lairRect, side);
    places.push(...bridges);
    note = `A chasm runs down the level beside it, crossed by ${bridges.length} narrow bridge${bridges.length === 1 ? '' : 's'} of web-covered rock.`;
  }

  // Small chambers round it.
  const c = TUNING.chambers;
  let chambers = 0;
  const wanted = between(b.random, c.count);
  for (let tries = 0; chambers < wanted && tries < 300; tries++) {
    const p = { x: b.random.int(4, b.width - 5), y: b.random.int(4, b.height - 5) };
    const w = between(b.random, c.width);
    const h = between(b.random, c.height);
    const rect = { x: p.x - Math.floor(w / 2), y: p.y - Math.floor(h / 2), width: w, height: h };
    if (!solid(b, rect, c.gap)) continue;
    places.push(dug ? squareChamber(b, rect) : pocket(b, rect, 'natural'));
    chambers++;
  }

  let loops: number;
  let deadEnds: number;
  if (dug) {
    [loops, deadEnds] = galleries(b, places);
    // Old side drifts wander off the galleries until the warren is full enough.
    const more = bore(b, places, {
      made: () => 'dug',
      spacing: t.spacing,
      turn: t.turn / 2,
      wormLength: t.wormLength,
      joinChance: t.joinChance,
      forkShare: 1,
      worms: t.worms,
      openShare: TUNING.warren.openShare,
    });
    loops += more.loops;
    deadEnds += more.deadEnds;
  } else {
    // The first ways out of the lair, spread round it, then the rest of the tunnels.
    const ways = between(b.random, l.ways);
    const ring = lairSquares.flatMap((p) => [p, ...NEIGHBOURS.map((n) => ({ x: p.x + n.x, y: p.y + n.y }))]);
    for (let n = 0; n < ways; n++) {
      const angle = ((n + b.random.next() * 0.6) / ways) * Math.PI * 2;
      const toward = { x: cx + Math.cos(angle) * lw, y: cy + Math.sin(angle) * lh };
      const edge = lairSquares.filter((p) => SIDES.some((s) => b.ground(p.x + s.x, p.y + s.y) === 'rock'));
      const start = edge.reduce((best, p) => (Math.hypot(p.x - toward.x, p.y - toward.y) < Math.hypot(best.x - toward.x, best.y - toward.y) ? p : best), edge[0] ?? { x: cx, y: cy });
      worm(b, start, angle, ring, { made, spacing: t.spacing, margin: 3, turn: t.turn, length: between(b.random, t.wormLength), joinChance: t.joinChance });
    }
    ({ loops, deadEnds } = bore(b, places, {
      made: () => made,
      spacing: t.spacing,
      turn: t.turn,
      wormLength: t.wormLength,
      joinChance: t.joinChance,
      forkShare: t.forkShare,
      worms: t.worms,
      openShare: t.openShare,
    }));
  }

  b.connect({ wander: 0.3, dropBelow: 6, made });
  // A join across the chasm is a narrow spine of rock hung with web, never a built bridge.
  for (const p of b.walkable()) if (b.ground(p.x, p.y) === 'bridge') b.set(p.x, p.y, 'web', 'natural');
  b.placeStairs();
  const share = passageShare(b);

  const lairSet = new Set(lairSquares.map((p) => p.y * b.width + p.x));
  hangWebs(b, lairSet);
  dressLair(b, lairSquares);
  dressCaves(b, lairSet);
  const glows = mushrooms(b, lairSet);
  const kind = dug ? `A warren of old dug galleries and ${chambers} small square-cut chambers surrounds it.` : `Winding tunnels and ${chambers} small chambers, all hung with web, surround it.`;
  b.notes.push(
    `The Darkness, ${variant}: the great spider's lair, about ${lw} by ${lh} squares, thick with web, egg sacs and cocoons. ${kind} ${note}`.trim(),
    `About ${Math.round(share * 100)}% of the ground is tunnel. ${loops} loop${loops === 1 ? '' : 's'} and ${deadEnds} dead end${deadEnds === 1 ? '' : 's'}. No light but the lantern, and ${glows} glowing mushroom patch${glows === 1 ? '' : 'es'}.`,
  );
  return b;
}

/** A square-cut chamber of dug floor. Returns its squares. */
function squareChamber(b: LevelBuilder, rect: Rect): Point[] {
  const squares: Point[] = [];
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      b.set(x, y, 'floor', 'dug', false);
      squares.push({ x, y });
    }
  }
  return squares;
}

/**
 * The tunnel warren: straight dug galleries with square bends between the
 * chambers and a few bare junctions, a tree with loops, and blind drifts.
 * Returns the loops and dead ends.
 */
function galleries(b: LevelBuilder, places: Point[][]): [number, number] {
  const w = TUNING.warren;
  const t = TUNING.tunnels;
  for (const p of scatter(b, { x: 4, y: 4, width: b.width - 8, height: b.height - 8 }, between(b.random, w.junctions), 6, places.map((q) => q[Math.floor(q.length / 2)] ?? { x: 0, y: 0 }))) {
    if (!solid(b, { x: p.x, y: p.y, width: 1, height: 1 }, t.spacing)) continue;
    b.set(p.x, p.y, 'corridor', 'dug');
    places.push([p]);
  }
  const centres = places.map((q) => ({ x: Math.round(q.reduce((sum, p) => sum + p.x, 0) / q.length), y: Math.round(q.reduce((sum, p) => sum + p.y, 0) / q.length) }));
  const wantedLoops = between(b.random, w.loops);
  const links = linkPlan(b, centres, w.reach, wantedLoops);
  const tree = new Set(links.slice(0, places.length - 1));
  const options = { made: 'dug' as const, turnCost: w.turnCost, jitter: 0.3, spacing: t.spacing, crowdCost: 40, margin: 2 };
  let loops = 0;
  for (const link of links) {
    const from = places[link[0]];
    const to = places[link[1]];
    if (!from || !to) continue;
    const done = route(b, from, to, { ...options, crowdCost: Infinity }) ?? (tree.has(link) ? route(b, from, to, options) : null);
    if (done && !tree.has(link)) loops++;
  }
  let deadEnds = 0;
  for (let n = between(b.random, w.drifts); n > 0; n--) if (deadEnd(b, b.random.pick(places), between(b.random, w.driftLength), options)) deadEnds++;
  return [loops, deadEnds];
}

/**
 * A winding chasm down the level beside the lair, crossed by narrow bridges
 * of web-covered rock. Each bridge runs on as a short tunnel either side, so
 * the tunnels can reach it. Returns each bridge's squares.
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
    for (let bx = left - 4; bx < left + width + 4; bx++) {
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

/** A few glowing mushroom patches, each lighting a little pool round it, never in the lair. */
function mushrooms(b: LevelBuilder, lair: ReadonlySet<number>): number {
  let placed = 0;
  const spots = b.random.shuffle(b.walkable().filter((p) => !lair.has(p.y * b.width + p.x) && b.ground(p.x, p.y) === 'floor'));
  for (let n = between(b.random, TUNING.mushroomGlows); n > 0; n--) {
    const p = spots.find((q) => free(b, q) && b.features.every((f) => f.id !== 'glowing-mushroom-patch' || Math.abs(f.x - q.x) + Math.abs(f.y - q.y) > 12));
    if (!p) break;
    b.feature('glowing-mushroom-patch', p.x, p.y, false);
    const r = TUNING.mushroomLight;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r + r && b.ground(p.x + dx, p.y + dy) !== 'rock') b.light(p.x + dx, p.y + dy, true);
    }
    placed++;
  }
  return placed;
}
