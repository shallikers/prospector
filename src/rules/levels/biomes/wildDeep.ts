import TUNING from '../../../data/levels/wild-deep.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between, type LevelId, type Rect } from '../level';
import {
  AROUND,
  SIDES,
  blob,
  blockedBy,
  farthest,
  joinAll,
  joinChambers,
  layChambers,
  placeBlocking,
  route,
  spur,
  type Chamber,
  type RouteOptions,
} from './wildDeep/caves';

/**
 * The Wild Deep, levels 6 to 9: the natural caves the gnomes explored.
 * Many small round chambers, joined by winding one-wide tunnels with loops,
 * forks and dead ends. The tunnels wind more each level down. By the stairs
 * up, the gnomes' own square-cut chamber and straight dug galleries reach
 * in, so straight meets round. It is dark, except where crystals glow.
 * Stalagmites, stalactites and natural pillars stand in the chambers; there
 * are bone piles, a stream, a bee hive and an ant nest.
 *
 * Variants: river caverns, with a narrow river forded where tunnels cross
 * it; a crystal cave, a geode rich in crystals and gems; a great cavern, the
 * one big cave, studded with stalagmites; and an island in a lake, with
 * treasure on the island.
 */
export const generator: BiomeGenerator = {
  biome: 'wild-deep',
  variants: ['river caverns', 'crystal cave', 'great cavern', 'island in a lake'],
  build(level: LevelId, variant: string, seed: number): LevelBuilder {
    const depth = typeof level === 'number' ? level : 6;
    const levels = biomeFor(depth).levels;
    const width = Math.round(along(TUNING.width, depth, levels));
    const height = Math.round(along(TUNING.height, depth, levels));
    const b = new LevelBuilder(width, height, seed);
    const river = new Set<number>();
    const tunnel: RouteOptions = {
      made: 'natural',
      bend: along(TUNING.bend, depth, levels),
      scale: TUNING.bendScale,
      jitter: TUNING.jitter,
      hug: TUNING.hug,
      rim: TUNING.rim,
      apart: TUNING.apart,
      cross: (x, y) => (river.has(y * width + x) && b.ground(x, y) === 'deepWater' ? 'shallowWater' : null),
      crossCost: TUNING.fordCost,
    };

    // The variant's one big cave goes in first, then the gnomes' chamber, then the small chambers round them.
    const special = setPiece(b, variant);
    const gnome = gnomeRoom(b);
    const chambers = layChambers(b, between(b.random, TUNING.chambers) - (special ? TUNING.setPieceTakes : 0), {
      width: TUNING.chamberWidth,
      height: TUNING.chamberHeight,
      gap: TUNING.chamberGap,
      rough: TUNING.roughness,
    });
    if (variant === 'river caverns') carveRiver(b, river, [...chambers, ...(special ? [special] : [])]);
    const caves = special ? [special, ...chambers] : chambers;
    const network = joinChambers(b, caves, {
      loops: between(b.random, TUNING.loops),
      branches: between(b.random, TUNING.forks),
      spurs: between(b.random, TUNING.deadEnds),
      spurLength: TUNING.deadEndLength,
      stretch: TUNING.stretch,
        detour: TUNING.detour,
        detourOver: TUNING.detourOver,
      tunnel,
    });
    if (gnome) gnomeGalleries(b, gnome, caves);
    else b.placeStairs(false);
    joinAll(b, b.start, tunnel);

    let island = new Set<number>();
    if (variant === 'island in a lake' && special) island = lake(b, special);
    if (variant !== 'river caverns' && b.random.chance(TUNING.streamChance)) stream(b, caves);
    if (variant === 'river caverns') riverNotes(b, river);
    stairsDown(b, island);

    const blocked = blockedBy(b);
    if (variant === 'crystal cave' && special) geode(b, special, blocked);
    if (variant === 'island in a lake' && island.size > 0) treasure(b, island);
    if (variant === 'great cavern' && special) greatCavern(b, special, blocked);
    setPieces(b, chambers, blocked, tunnel);
    deadEndFinds(b, network.deadEnds);
    scenery(b, caves, blocked);
    crystals(b, caves, blocked, between(b.random, [Math.round(along(TUNING.crystals, depth, levels)), Math.round(along(TUNING.crystals, depth, levels)) + 1]));

    const what: Record<string, string> = {
      'river caverns': 'a narrow river winds through the caves; the tunnels wade across it at fords',
      'crystal cave': 'one cave is a geode, glittering with crystals and gems in the rock',
      'great cavern': 'one great cavern, studded with stalagmites, among the small caves',
      'island in a lake': 'one cave holds a dark lake with an island at its heart, and treasure on the island',
    };
    b.notes.push(`The Wild Deep, ${variant}: ${what[variant] ?? variant}.`);
    b.notes.push(`${caves.length} small caves, joined by ${network.tunnels.length} winding tunnels. Some tunnels loop round; ${network.deadEnds.length} end in the rock. Dark, except where crystals glow.`);
    return b;
  },
};

