import TUNING from '../../../data/levels/wild-deep.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between, type Ground, type LevelId } from '../level';

/**
 * The Wild Deep, levels 6 to 9: the natural caves the gnomes explored.
 * Irregular caverns joined by winding tunnels, which wander more each level
 * down. An old gnome passage or two reaches in from the stairs up. It is
 * dark, except where crystals glow. Stalagmites and stalactites stand as
 * natural pillars; there are bone piles, the odd underground stream, a bee
 * hive and an ant nest.
 *
 * Variants: river caverns, with a winding river and its fords; a crystal
 * cave, a great geode rich in crystals and gems; a vast open cavern, the nod
 * to Hack's big room; and an island in a lake, with treasure on the island.
 */
export const generator: BiomeGenerator = {
  biome: 'wild-deep',
  variants: ['river caverns', 'crystal cave', 'vast open cavern', 'island in a lake'],
  build(level: LevelId, variant: string, seed: number): LevelBuilder {
    const depth = typeof level === 'number' ? level : 6;
    const levels = biomeFor(depth).levels;
    const width = Math.round(along(TUNING.width, depth, levels));
    const height = Math.round(along(TUNING.height, depth, levels));
    const b = new LevelBuilder(width, height, seed);
    const rough = along(TUNING.roughness, depth, levels);
    const bend = along(TUNING.bend, depth, levels);

    // The variant's own great cave goes in first; ordinary caverns fill the space round it.
    const caverns: Cavern[] = [];
    let special: Cavern | null = null;
    if (variant === 'vast open cavern') special = cavern(b, { x: Math.floor(width / 2), y: Math.floor(height / 2) }, width * TUNING.vastRadiusX, height * TUNING.vastRadiusY, rough * 0.6);
    if (variant === 'crystal cave') special = cavern(b, spotFor(b, width * TUNING.geodeRadiusX, height * TUNING.geodeRadiusY), width * TUNING.geodeRadiusX, height * TUNING.geodeRadiusY, rough * 0.4);
    if (variant === 'island in a lake') special = cavern(b, spotFor(b, width * TUNING.lakeRadiusX, height * TUNING.lakeRadiusY), width * TUNING.lakeRadiusX, height * TUNING.lakeRadiusY, rough * 0.5);
    if (special) caverns.push(special);
    const wanted = variant === 'vast open cavern' ? between(b.random, TUNING.vastSideCaverns) : between(b.random, TUNING.caverns);
    for (let tries = 0; tries < 200 && caverns.length < wanted + (special ? 1 : 0); tries++) {
      const rx = between(b.random, TUNING.cavernRadiusX);
      const ry = between(b.random, TUNING.cavernRadiusY);
      const centre = { x: b.random.int(rx + 2, width - rx - 3), y: b.random.int(ry + 2, height - ry - 3) };
      if (caverns.some((c) => Math.abs(c.centre.x - centre.x) < c.rx + rx + 3 && Math.abs(c.centre.y - centre.y) < c.ry + ry + 2)) continue;
      caverns.push(cavern(b, centre, rx, ry, rough));
    }
    joinCaverns(b, caverns, bend);
    if (variant !== 'river caverns' && variant !== 'island in a lake' && b.random.chance(TUNING.streamChance)) stream(b, bend);
    b.connect({ wander: 0.5, dropBelow: 6, made: 'natural' });
    gnomePassages(b, caverns);

    let island: Set<number> = new Set();
    if (variant === 'river caverns') river(b, bend);
    if (variant === 'island in a lake' && special) island = lake(b, special);
    // Nothing is dropped this time: the stairs up and their passage must stay.
    b.connect({ wander: 0.5, made: 'natural' });
    b.edgeWithWalls('natural');
    stairsDown(b, island);

    if (variant === 'crystal cave' && special) geode(b, special);
    if (variant === 'island in a lake' && island.size > 0) treasure(b, island);
    const ordinary = caverns.filter((c) => c !== special);
    setPieces(b, ordinary);
    scenery(b, variant === 'vast open cavern' && special ? special : null);
    crystals(b, between(b.random, [Math.round(along(TUNING.crystals, depth, levels)), Math.round(along(TUNING.crystals, depth, levels)) + 1]));

    const what: Record<string, string> = {
      'river caverns': 'a winding river cuts the caves in two; wade across at the fords',
      'crystal cave': 'a great geode cave glitters with crystals and gems in the rock',
      'vast open cavern': 'one vast open cavern, studded with stalagmites',
      'island in a lake': 'a dark lake with an island at its heart, and treasure on the island',
    };
    b.notes.push(`The Wild Deep, ${variant}: ${what[variant] ?? variant}. Dark, except where crystals glow. Old gnome passages reach in by the stairs up.`);
    return b;
  },
};

