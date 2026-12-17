import TUNING from '../../../data/levels/darkness.json';
import { SeededRandom } from '../../../core/random';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, between } from '../level';

/**
 * The Darkness, level 16: the spiders' lair. Dark caves and old tunnels hung
 * with webs, with no light but the lantern and the odd glowing mushroom.
 * Webs lie on many squares: they can be walked through, but they are sticky.
 * Cocoons hold what the spiders caught, often loot.
 *
 * At the heart lies the great spider's lair: a large cavern thick with web,
 * egg sacs, cocoons with gems in them, and bones. The monsters themselves,
 * the great spider among them, are placed by the population step.
 *
 * Variants, all round the lair: web caves, natural caverns; tunnel warren,
 * old dug tunnels and small chambers; great chasm lair, the lair beside a
 * chasm crossed by narrow bridges of web-covered rock.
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
const MARGIN = 2;

function buildLevel(variant: string, seed: number): LevelBuilder {
  // The size comes from its own stream, so it does not shift the rest of the level.
  const sizer = new SeededRandom(seed ^ 0x5bd1e995);
  const b = new LevelBuilder(between(sizer, TUNING.width), between(sizer, TUNING.height), seed);
  const l = TUNING.lair;
  const rx = between(b.random, l.radiusX);
  const ry = between(b.random, l.radiusY);
  const chasm = variant === 'great chasm lair';
  // The lair sits at the heart; beside the chasm, it moves over to leave the chasm room.
  const side = b.random.chance(0.5) ? 1 : -1;
  const lair: Point = {
    x: Math.floor(b.width / 2) + b.random.int(-3, 3) - (chasm ? side * Math.floor(rx / 2 + 2) : 0),
    y: Math.floor(b.height / 2) + b.random.int(-2, 2),
  };

  let note: string;
  if (variant === 'tunnel warren') note = warren(b);
  else {
    b.caves({ x: MARGIN, y: MARGIN, width: b.width - 2 * MARGIN, height: b.height - 2 * MARGIN }, chasm ? TUNING.chasm.openness : TUNING.webCaves.openness, 4, 'natural');
    note = chasm ? '' : 'Web-hung natural caverns surround it.';
  }
  // A shell of rock round the lair, so it stands apart, with a few ways in.
  for (let dy = -ry - l.shell; dy <= ry + l.shell; dy++) {
    for (let dx = -rx - l.shell; dx <= rx + l.shell; dx++) {
      if ((dx / (rx + l.shell)) ** 2 + (dy / (ry + l.shell)) ** 2 <= 1) b.set(lair.x + dx, lair.y + dy, 'rock', 'natural', false);
    }
  }
  const lairSquares = blob(b, lair, rx, ry, l.roughness);
  const ways = between(b.random, l.ways);
  for (let n = 0; n < ways; n++) {
    const angle = ((n + b.random.next() * 0.6) / ways) * Math.PI * 2;
    const to = {
      x: Math.max(MARGIN, Math.min(b.width - MARGIN - 1, Math.round(lair.x + Math.cos(angle) * (rx + l.shell + 3)))),
      y: Math.max(MARGIN, Math.min(b.height - MARGIN - 1, Math.round(lair.y + Math.sin(angle) * (ry + l.shell + 3)))),
    };
    b.passage(lair, to, { wander: 0.35, made: 'natural', doors: false });
  }
  if (chasm) note = chasmBeside(b, lair, rx, side);

  b.connect({ wander: 0.3, dropBelow: 6 });
  // A join across the chasm is a narrow spine of rock hung with web, never a built bridge.
  for (const p of b.walkable()) if (b.ground(p.x, p.y) === 'bridge') b.set(p.x, p.y, 'web', 'natural');
  b.edgeWithWalls();
  b.placeStairs();

  const lairSet = new Set(lairSquares.map((p) => p.y * b.width + p.x));
  hangWebs(b, lairSet);
  dressLair(b, lairSquares);
  dressCaves(b, lairSet);
  const glows = mushrooms(b, lairSet);
  b.notes.push(
    `The Darkness, ${variant}: the great spider's lair is at the heart of the level, about ${lairSquares.length} squares thick with web, egg sacs and cocoons. ${note} No light but the lantern, and ${glows} glowing mushroom patch${glows === 1 ? '' : 'es'}.`,
  );
  return b;
}

/** A rough oval of cave floor. Returns the squares it opened. */
function blob(b: LevelBuilder, centre: Point, rx: number, ry: number, roughness: number): Point[] {
  const opened: Point[] = [];
  for (let dy = -ry - 1; dy <= ry + 1; dy++) {
    for (let dx = -rx - 1; dx <= rx + 1; dx++) {
      const x = centre.x + dx;
      const y = centre.y + dy;
      if (x < MARGIN || y < MARGIN || x > b.width - 1 - MARGIN || y > b.height - 1 - MARGIN) continue;
      const d = (dx / (rx + 0.5)) ** 2 + (dy / (ry + 0.5)) ** 2;
      if (d <= 1 + (b.random.next() - 0.5) * roughness) {
        b.set(x, y, 'floor', 'natural', false);
        opened.push({ x, y });
      }
    }
  }
  return opened;
}