/** The variant's one big cave, somewhere in the middle part of the level. */
function setPiece(b: LevelBuilder, variant: string): Chamber | null {
  const sizes = TUNING.setPiece as Readonly<Record<string, { width: number; height: number }>>;
  const size = sizes[variant];
  if (!size) return null;
  const x = b.random.int(Math.round(b.width * 0.25), Math.round(b.width * 0.75) - size.width);
  const y = b.random.int(Math.max(3, Math.round(b.height / 2 - size.height / 2) - 3), Math.min(b.height - size.height - 3, Math.round(b.height / 2 - size.height / 2) + 3));
  return blob(b, { x, y, width: size.width, height: size.height }, { rough: TUNING.roughness * 0.7, kind: variant });
}

/** The gnomes' square-cut chamber near the east or west end, with the stairs up in it. */
function gnomeRoom(b: LevelBuilder): Chamber | null {
  const west = b.random.chance(0.5);
  for (let tries = 0; tries < 200; tries++) {
    const width = between(b.random, TUNING.gnomeRoom.width);
    const height = between(b.random, TUNING.gnomeRoom.height);
    const spread = tries < 100 ? 6 : b.width / 3;
    const x = west ? b.random.int(2, Math.round(2 + spread)) : b.random.int(Math.round(b.width - width - 2 - spread), b.width - width - 2);
    const y = b.random.int(2, b.height - height - 2);
    const rect: Rect = { x, y, width, height };
    if (!b.isClear(rect, 2)) continue;
    b.fill(rect, 'floor', 'dug');
    const squares: Point[] = [];
    for (let yy = y; yy < y + height; yy++) for (let xx = x; xx < x + width; xx++) squares.push({ x: xx, y: yy });
    const up = { x: x + Math.floor(width / 2), y: y + Math.floor(height / 2) };
    b.set(up.x, up.y, 'stairsUp', 'dug');
    b.start = up;
    return { rect, centre: up, squares, kind: 'gnome' };
  }
  return null;
}

/**
 * The gnomes' galleries: straight dug runs from their chamber to the
 * nearest caves, short straight workings off them that end in the rock,
 * and pit props along them.
 */
function gnomeGalleries(b: LevelBuilder, gnome: Chamber, caves: readonly Chamber[]): void {
  const straight: RouteOptions = { made: 'dug', turn: TUNING.gnomeTurn, jitter: 0.05, hug: 2 };
  const nearest = [...caves].sort((p, q) => dist(p.centre, gnome.centre) - dist(q.centre, gnome.centre));
  const galleries: Point[][] = [];
  let wanted = between(b.random, TUNING.gnomeGalleries);
  for (const cave of nearest) {
    if (wanted <= 0) break;
    const cut = route(b, gnome.squares, cave.squares.filter((p) => b.ground(p.x, p.y) === 'floor'), straight);
    if (cut) {
      galleries.push(cut);
      wanted--;
    }
  }
  for (let n = between(b.random, TUNING.gnomeSpurs); n > 0 && galleries.length > 0; n--) {
    const cut = spur(b, [...gnome.squares, ...galleries.flat()], [4, 7], straight);
    const end = cut?.[cut.length - 1];
    if (cut && end) {
      galleries.push(cut);
      b.feature('leaning-tools', end.x, end.y, false);
    }
  }
  let props = 0;
  for (const p of galleries.flat()) if (b.ground(p.x, p.y) === 'corridor' && props++ % 4 === 2) b.feature('pit-props', p.x, p.y, false);
  b.notes.push('By the stairs up, the gnomes cut a square chamber and straight galleries into the caves.');
}