interface Cavern {
  readonly centre: Point;
  readonly rx: number;
  readonly ry: number;
  readonly squares: Point[];
}

const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];
const AROUND: readonly Point[] = [...SIDES, { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 }];

/** A centre for a cave of these radii, anywhere it fits on the level. */
function spotFor(b: LevelBuilder, rx: number, ry: number): Point {
  return { x: b.random.int(Math.ceil(rx) + 2, b.width - Math.ceil(rx) - 3), y: b.random.int(Math.ceil(ry) + 2, b.height - Math.ceil(ry) - 3) };
}

/**
 * A natural cavern: a rough oval whose edge waves in and out, then smoothed
 * the way caves grow, so the edge is ragged but has no loose specks.
 */
function cavern(b: LevelBuilder, centre: Point, rx: number, ry: number, roughness: number): Cavern {
  const waves = [2, 3, 4, 6].map((k) => ({ k, size: b.random.range(-1, 1) * roughness * (2.5 / k), phase: b.random.range(0, Math.PI * 2) }));
  const x0 = Math.max(1, Math.floor(centre.x - rx * 1.5));
  const x1 = Math.min(b.width - 2, Math.ceil(centre.x + rx * 1.5));
  const y0 = Math.max(1, Math.floor(centre.y - ry * 1.5));
  const y1 = Math.min(b.height - 2, Math.ceil(centre.y + ry * 1.5));
  let open = new Set<number>();
  const key = (x: number, y: number): number => y * b.width + x;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x - centre.x) / Math.max(1, rx);
      const dy = (y - centre.y) / Math.max(1, ry);
      const reach = 1 + waves.reduce((sum, w) => sum + w.size * Math.sin(w.k * Math.atan2(dy, dx) + w.phase), 0) + b.random.range(-roughness, roughness);
      if (dx * dx + dy * dy <= reach * reach) open.add(key(x, y));
    }
  }
  for (let step = 0; step < 2; step++) {
    const next = new Set<number>();
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const count = AROUND.filter((n) => open.has(key(x + n.x, y + n.y))).length;
        if (count >= 5 || (count === 4 && open.has(key(x, y)))) next.add(key(x, y));
      }
    }
    open = next;
  }
  // Always keep the middle open, so a small cave cannot vanish altogether.
  open.add(key(centre.x, centre.y));
  const squares: Point[] = [];
  for (const k of open) {
    const p = { x: k % b.width, y: Math.floor(k / b.width) };
    if (!b.interior(p.x, p.y)) continue;
    if (b.ground(p.x, p.y) === 'rock') b.set(p.x, p.y, 'floor', 'natural', false);
    squares.push(p);
  }
  return { centre, rx, ry, squares };
}

/**
 * A winding line from one point to another: it heads for the goal but
 * swings from side to side by `bend`. Calls `carve` on every square it
 * passes, with no diagonal gaps, and returns them in order.
 */
