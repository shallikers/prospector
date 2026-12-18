import TUNING from '../../../data/levels/wild-deep.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between, type LevelId, type Rect } from '../level';
import {
  AROUND,
  SIDES,
  blob,
  blockSafe,
  blockedBy,
  deadEndCaves,
  farthest,
  joinAll,
  joinChambers,
  layChambers,
  live,
  placeBlocking,
  route,
  smoothField,
  spur,
  type Chamber,
  type Network,
  type RouteOptions,
} from './wildDeep/caves';

/**
 * The Wild Deep, levels 6 to 9: the natural caves the gnomes explored.
 * A big, tall level of round caves of many sizes, joined by winding tunnels
 * one to three squares wide, with loops, forks, dead ends and small dead-end
 * caves. The tunnels wind more each level down. By the stairs up, the
 * gnomes' own square-cut chamber and straight dug galleries reach in, so
 * straight meets round. It is dark, except where crystals glow. Stalagmites,
 * stalactites and natural pillars stand in the caves; there are bone piles,
 * a bee hive and an ant nest.
 *
 * Water always makes sense. On the river caverns variant a stream flows in
 * at one edge of the level and out at the other, deep where it meets the
 * edge. Elsewhere a stream may rise at a spring pool and drain into a
 * sinkhole, or into the lake. Shallow water can be waded; deep water cannot
 * be crossed on foot, except at a ford or a bridge.
 *
 * Variants: river caverns, with the stream; a crystal cave, a geode rich in
 * crystals and gems; a great cavern, the one big cave, studded with
 * stalagmites; and an island in a lake, with treasure on the island.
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
      widen: TUNING.tunnelWidth,
    };

    // The variant's one big cave goes in first, then the gnomes' chamber, then the caves round them.
    const special = setPiece(b, variant);
    const gnome = gnomeRoom(b);
    const wet = variant === 'river caverns' ? carveRiver(b, river, gnome) : { path: [], caves: [] };
    const chambers = layChambers(b, between(b.random, TUNING.chambers) - (special ? TUNING.setPieceTakes : 0), {
      width: TUNING.chamberWidth,
      height: TUNING.chamberHeight,
      gap: TUNING.chamberGap,
      rough: TUNING.roughness,
    });
    chambers.push(...wet.caves);
    const riverPath = wet.path;
    const caves = special ? [special, ...chambers] : [...chambers];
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
    const ends = endCaves(b, network, tunnel);
    chambers.push(...ends.caves);
    caves.push(...ends.caves);
    if (gnome) gnomeGalleries(b, gnome, caves);
    else b.placeStairs(false);
    joinAll(b, b.start, tunnel);

    let island = new Set<number>();
    if (variant === 'island in a lake' && special) island = lake(b, special);
    if (variant === 'river caverns') finishRiver(b, river, riverPath);
    else if (b.random.chance(TUNING.streamChance)) springStream(b, chambers, variant === 'island in a lake' ? special : null);
    stairsDown(b, island);

    // Every blocking piece from here on is placed only where blockSafe keeps the squares round it joined,
    // so it can never cut the stairs apart. The stairs down are recorded again once they are all placed,
    // which spares the builder a walk of the whole level for each piece.
    const exit = b.exit;
    b.exit = null;
    const blocked = blockedBy(b);
    if (variant === 'crystal cave' && special) geode(b, special, blocked);
    if (variant === 'island in a lake' && island.size > 0) treasure(b, island);
    if (variant === 'great cavern' && special) greatCavern(b, special, blocked);
    setPieces(b, chambers, blocked, tunnel);
    deadEndFinds(b, ends.finds);
    scenery(b, caves, blocked, exit);
    crystals(b, caves, blocked, between(b.random, [Math.round(along(TUNING.crystals, depth, levels)), Math.round(along(TUNING.crystals, depth, levels)) + 1]));
    b.exit = exit;

    const what: Record<string, string> = {
      'river caverns': 'a stream flows right across the caves, in at one edge of the level and out at the other',
      'crystal cave': 'one cave is a geode, glittering with crystals and gems in the rock',
      'great cavern': 'one great cavern, studded with stalagmites, among the smaller caves',
      'island in a lake': 'one cave holds a dark lake with an island at its heart, and treasure on the island',
    };
    b.notes.unshift(`The Wild Deep, ${variant}: ${what[variant] ?? variant}.`);
    b.notes.push(
      `${caves.length} caves, joined by ${network.tunnels.length} winding tunnels, one to three squares wide. Some tunnels loop round. ${ends.count} are dead ends, and ${ends.caves.length === 1 ? 'one leads' : `${ends.caves.length} lead`} to a small cave of its own.`,
    );
    b.notes.push('Dark, except where crystals glow.');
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
 * The river caverns' stream: a winding way from the west edge of the level
 * to the east through the rock, kept clear of the gnomes' chamber and the
 * big cave. It is laid as deep water, so the tunnels dug next can ford it;
 * finishRiver then makes most of it shallow. Caves are opened on its banks
 * at a few places along it, so it runs through them. Returns its squares,
 * and the caves.
 */