/**
 * A winding line from one point to another: it heads for the goal but
 * swings from side to side by `bend`, with no diagonal gaps.
 */
function wind(b: LevelBuilder, from: Point, to: Point, bend: number): Point[] {
  const path: Point[] = [];
  let x = from.x;
  let y = from.y;
  let fx = x;
  let fy = y;
  let heading = Math.atan2(to.y - y, to.x - x);
  path.push({ x, y });
  const limit = (Math.abs(to.x - x) + Math.abs(to.y - y)) * 3 + 20;
  for (let step = 0; step < limit && Math.abs(to.x - x) + Math.abs(to.y - y) > 1; step++) {
    const aim = Math.atan2(to.y - fy, to.x - fx);
    let turn = aim - heading;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    heading += turn * 0.3 + b.random.range(-bend, bend);
    fx = Math.min(b.width - 2, Math.max(1, fx + Math.cos(heading)));
    fy = Math.min(b.height - 3, Math.max(2, fy + Math.sin(heading)));
    const nx = Math.round(fx);
    const ny = Math.round(fy);
    if (nx === x && ny === y) continue;
    if (nx !== x && ny !== y) path.push({ x: nx, y });
    x = nx;
    y = ny;
    path.push({ x, y });
  }
  while (x !== to.x || y !== to.y) {
    if (x !== to.x) x += Math.sign(to.x - x);
    else y += Math.sign(to.y - y);
    path.push({ x, y });
  }
  return path;
}

/**
 * The river: a narrow line of deep water winding right across the level,
 * through rock and caves alike. Where it crosses a cave, the shallows at the
 * cave's middle make a ford. Tunnels dug later wade across it.
 */
function carveRiver(b: LevelBuilder, river: Set<number>, caves: readonly Chamber[]): void {
  const third = Math.floor(b.height / 3);
  const path = wind(b, { x: 1, y: b.random.int(third, b.height - third) }, { x: b.width - 2, y: b.random.int(third, b.height - third) }, 0.35);
  const deep = TUNING.riverDeepWidth;
  for (const p of path) {
    for (let dy = 0; dy < deep; dy++) {
      const y = p.y + dy;
      if (!b.interior(p.x, y)) continue;
      const g = b.ground(p.x, y);
      if (g === 'stairsUp' || b.at(p.x, y).made === 'dug') continue;
      b.set(p.x, y, 'deepWater', 'natural', false);
      river.add(y * b.width + p.x);
    }
  }
  // A ford in each cave the river crosses: the river squares nearest its middle turn shallow.
  for (const cave of caves) {
    const wet = cave.squares.filter((p) => river.has(p.y * b.width + p.x));
    if (wet.length === 0) continue;
    const ford = wet.reduce((best, p) => (dist(p, cave.centre) < dist(best, cave.centre) ? p : best));
    for (const p of wet) if (dist(p, ford) <= 1) b.set(p.x, p.y, 'shallowWater', 'natural', false);
  }
}

function riverNotes(b: LevelBuilder, river: ReadonlySet<number>): void {
  let fords = 0;
  for (const k of river) {
    const x = k % b.width;
    const y = Math.floor(k / b.width);
    if (b.ground(x, y) === 'shallowWater') {
      if (b.random.chance(TUNING.reedChance)) b.feature('reeds', x, y, false);
      fords++;
    }
  }
  b.notes.push(`A narrow river winds right across the caves. Deep water must be swum; ${fords} squares of shallows let you wade.`);
}