/** The tunnel warren: old dug tunnels between scattered points, each joined to its nearest, with small chambers. */
function warren(b: LevelBuilder): string {
  const t = TUNING.warren;
  const points: Point[] = [];
  for (let n = between(b.random, t.points); n > 0; n--) points.push({ x: b.random.int(MARGIN + 1, b.width - MARGIN - 2), y: b.random.int(MARGIN + 1, b.height - MARGIN - 2) });
  let chambers = 0;
  for (const p of points) {
    const near = points
      .filter((q) => q !== p)
      .sort((q, r) => Math.abs(q.x - p.x) + Math.abs(q.y - p.y) - (Math.abs(r.x - p.x) + Math.abs(r.y - p.y)))
      .slice(0, between(b.random, t.links));
    for (const q of near) b.passage(p, q, { wander: t.wander, made: 'dug', doors: false });
    if (b.random.chance(t.chamberShare)) {
      const w = between(b.random, t.chamberWidth);
      const h = between(b.random, t.chamberHeight);
      const x = Math.max(MARGIN, Math.min(b.width - MARGIN - w, p.x - Math.floor(w / 2)));
      const y = Math.max(MARGIN, Math.min(b.height - MARGIN - h, p.y - Math.floor(h / 2)));
      b.fill({ x, y, width: w, height: h }, 'floor', 'dug');
      chambers++;
    }
  }
  return `A warren of old dug tunnels and ${chambers} small chambers surrounds it.`;
}

/** A winding chasm down the level beside the lair, crossed by narrow bridges of web-covered rock. */
function chasmBeside(b: LevelBuilder, lair: Point, rx: number, side: number): string {
  const t = TUNING.chasm;
  let x = lair.x + side * (rx + 3);
  const edges: { left: number; right: number }[] = [];
  for (let y = 1; y < b.height - 1; y++) {
    if (b.random.chance(0.4)) x += b.random.int(-1, 1);
    x = Math.max(MARGIN + 4, Math.min(b.width - MARGIN - 8, x));
    const w = between(b.random, t.width);
    for (let dx = 0; dx < w; dx++) b.set(x + dx, y, 'chasm', 'natural', false);
    edges.push({ left: x, right: x + w - 1 });
  }
  const bridges = between(b.random, t.bridges);
  const rows = b.random.shuffle([...edges.keys()].filter((i) => i >= 2 && i < edges.length - 2)).slice(0, bridges);
  for (const i of rows) {
    const y = i + 1;
    const edge = edges[i];
    if (!edge) continue;
    for (let cx = edge.left; cx <= edge.right; cx++) b.set(cx, y, 'web', 'natural', false);
    // Footing on both sides, so the bridge lands on something.
    for (const end of [edge.left - 1, edge.left - 2, edge.right + 1, edge.right + 2]) if (b.ground(end, y) === 'rock') b.set(end, y, 'floor', 'natural', false);
  }
  return `A chasm runs beside it, crossed by ${rows.length} narrow bridge${rows.length === 1 ? '' : 's'} of web-covered rock.`;
}

/** Webs over many squares, thickest in the lair and in narrow places, where a web has walls to hang from. */
function hangWebs(b: LevelBuilder, lair: ReadonlySet<number>): void {
  for (const p of b.walkable()) {
    const ground = b.ground(p.x, p.y);
    if (ground !== 'floor' && ground !== 'corridor') continue;
    const walls = NEIGHBOURS.filter((n) => b.ground(p.x + n.x, p.y + n.y) === 'wall').length;
    const share = lair.has(p.y * b.width + p.x) ? TUNING.lair.webShare : TUNING.webShare * (0.6 + walls / 5);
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
  // A corner: walls on two sides that meet, such as north and east.
  const turns: Record<string, number> = { '0,3': 3, '1,3': 2, '0,2': 0, '1,2': 1 };
  let corners = between(b.random, TUNING.webCorners);
  for (const p of b.random.shuffle(b.walkable())) {
    if (corners <= 0) break;
    if (!free(b, p)) continue;
    const walls = SIDES.map((s, i) => (b.ground(p.x + s.x, p.y + s.y) === 'wall' ? i : -1)).filter((i) => i >= 0);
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