function carveRiver(b: LevelBuilder, river: Set<number>, gnome: Chamber | null): { path: Point[]; caves: Chamber[] } {
  // It keeps a fifth of the level's height clear above and below, so it can swing over most of the square.
  const margin = Math.floor(b.height / 5);
  const avoid = new Set<number>();
  if (gnome) {
    const r = gnome.rect;
    for (let y = r.y - 3; y < r.y + r.height + 3; y++) for (let x = r.x - 3; x < r.x + r.width + 3; x++) avoid.add(y * b.width + x);
  }
  const free = (x: number, y: number): boolean => !avoid.has(y * b.width + x);
  const rows = (x: number): number[] => Array.from({ length: b.height - margin * 2 }, (_, i) => margin + i).filter((y) => free(x, y));
  const fromY = b.random.pick(rows(1).length > 0 ? rows(1) : [margin]);
  const toY = b.random.pick(rows(b.width - 2).length > 0 ? rows(b.width - 2) : [margin]);
  const from = { x: 1, y: fromY };
  const goal = { x: b.width - 2, y: toY };
  b.set(from.x, from.y, 'deepWater', 'natural', false);
  const how: RouteOptions = {
    made: 'natural',
    ground: 'deepWater',
    bend: TUNING.river.bend,
    scale: TUNING.river.bendScale,
    jitter: 0.5,
    rim: TUNING.rim,
    apart: TUNING.apart,
    avoid,
  };
  // It swings through several points on the way, each a little above or below the last, so it meanders across the level.
  const stops: Point[] = [];
  let lastY = fromY;
  for (let i = 1; i <= TUNING.river.swings; i++) {
    const x = Math.round((b.width * i) / (TUNING.river.swings + 1));
    const reach = TUNING.river.swingReach;
    const ys = rows(x).filter((y) => Math.abs(y - lastY) <= reach && Math.abs(y - lastY) >= Math.floor(reach / 2));
    const all = rows(x);
    const pickFrom = ys.length > 0 ? ys : all;
    if (pickFrom.length === 0) continue;
    lastY = b.random.pick(pickFrom);
    stops.push({ x, y: lastY });
  }
  const path: Point[] = [from];
  for (const stop of [...stops, goal]) {
    const last = path[path.length - 1] ?? from;
    const cut = route(b, [last], [stop], how) ?? (stop === goal ? route(b, [last], [stop], { ...how, loose: true }) : null);
    if (!cut) continue;
    b.set(stop.x, stop.y, 'deepWater', 'natural', false);
    path.push(...cut, stop);
  }
  const wide = smoothField(b, TUNING.river.widthScale);
  const extra: Point[] = [];
  const pour = (p: Point): void => {
    const g = b.ground(p.x, p.y);
    if (g === 'stairsUp' || b.at(p.x, p.y).made === 'dug' || avoid.has(p.y * b.width + p.x)) return;
    b.set(p.x, p.y, 'deepWater', 'natural', false);
    river.add(p.y * b.width + p.x);
  };
  for (const p of path) {
    pour(p);
    // In places the stream runs two squares wide.
    if ((wide[p.y * b.width + p.x] ?? 0) > 1 - TUNING.river.wideShare && b.interior(p.x, p.y + 1) && p.y + 1 < b.height - 2) {
      const q = { x: p.x, y: p.y + 1 };
      if (!river.has(q.y * b.width + q.x)) extra.push(q);
      pour(q);
    }
  }
  // Where it meets the edge of the level it is deep, and flows on off the map.
  const first = path[0];
  const last = path[path.length - 1];
  for (const end of [first, last]) {
    if (!end) continue;
    const x = end.x <= 1 ? 0 : b.width - 1;
    b.set(x, end.y, 'deepWater', 'natural', false);
    river.add(end.y * b.width + x);
  }
  // Caves on the banks: a pair at each of a few places, one each side, with the stream between them.
  const caves: Chamber[] = [];
  const inner = path.filter((p) => p.x > 6 && p.x < b.width - 7);
  const spacing = Math.max(8, Math.floor(inner.length / (TUNING.river.caves + 1)));
  for (let i = spacing; i < inner.length - 4 && caves.length < TUNING.river.caves * 2; i += spacing) {
    const p = inner[i + b.random.int(-2, 2)] ?? inner[i];
    if (!p) continue;
    for (const way of [-1, 1]) {
      const width = between(b.random, TUNING.river.caveWidth);
      const height = between(b.random, TUNING.river.caveHeight);
      const rect = { x: p.x - Math.floor(width / 2), y: way < 0 ? p.y - height : p.y + 1, width, height };
      if (rect.x < 2 || rect.y < 2 || rect.x + width > b.width - 2 || rect.y + height > b.height - 2) continue;
      const cave = blob(b, rect, { rough: TUNING.roughness, kind: 'river' });
      if (cave) caves.push(cave);
    }
  }
  return { path: [...path, ...extra], caves };
}