/** A shallow stream along the way between the two caves farthest apart, through tunnels and caves. */
function stream(b: LevelBuilder, caves: readonly Chamber[]): void {
  let best: [Chamber, Chamber] | null = null;
  let most = -1;
  for (const p of caves) for (const q of caves) if (dist(p.centre, q.centre) > most) [best, most] = [[p, q], dist(p.centre, q.centre)];
  if (!best) return;
  const [p, q] = best;
  const start = p.squares.find((s) => b.ground(s.x, s.y) === 'floor');
  const goal = q.squares.find((s) => b.ground(s.x, s.y) === 'floor');
  if (!start || !goal) return;
  // The shortest way on foot, by the four straight steps, so the water has no diagonal gaps.
  const w = b.width;
  const back = new Map<number, number>([[start.y * w + start.x, -1]]);
  const queue = [start.y * w + start.x];
  for (let i = 0; i < queue.length; i++) {
    const k = queue[i] ?? 0;
    if (k === goal.y * w + goal.x) break;
    for (const s of b.random.shuffle(SIDES)) {
      const x = (k % w) + s.x;
      const y = Math.floor(k / w) + s.y;
      const n = y * w + x;
      const g = b.ground(x, y);
      if (back.has(n) || (g !== 'floor' && g !== 'corridor' && g !== 'shallowWater')) continue;
      back.set(n, k);
      queue.push(n);
    }
  }
  if (!back.has(goal.y * w + goal.x)) return;
  for (let k = goal.y * w + goal.x; k !== -1; k = back.get(k) ?? -1) {
    const x = k % w;
    const y = Math.floor(k / w);
    if (b.ground(x, y) === 'floor' || b.ground(x, y) === 'corridor') b.set(x, y, 'shallowWater', 'natural', false);
  }
  b.notes.push('A shallow stream runs through the tunnels and caves.');
}

/**
 * The lake: deep water filling the big cave but for a rim of shore and an
 * island in the middle, with one way across: a shallow ford or a stone bridge.
 */
function lake(b: LevelBuilder, cave: Chamber): Set<number> {
  const inCave = new Set(cave.squares.map((p) => p.y * b.width + p.x));
  const r = between(b.random, TUNING.islandRadius);
  const island = new Set<number>();
  for (const p of cave.squares) {
    if (b.ground(p.x, p.y) !== 'floor') continue;
    const fromMiddle = Math.max(Math.abs(p.x - cave.centre.x) / 1.6, Math.abs(p.y - cave.centre.y));
    if (fromMiddle <= r - 0.4) {
      island.add(p.y * b.width + p.x);
      continue;
    }
    const shore = AROUND.some((n) => !inCave.has((p.y + n.y) * b.width + p.x + n.x)) || b.ground(p.x, p.y) !== 'floor';
    if (!shore) b.set(p.x, p.y, 'deepWater', 'natural', false);
  }
  const way = b.random.pick(SIDES);
  const bridge = b.random.chance(TUNING.bridgeChance);
  let { x, y } = cave.centre;
  const crossed: Point[] = [];
  for (let guard = 0; guard < 20; guard++) {
    x += way.x;
    y += way.y;
    const g = b.ground(x, y);
    if (island.has(y * b.width + x)) continue;
    if (g !== 'deepWater') break;
    crossed.push({ x, y });
  }
  for (const p of crossed) b.set(p.x, p.y, bridge ? 'bridge' : 'shallowWater', bridge ? 'built' : 'natural', false);
  const middle = crossed[Math.floor(crossed.length / 2)];
  if (bridge && middle) b.feature('stone-bridge', middle.x, middle.y, false, way.x !== 0 ? 1 : 0);
  b.notes.push(`An island in a dark lake, reached by ${bridge ? 'an old stone bridge' : 'a shallow ford'}.`);
  return island;
}

/** The stairs down: in a cave as far on foot from the stairs up as can be, never on the island. */
function stairsDown(b: LevelBuilder, island: ReadonlySet<number>): void {
  const best = farthest(b, b.start, ['floor'], (p) => !island.has(p.y * b.width + p.x)) ?? farthest(b, b.start, ['corridor']);
  if (!best) return;
  b.set(best.x, best.y, 'stairsDown');
  b.exit = best;
}