function wind(b: LevelBuilder, from: Point, to: Point, bend: number, carve: (p: Point) => void): Point[] {
  const path: Point[] = [];
  let x = from.x;
  let y = from.y;
  let fx = x;
  let fy = y;
  let heading = Math.atan2(to.y - y, to.x - x);
  const visit = (p: Point): void => {
    path.push(p);
    carve(p);
  };
  visit({ x, y });
  const limit = (Math.abs(to.x - x) + Math.abs(to.y - y)) * 3 + 20;
  for (let step = 0; step < limit && Math.abs(to.x - x) + Math.abs(to.y - y) > 1; step++) {
    const aim = Math.atan2(to.y - fy, to.x - fx);
    let turn = aim - heading;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    heading += turn * 0.3 + b.random.range(-bend, bend);
    fx = Math.min(b.width - 2, Math.max(1, fx + Math.cos(heading)));
    fy = Math.min(b.height - 2, Math.max(1, fy + Math.sin(heading)));
    const nx = Math.round(fx);
    const ny = Math.round(fy);
    if (nx === x && ny === y) continue;
    // Fill the corner of a diagonal step, so the line has no gaps.
    if (nx !== x && ny !== y) visit({ x: nx, y });
    x = nx;
    y = ny;
    visit({ x, y });
  }
  // Finish straight.
  while (x !== to.x || y !== to.y) {
    if (x !== to.x) x += Math.sign(to.x - x);
    else y += Math.sign(to.y - y);
    visit({ x, y });
  }
  return path;
}

/** Open a square to natural cave floor, if it is still rock. */
function open(b: LevelBuilder, p: Point, ground: Ground = 'floor'): void {
  if (b.interior(p.x, p.y) && b.ground(p.x, p.y) === 'rock') b.set(p.x, p.y, ground, 'natural', false);
}

/** Winding tunnels: each cavern to its nearest joined neighbour, then a few extra loops. */
function joinCaverns(b: LevelBuilder, caverns: readonly Cavern[], bend: number): void {
  const distance = (p: Cavern, q: Cavern): number => Math.abs(p.centre.x - q.centre.x) + Math.abs(p.centre.y - q.centre.y);
  const tunnel = (p: Cavern, q: Cavern): void => {
    const wide = b.random.chance(TUNING.wideTunnelChance);
    wind(b, p.centre, q.centre, bend, (s) => {
      open(b, s);
      if (wide) open(b, { x: s.x + 1, y: s.y });
    });
  };
  const joined = caverns.slice(0, 1);
  const waiting = caverns.slice(1);
  while (waiting.length > 0) {
    let best: [Cavern, Cavern, number] | null = null;
    for (const p of joined) for (const q of waiting) if (!best || distance(p, q) < best[2]) best = [p, q, distance(p, q)];
    if (!best) break;
    tunnel(best[0], best[1]);
    joined.push(best[1]);
    waiting.splice(waiting.indexOf(best[1]), 1);
  }
  for (let extra = between(b.random, TUNING.extraTunnels); extra > 0 && caverns.length > 2; extra--) {
    const [p, q] = b.random.shuffle(caverns);
    if (p && q) tunnel(p, q);
  }
}

/** An underground stream: a line of shallow water winding across the level. */
function stream(b: LevelBuilder, bend: number): void {
  const across = b.random.chance(0.6);
  const from = across ? { x: 1, y: b.random.int(3, b.height - 4) } : { x: b.random.int(3, b.width - 4), y: 1 };
  const to = across ? { x: b.width - 2, y: b.random.int(3, b.height - 4) } : { x: b.random.int(3, b.width - 4), y: b.height - 2 };
  wind(b, from, to, bend * 0.6, (p) => {
    const g = b.ground(p.x, p.y);
    if (g === 'rock' || g === 'floor') b.set(p.x, p.y, 'shallowWater', 'natural', false);
  });
  b.notes.push('An underground stream runs through the caves.');
}

/**
 * The old gnome passages: the stairs up stand in a gnome-cut passage in the
 * rock, dug straight on to the nearest caverns, with pit props still in place.
 */