/**
 * The stream's finish: most of it turns shallow, to be waded, but it stays
 * deep for a few squares where it meets each edge of the level, and in deep
 * pools along the way. Fords cut by the tunnels stay shallow.
 */
function finishRiver(b: LevelBuilder, river: ReadonlySet<number>, path: readonly Point[]): void {
  const pools = smoothField(b, TUNING.river.poolScale);
  const edge = TUNING.river.deepAtEdge;
  let shallow = 0;
  let pooled = 0;
  for (const k of river) {
    const x = k % b.width;
    const y = Math.floor(k / b.width);
    if (b.ground(x, y) !== 'deepWater') continue;
    const nearEdge = x < edge + 1 || x > b.width - edge - 2;
    if (nearEdge || (pools[k] ?? 0) > 1 - TUNING.river.poolShare) {
      pooled++;
      continue;
    }
    b.set(x, y, 'shallowWater', 'natural', false);
    shallow++;
  }
  for (const p of path) if (b.ground(p.x, p.y) === 'shallowWater' && b.random.chance(TUNING.reedChance)) b.feature('reeds', p.x, p.y, false);
  b.notes.push(
    `The stream flows in at the west edge and out at the east, deep where it leaves the map. It is mostly shallow: ${shallow} squares can be waded. ${pooled} squares are deep pools, which cannot be crossed on foot.`,
  );
}

/**
 * A stream that rises at a spring pool in one cave, runs shallow along the
 * floor of the tunnels and caves, and drains into a sinkhole in another
 * cave, or into the lake. The spring and the sinkhole are deep.
 */