/** Light the squares round a glowing crystal. */
function glow(b: LevelBuilder, at: Point): void {
  const r = TUNING.crystalLight;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r + 1) continue;
      if (b.ground(at.x + dx, at.y + dy) !== 'rock') b.light(at.x + dx, at.y + dy, true);
    }
  }
}

/** Cave floor squares against the rock: where crystals and seams sit. */
function byRock(b: LevelBuilder, squares: readonly Point[]): Point[] {
  return squares.filter((p) => b.ground(p.x, p.y) === 'floor' && SIDES.some((s) => b.ground(p.x + s.x, p.y + s.y) === 'rock'));
}

/** Glowing crystal clusters against the cave walls, each lighting the squares round it. */
function crystals(b: LevelBuilder, caves: readonly Chamber[], blocked: Set<number>, count: number): void {
  const spots = b.random.shuffle(byRock(b, caves.flatMap((c) => c.squares)));
  for (const p of spots) {
    if (count <= 0) break;
    if (b.features.some((f) => Math.abs(f.x - p.x) + Math.abs(f.y - p.y) < 2)) continue;
    if (!placeBlocking(b, blocked, 'crystal-cluster', p)) continue;
    glow(b, p);
    count--;
  }
}

/** The crystal cave: crystals round its walls, gems in the rock, loose gems on the floor. */
function geode(b: LevelBuilder, cave: Chamber, blocked: Set<number>): void {
  let left = between(b.random, TUNING.geodeCrystals);
  for (const p of b.random.shuffle(byRock(b, cave.squares))) {
    if (left <= 0) break;
    if (b.features.some((f) => Math.abs(f.x - p.x) <= 1 && Math.abs(f.y - p.y) <= 1)) continue;
    if (placeBlocking(b, blocked, 'crystal-cluster', p)) {
      glow(b, p);
      left--;
    }
  }
  const walls: Point[] = [];
  for (const p of cave.squares) for (const s of SIDES) if (b.ground(p.x + s.x, p.y + s.y) === 'rock') walls.push({ x: p.x + s.x, y: p.y + s.y });
  for (const w of b.random.shuffle(walls).slice(0, between(b.random, TUNING.geodeGemSeams))) b.feature('gem-in-rock', w.x, w.y, false);
  placeGems(b, cave.squares, between(b.random, TUNING.geodeGems));
  for (const p of cave.squares) for (const a of [{ x: 0, y: 0 }, ...AROUND]) if (b.ground(p.x + a.x, p.y + a.y) !== 'rock') b.light(p.x + a.x, p.y + a.y, true);
  b.notes.push('The crystal cave: crystals light it, and gems glint in its walls. Dig them out.');
}

/** The great cavern's stalagmites, dotted across its floor. */
function greatCavern(b: LevelBuilder, cave: Chamber, blocked: Set<number>): void {
  let left = between(b.random, TUNING.greatStalagmites);
  for (const p of b.random.shuffle(cave.squares)) {
    if (left <= 0) break;
    if (b.features.some((f) => Math.abs(f.x - p.x) <= 1 && Math.abs(f.y - p.y) <= 1)) continue;
    if (placeBlocking(b, blocked, 'stalagmites', p)) left--;
  }
}

function placeGems(b: LevelBuilder, squares: readonly Point[], count: number): void {
  const reach = b.distances(b.start);
  const taken = new Set([...b.features, ...b.items].map((p) => p.y * b.width + p.x));
  const free = b.random.shuffle(squares.filter((p) => b.ground(p.x, p.y) === 'floor' && reach.has(p.y * b.width + p.x) && !taken.has(p.y * b.width + p.x)));
  for (const p of free.slice(0, count)) b.items.push({ id: b.random.pick(TUNING.gems), x: p.x, y: p.y });
}

/** The island's treasure: a chest and a few gems. */
function treasure(b: LevelBuilder, island: ReadonlySet<number>): void {
  const squares = [...island].map((k) => ({ x: k % b.width, y: Math.floor(k / b.width) })).filter((p) => b.ground(p.x, p.y) === 'floor');
  const chest = squares[Math.floor(squares.length / 2)];
  if (chest) b.feature('treasure-chest', chest.x, chest.y, false);
  placeGems(b, squares.filter((p) => p !== chest), between(b.random, TUNING.islandGems));
  b.notes.push('Treasure waits on the island.');
}