function gnomePassages(b: LevelBuilder, caverns: readonly Cavern[]): void {
  const quiet = (x: number, y: number, r: number): boolean => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (b.ground(x + dx, y + dy) !== 'rock' || !b.interior(x + dx, y + dy)) return false;
    return true;
  };
  let up: Point | null = null;
  for (let tries = 0; tries < 400 && !up; tries++) {
    const x = b.random.int(2, b.width - 3);
    const y = b.random.chance(0.5) ? b.random.int(2, 5) : b.random.int(b.height - 6, b.height - 3);
    if (quiet(x, y, tries < 300 ? 3 : 1)) up = { x, y };
  }
  if (!up) {
    b.placeStairs(false);
    return;
  }
  b.set(up.x, up.y, 'stairsUp', 'dug', false);
  b.start = up;
  const nearest = [...caverns].sort((p, q) => Math.abs(p.centre.x - up.x) + Math.abs(p.centre.y - up.y) - (Math.abs(q.centre.x - up.x) + Math.abs(q.centre.y - up.y)));
  const target = nearest[0];
  if (target) {
    const goal = target.squares.reduce((best, p) => (Math.abs(p.x - up.x) + Math.abs(p.y - up.y) < Math.abs(best.x - up.x) + Math.abs(best.y - up.y) ? p : best), target.centre);
    if (!b.dig(up, goal, { wander: 0.05, made: 'dug', through: ['rock', 'corridor', 'floor', 'shallowWater'] })) b.tunnel(up, goal, 0.1, 'dug');
  }
  // Abandoned workings: short straight spurs off the passage, ending in the rock.
  const passage = b.walkable().filter((p) => b.ground(p.x, p.y) === 'corridor');
  for (let n = between(b.random, TUNING.gnomeSpurs); n > 0 && passage.length > 0; n--) {
    const from = b.random.pick(passage);
    const way = b.random.pick(SIDES);
    const length = b.random.int(4, 8);
    let end: Point | null = null;
    for (let i = 1; i <= length; i++) {
      const x = from.x + way.x * i;
      const y = from.y + way.y * i;
      // Stop short of anything open, so the spur stays a dead end.
      if (!b.interior(x, y) || AROUND.some((a) => b.ground(x + a.x, y + a.y) !== 'rock' && (x + a.x !== from.x + way.x * (i - 1) || y + a.y !== from.y + way.y * (i - 1)))) break;
      b.set(x, y, 'corridor', 'dug', false);
      end = { x, y };
    }
    if (end) b.feature('leaning-tools', end.x, end.y, false);
  }
  let props = 0;
  for (const p of b.walkable()) {
    if (b.ground(p.x, p.y) === 'corridor' && Math.abs(p.x - up.x) + Math.abs(p.y - up.y) > 1 && props++ % 4 === 0) b.feature('pit-props', p.x, p.y, false);
  }
  b.notes.push('Old gnome passages, dug straight, reach in from the stairs up.');
}

/** The river: deep water in the middle, shallows along each side, crossed only at the fords. */
function river(b: LevelBuilder, bend: number): void {
  const from = { x: 1, y: b.random.int(Math.floor(b.height / 3), Math.floor((b.height * 2) / 3)) };
  const to = { x: b.width - 2, y: b.random.int(Math.floor(b.height / 3), Math.floor((b.height * 2) / 3)) };
  const deep = TUNING.riverDeepWidth;
  const path = wind(b, from, to, bend * 0.5, () => {});
  const deepSquares = new Set<number>();
  for (const p of path) {
    for (let dy = -1; dy <= deep; dy++) {
      const y = p.y + dy;
      if (!b.interior(p.x, y) || b.ground(p.x, y) === 'stairsUp') continue;
      if (dy >= 0 && dy < deep) {
        b.set(p.x, y, 'deepWater', 'natural', false);
        deepSquares.add(y * b.width + p.x);
      } else if (!deepSquares.has(y * b.width + p.x)) b.set(p.x, y, 'shallowWater', 'natural', false);
    }
  }
  // Fords: wade-across shallows at a few places along the river, spread out.
  const fords = between(b.random, TUNING.fords);
  for (let i = 0; i < fords; i++) {
    const at = path[Math.floor(((i + 0.5 + b.random.range(-0.25, 0.25)) / fords) * path.length)];
    if (!at) continue;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= deep; dy++) if (b.ground(at.x + dx, at.y + dy) === 'deepWater') b.set(at.x + dx, at.y + dy, 'shallowWater', 'natural', false);
  }
  for (const p of b.walkable()) if (b.ground(p.x, p.y) === 'shallowWater' && b.random.chance(TUNING.reedChance)) b.feature('reeds', p.x, p.y, false);
  b.notes.push(`A river winds right across the caves. Deep water must be swum; ${fords} fords let you wade across.`);
}

/**
 * The lake: deep water filling most of a great cave, an island in the
 * middle, and one way across: a shallow ford or a stone bridge.
 */