function springStream(b: LevelBuilder, caves: readonly Chamber[], lakeCave: Chamber | null): void {
  const w = b.width;
  const none = new Set<number>();
  const spot = (c: Chamber): Point | null =>
    [...live(b, c)].filter((p) => b.ground(p.x, p.y) === 'floor').sort((p, q) => dist(p, c.centre) - dist(q, c.centre)).find((p) => blockSafe(b, p, none)) ?? null;
  const [least, most] = TUNING.streamLength;
  const lakeShore = lakeCave
    ? new Set(lakeCave.squares.filter((p) => b.ground(p.x, p.y) === 'floor' && SIDES.some((s) => b.ground(p.x + s.x, p.y + s.y) === 'deepWater')).map((p) => p.y * w + p.x))
    : null;
  for (const source of b.random.shuffle(caves)) {
    const spring = spot(source);
    if (!spring) continue;
    // The way on foot from the spring, by the four straight steps, so the water has no diagonal gaps.
    const back = new Map<number, number>([[spring.y * w + spring.x, -1]]);
    const steps = new Map<number, number>([[spring.y * w + spring.x, 0]]);
    const queue = [spring.y * w + spring.x];
    for (let i = 0; i < queue.length; i++) {
      const k = queue[i] ?? 0;
      for (const s of SIDES) {
        const x = (k % w) + s.x;
        const y = Math.floor(k / w) + s.y;
        const n = y * w + x;
        const g = b.ground(x, y);
        if (back.has(n) || (g !== 'floor' && g !== 'corridor')) continue;
        back.set(n, k);
        steps.set(n, (steps.get(k) ?? 0) + 1);
        queue.push(n);
      }
    }
    const fits = (k: number): boolean => {
      const d = steps.get(k) ?? -1;
      return d >= (least ?? 15) && d <= (most ?? 40);
    };
    let sink: number | null = null;
    if (lakeShore) {
      sink = [...lakeShore].filter(fits).sort((p, q) => (steps.get(p) ?? 0) - (steps.get(q) ?? 0))[0] ?? null;
    } else {
      for (const other of b.random.shuffle(caves)) {
        if (other === source) continue;
        const hole = spot(other);
        if (hole && fits(hole.y * w + hole.x)) {
          sink = hole.y * w + hole.x;
          break;
        }
      }
    }
    if (sink === null) continue;
    for (let k = back.get(sink) ?? -1; k !== -1 && k !== spring.y * w + spring.x; k = back.get(k) ?? -1) b.set(k % w, Math.floor(k / w), 'shallowWater', 'natural', false);
    const pool = (p: Point, size: number): void => {
      b.set(p.x, p.y, 'deepWater', 'natural', false);
      let left = size - 1;
      // Straight neighbours first, so the pool is one piece.
      for (const s of [...b.random.shuffle(SIDES), ...b.random.shuffle(AROUND.slice(4))]) {
        if (left <= 0) break;
        const q = { x: p.x + s.x, y: p.y + s.y };
        if (b.ground(q.x, q.y) !== 'floor' || !blockSafe(b, q, none)) continue;
        b.set(q.x, q.y, 'deepWater', 'natural', false);
        left--;
      }
    };
    pool(spring, between(b.random, TUNING.springPool));
    if (lakeShore) {
      b.set(sink % w, Math.floor(sink / w), 'shallowWater', 'natural', false);
      b.notes.push('A stream rises at a deep spring pool and runs shallow through the tunnels into the lake. You can wade the stream; the pool and the lake are deep.');
    } else {
      pool({ x: sink % w, y: Math.floor(sink / w) }, between(b.random, TUNING.springPool));
      b.notes.push('A stream rises at a deep spring pool, runs shallow through the tunnels and drains into a sinkhole in another cave. You can wade the stream; the pool and the sinkhole are deep.');
    }
    return;
  }
}

/**
 * Dead-end caves: small caves in pockets of rock between the others, each
 * reached by one tunnel, so each is a dead end. Returns the caves made, where
 * the finds go (the far end of each dead end, or the middle of its cave), and
 * how many dead ends there are.
 */
function endCaves(b: LevelBuilder, network: Network, tunnel: RouteOptions): { caves: Chamber[]; finds: Point[]; count: number } {
  const caves = deadEndCaves(b, network.tunnels.flat(), between(b.random, TUNING.deadEndCaves), { ...TUNING.deadEndCave, rough: TUNING.roughness }, tunnel);
  return { caves, finds: [...network.deadEnds, ...caves.map((c) => c.centre)], count: network.deadEnds.length + caves.length };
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
    b.notes.push(`An ant nest heaps up in another cave${burrows > 0 ? `, with ${burrows === 1 ? 'a burrow' : `${burrows} burrows`} running off into the rock` : ''}.`);
  }
}

/** Stalagmites, stalactites, natural pillars and bones. Anything that blocks stands only in a cave, never in a tunnel. */
function scenery(b: LevelBuilder, caves: readonly Chamber[], blocked: Set<number>, exit: Point | null): void {
  const away = [b.start, ...(exit ? [exit] : [])];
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
  // Stalactites and bones on any free floor reached from the stairs up, found once for both.
  const reach = b.distances(b.start);
  const taken = new Set([...b.features, ...b.items].map((p) => p.y * b.width + p.x));
  const free = b.random.shuffle(
    [...reach.keys()]
      .filter((k) => !taken.has(k))
      .map((k) => ({ x: k % b.width, y: Math.floor(k / b.width) }))
      .filter((p) => (b.ground(p.x, p.y) === 'floor' || b.ground(p.x, p.y) === 'corridor') && away.every((a) => Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) >= 2)),
  );
  const stalactites = between(b.random, TUNING.stalactites);
  const bones = between(b.random, TUNING.bonePiles);
  free.slice(0, stalactites).forEach((p) => b.feature('stalactite', p.x, p.y, false));
  free.slice(stalactites, stalactites + bones).forEach((p) => b.feature('bone-pile', p.x, p.y, false));
}

function placeBlockingCheck(b: LevelBuilder, blocked: ReadonlySet<number>, p: Point): boolean {
  const ring = AROUND.filter((n) => b.ground(p.x + n.x, p.y + n.y) === 'floor' && !blocked.has((p.y + n.y) * b.width + p.x + n.x));
  return ring.length >= 7;
}

function dist(p: Point, q: Point): number {
  return Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
}