/** A gem lying at the end of some dead ends: worth the walk. */
function deadEndFinds(b: LevelBuilder, ends: readonly Point[]): void {
  const reach = b.distances(b.start);
  for (const p of ends) {
    if (!reach.has(p.y * b.width + p.x) || !b.random.chance(TUNING.deadEndGemChance)) continue;
    if (b.items.some((i) => i.x === p.x && i.y === p.y)) continue;
    b.items.push({ id: b.random.pick(TUNING.gems), x: p.x, y: p.y });
  }
}

/** The bee hive and the ant nest, each in a cave of its own, away from the stairs. */
function setPieces(b: LevelBuilder, chambers: readonly Chamber[], blocked: Set<number>, tunnel: RouteOptions): void {
  const far = chambers.filter((c) => dist(c.centre, b.start) > 12 && c.squares.length >= 9 && b.ground(c.centre.x, c.centre.y) === 'floor');
  const [hive, nest] = b.random.shuffle(far);
  if (hive && placeBlocking(b, blocked, 'cave-beehive', hive.centre)) {
    b.notes.push('A bee hive hangs in one cave. Mind the killer bees.');
    for (const p of b.random.shuffle(hive.squares).slice(0, 2)) if (b.ground(p.x, p.y) === 'floor') b.feature('bone-pile', p.x, p.y, false);
  }
  if (nest && placeBlocking(b, blocked, 'ant-mound', nest.centre)) {
    // Short burrows run off from the nest into the rock and stop.
    let burrows = 0;
    for (let n = between(b.random, TUNING.antBurrows); n > 0; n--) if (spur(b, nest.squares, TUNING.antBurrowLength, { ...tunnel, ground: 'floor' })) burrows++;
    b.notes.push(`An ant nest heaps up in another cave, with ${burrows} burrows running off into the rock.`);
  }
}

/** Stalagmites, stalactites, natural pillars and bones. Anything that blocks stands only in a cave, never in a tunnel. */
function scenery(b: LevelBuilder, caves: readonly Chamber[], blocked: Set<number>): void {
  const away = [b.start, ...(b.exit ? [b.exit] : [])];
  const inCaves = (): Point[] =>
    b.random.shuffle(caves.flatMap((c) => c.squares)).filter((p) => b.ground(p.x, p.y) === 'floor' && away.every((a) => Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) >= 2));
  let left = between(b.random, TUNING.stalagmites);
  for (const p of inCaves()) {
    if (left <= 0) break;
    if (b.features.some((f) => f.x === p.x && f.y === p.y)) continue;
    if (placeBlocking(b, blocked, 'stalagmites', p)) left--;
  }
  left = between(b.random, TUNING.naturalPillars);
  for (const p of inCaves()) {
    if (left <= 0) break;
    if (b.features.some((f) => f.x === p.x && f.y === p.y) || !b.canBlock(p.x, p.y)) continue;
    // A pillar is ground, not a piece, so check it the same way first.
    if (!placeBlockingCheck(b, blocked, p)) continue;
    if (b.setIfSafe(p.x, p.y, 'pillar', 'natural')) left--;
  }
  for (let i = between(b.random, TUNING.stalactites); i > 0; i--) {
    const p = b.freeSquare(away, 2, ['floor', 'corridor']);
    if (p) b.feature('stalactite', p.x, p.y, false);
  }
  for (let i = between(b.random, TUNING.bonePiles); i > 0; i--) {
    const p = b.freeSquare(away, 2, ['floor', 'corridor']);
    if (p) b.feature('bone-pile', p.x, p.y, false);
  }
}

function placeBlockingCheck(b: LevelBuilder, blocked: ReadonlySet<number>, p: Point): boolean {
  const ring = AROUND.filter((n) => b.ground(p.x + n.x, p.y + n.y) === 'floor' && !blocked.has((p.y + n.y) * b.width + p.x + n.x));
  return ring.length >= 7;
}

function dist(p: Point, q: Point): number {
  return Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
}