function lake(b: LevelBuilder, cave: Cavern): Set<number> {
  const share = TUNING.lakeShare;
  const r = between(b.random, TUNING.islandRadius);
  const island = new Set<number>();
  for (const p of cave.squares) {
    const dx = (p.x - cave.centre.x) / (cave.rx * share);
    const dy = (p.y - cave.centre.y) / (cave.ry * share);
    if (b.ground(p.x, p.y) !== 'floor') continue;
    const fromMiddle = Math.max(Math.abs(p.x - cave.centre.x) / 1.6, Math.abs(p.y - cave.centre.y));
    if (fromMiddle <= r - 0.5) {
      island.add(p.y * b.width + p.x);
      continue;
    }
    if (dx * dx + dy * dy <= 1) b.set(p.x, p.y, 'deepWater', 'natural', false);
  }
  // The crossing runs from the island's edge to the shore.
  const way = b.random.pick(SIDES);
  const bridge = b.random.chance(TUNING.bridgeChance);
  let { x, y } = cave.centre;
  const crossed: Point[] = [];
  for (let guard = 0; guard < 40; guard++) {
    x += way.x;
    y += way.y;
    if (!b.interior(x, y)) break;
    const g = b.ground(x, y);
    if (island.has(y * b.width + x)) continue;
    if (g === 'deepWater') {
      crossed.push({ x, y });
      continue;
    }
    if (g === 'rock' || g === 'wall') b.set(x, y, 'floor', 'natural', false);
    break;
  }
  for (const p of crossed) {
    if (bridge) b.set(p.x, p.y, 'bridge', 'built', false);
    else b.set(p.x, p.y, 'shallowWater', 'natural', false);
  }
  const middle = crossed[Math.floor(crossed.length / 2)];
  if (bridge && middle) b.feature('stone-bridge', middle.x, middle.y, false, way.x !== 0 ? 1 : 0);
  b.notes.push(`An island in a dark lake, reached by ${bridge ? 'an old stone bridge' : 'a shallow ford'}.`);
  return island;
}

/** The stairs down: as far on foot from the stairs up as the caves allow, never on the island. */
function stairsDown(b: LevelBuilder, island: ReadonlySet<number>): void {
  let best: Point | null = null;
  let most = -1;
  for (const [k, steps] of b.distances(b.start)) {
    const p = { x: k % b.width, y: Math.floor(k / b.width) };
    if (b.ground(p.x, p.y) !== 'floor' || island.has(k)) continue;
    if (steps > most) {
      most = steps;
      best = p;
    }
  }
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

/** Floor squares next to a wall: where crystals and seams sit. */
function byWall(b: LevelBuilder, squares: readonly Point[]): Point[] {
  return squares.filter((p) => b.ground(p.x, p.y) === 'floor' && SIDES.some((s) => b.ground(p.x + s.x, p.y + s.y) === 'wall'));
}

/** Glowing crystal clusters against the cave walls, each lighting the squares round it. */
function crystals(b: LevelBuilder, count: number): void {
  const spots = b.random.shuffle(byWall(b, b.walkable()));
  for (const p of spots) {
    if (count <= 0) break;
    if (b.features.some((f) => Math.abs(f.x - p.x) + Math.abs(f.y - p.y) < 2)) continue;
    if (!b.feature('crystal-cluster', p.x, p.y, true)) continue;
    glow(b, p);
    count--;
  }
}

/** The crystal cave: crystals all round its walls, gems in the rock, loose gems on the floor. */
function geode(b: LevelBuilder, cave: Cavern): void {
  const edge = b.random.shuffle(byWall(b, cave.squares));
  let crystalsLeft = between(b.random, TUNING.geodeCrystals);
  for (const p of edge) {
    if (crystalsLeft <= 0) break;
    if (b.features.some((f) => Math.abs(f.x - p.x) <= 1 && Math.abs(f.y - p.y) <= 1)) continue;
    if (b.feature('crystal-cluster', p.x, p.y, true)) {
      glow(b, p);
      crystalsLeft--;
    }
  }
  // Gem seams in the walls themselves.
  const walls: Point[] = [];
  for (const p of cave.squares) for (const s of SIDES) if (b.ground(p.x + s.x, p.y + s.y) === 'wall') walls.push({ x: p.x + s.x, y: p.y + s.y });
  for (const w of b.random.shuffle(walls).slice(0, between(b.random, TUNING.geodeGemSeams))) b.feature('gem-in-rock', w.x, w.y, false);
  placeGems(b, cave.squares, between(b.random, TUNING.geodeGems));
  // So many crystals light the whole cave, walls and all.
  for (const p of cave.squares) for (const a of [{ x: 0, y: 0 }, ...AROUND]) if (b.ground(p.x + a.x, p.y + a.y) !== 'rock') b.light(p.x + a.x, p.y + a.y, true);
  b.notes.push('The crystal cave: crystals light it, and gems glint in its walls. Dig them out.');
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

/** The bee hive and the ant nest, each in a cavern of its own, away from the stairs. */
function setPieces(b: LevelBuilder, caverns: readonly Cavern[]): void {
  const far = caverns.filter((c) => Math.abs(c.centre.x - b.start.x) + Math.abs(c.centre.y - b.start.y) > 12 && b.ground(c.centre.x, c.centre.y) === 'floor');
  const [hive, nest] = b.random.shuffle(far);
  if (hive && b.feature('cave-beehive', hive.centre.x, hive.centre.y, true)) {
    b.notes.push('A bee hive hangs in one cavern. Mind the killer bees.');
    for (const p of b.random.shuffle(hive.squares).slice(0, 2)) if (b.ground(p.x, p.y) === 'floor') b.feature('bone-pile', p.x, p.y, false);
  }
  if (nest && b.feature('ant-mound', nest.centre.x, nest.centre.y, true)) {
    // Short burrows run off from the nest into the rock.
    for (let n = between(b.random, TUNING.antBurrows); n > 0; n--) {
      const way = b.random.pick(AROUND);
      const length = b.random.int(3, 6);
      let p = nest.centre;
      for (let i = 0; i < length; i++) {
        p = { x: p.x + way.x + b.random.int(-1, 1) * (way.x === 0 ? 1 : 0), y: p.y + way.y + b.random.int(-1, 1) * (way.y === 0 ? 1 : 0) };
        if (!b.interior(p.x, p.y)) break;
        const g = b.ground(p.x, p.y);
        if (g === 'rock' || g === 'wall') b.set(p.x, p.y, 'floor', 'natural', false);
      }
    }
    b.edgeWithWalls('natural');
    b.notes.push('An ant nest heaps up in another cavern, its burrows running off into the rock.');
  }
}

/** Stalagmites, stalactites, natural pillars and bones, through the caves. */
function scenery(b: LevelBuilder, vast: Cavern | null): void {
  const floor = (): Point | null => b.freeSquare([b.start, ...(b.exit ? [b.exit] : [])], 2);
  const count = between(b.random, TUNING.stalagmites);
  for (let i = 0; i < count; i++) {
    const p = floor();
    if (p) b.feature('stalagmites', p.x, p.y, true);
  }
  if (vast) {
    // The big room's stalagmites stand dotted across the open floor.
    const spots = b.random.shuffle(vast.squares.filter((p) => b.ground(p.x, p.y) === 'floor' && (p.x + p.y) % 2 === 0));
    let left = between(b.random, TUNING.vastStalagmites);
    for (const p of spots) {
      if (left <= 0) break;
      if (b.features.some((f) => Math.abs(f.x - p.x) <= 2 && Math.abs(f.y - p.y) <= 2)) continue;
      if (b.feature('stalagmites', p.x, p.y, true)) left--;
    }
  }
  for (let i = between(b.random, TUNING.stalactites); i > 0; i--) {
    const p = floor();
    if (p) b.feature('stalactite', p.x, p.y, false);
  }
  for (let i = between(b.random, TUNING.naturalPillars); i > 0; i--) {
    const p = floor();
    if (p && b.canBlock(p.x, p.y)) b.setIfSafe(p.x, p.y, 'pillar', 'natural');
  }
  for (let i = between(b.random, TUNING.bonePiles); i > 0; i--) {
    const p = floor();
    if (p) b.feature('bone-pile', p.x, p.y, false);
  }
}
