import TUNING from '../../../data/levels/mushroom-forest.json';
import { SeededRandom } from '../../../core/random';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, between, type LevelId, type Rect } from '../level';
import { HedgeMaze, type Clearing } from './mushroomForest/hedgeMaze';

/** The giant mushrooms a hedge is grown from. */
const HEDGE_MUSHROOMS = ['giant-mushroom', 'giant-mushroom-tall', 'giant-mushroom-squat'] as const;

/**
 * The Mushroom Forest, level 11: a hedge maze of giant mushrooms inside a
 * band of rock. The rock round the edge is a few squares deep, with small
 * caves and tunnels in it; the stairs are in two of those caves. The middle
 * is a maze like the one on level 19, but its walls are giant mushrooms
 * standing on the forest floor, packed stem to stem. Its passages are one or
 * two squares wide. It is braided, so it loops, but it keeps dead ends, and
 * it opens into a few clearings. A prospector can chop through a mushroom
 * wall, but never has to: there is always a way round.
 *
 * Variants: a dense forest, a tight maze with few clearings; clearings, with
 * more open glades; fairy rings, where clearings are ringed with small
 * mushrooms; and the dwarf camp, a large camp in the forest's one big
 * clearing.
 */

interface VariantTuning {
  readonly wideShare: number;
  readonly braidShare: number;
  readonly loops: readonly number[];
  readonly clearings: readonly number[];
  readonly rings: readonly number[];
  readonly stemShare: number;
  readonly camp: string;
}

interface CampTuning {
  readonly cells: readonly number[];
  readonly barrels: readonly number[];
  readonly crates: readonly number[];
  readonly tables: readonly number[];
  readonly racks: readonly number[];
  readonly barricades: readonly number[];
  readonly overgrowth: number;
  readonly stems: readonly number[];
  readonly items: readonly number[];
}

const VARIANTS = TUNING.variants as Readonly<Record<string, VariantTuning>>;
const CAMPS = TUNING.camps as Readonly<Record<string, CampTuning>>;

const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];
const AROUND: readonly Point[] = [...SIDES, { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 }];

export const generator: BiomeGenerator = {
  biome: 'mushroom-forest',
  variants: ['dense forest', 'clearings', 'fairy rings', 'the dwarf camp'],
  build(_level: LevelId, variant: string, seed: number): LevelBuilder {
    const tuning = VARIANTS[variant] ?? VARIANTS['dense forest'];
    if (!tuning) throw new Error('The Mushroom Forest has no variants');
    const sizer = new SeededRandom(seed ^ 0x5eed);
    const b = new LevelBuilder(between(sizer, TUNING.width), between(sizer, TUNING.height), seed);
    const r = b.random;
    const camp = CAMPS[tuning.camp] ?? CAMPS.small;

    // The maze, inside the rock band.
    const left = between(r, TUNING.band);
    const top = between(r, TUNING.band);
    const right = between(r, TUNING.band);
    const bottom = between(r, TUNING.band);
    const maze = new HedgeMaze(r, { x: left, y: top, width: b.width - left - right, height: b.height - top - bottom }, tuning.wideShare);
    maze.bite(TUNING.biteShare, TUNING.biteRun);
    maze.carve();

    // The camp's clearing first, then the other clearings.
    const campClearing = camp ? maze.clearing(camp.cells[0] ?? 2, camp.cells[1] ?? 2, 'camp', tuning.camp === 'large') : null;
    const glades: Clearing[] = [];
    for (let n = between(r, tuning.clearings); n > 0; n--) {
      const made = maze.clearing(between(r, TUNING.clearingCells.across), between(r, TUNING.clearingCells.down), 'glade', false);
      if (made) glades.push(made);
    }
    let rings = between(r, tuning.rings);
    for (const g of glades) {
      if (rings <= 0) break;
      g.kind = 'ring';
      rings--;
    }
    maze.braid(tuning.braidShare);
    maze.loops(between(r, tuning.loops));
    const deadEnds = maze.deadEnds();

    // Lay the maze down: passages and clearings are forest floor; hedges are floor with a giant mushroom on it.
    const hedge: Point[] = [];
    for (const [k, what] of maze.squares(b.width)) {
      const x = k % b.width;
      const y = Math.floor(k / b.width);
      if (!b.interior(x, y) || what === 'rock') continue;
      b.set(x, y, what === 'passage' ? 'corridor' : 'floor', 'natural', false);
      if (what === 'hedge') hedge.push({ x, y });
    }
    // Every hedge square blocks. There are no stairs yet, so nothing needs checking.
    // A mix of kinds and sizes, so the hedge reads as a living thing.
    for (const p of hedge) b.feature(r.pick(HEDGE_MUSHROOMS), p.x, p.y, true, r.int(0, 3));

    // The rock band: small caves, each joined to the maze by a tunnel, and a few tunnels between them.
    const caves = bandCaves(b, maze.area);
    const tunnels = joinCaves(b, caves, maze);

    placeStairs(b, caves, maze);
    const taken = new Set<number>([b.start, ...(b.exit ? [b.exit] : [])].map((p) => p.y * b.width + p.x));
    for (const p of hedge) taken.add(p.y * b.width + p.x);

    if (campClearing && camp) dwarfCamp(b, campClearing, camp, taken);
    let stems = 0;
    for (const g of glades) {
      if (g.kind === 'ring') fairyRing(b, g, taken);
      stems += scatterStems(b, g, tuning.stemShare, taken);
    }
    undergrowth(b, hedge);
    const lit = dress(b, maze, deadEnds, caves, taken);

    const route = b.distances(b.start).get((b.exit?.y ?? 0) * b.width + (b.exit?.x ?? 0)) ?? 0;
    const ringCount = glades.filter((g) => g.kind === 'ring').length;
    const glade = (n: number): string => `${n} ${n === 1 ? 'clearing' : 'clearings'}`;
    b.notes.push(
      `The Mushroom Forest, ${variant}: a hedge maze of ${hedge.length} giant mushrooms inside a band of rock. The ways through the maze are one or two squares wide.`,
      `The maze loops, but ${deadEnds.length} ways end in the mushrooms. It opens into ${glade(glades.length)}${ringCount > 0 ? (glades.length === 1 ? ', ringed with small mushrooms' : `, ${ringCount} of them ringed with small mushrooms`) : ''}${stems > 0 ? `, with ${stems} lone giant ${stems === 1 ? 'mushroom' : 'mushrooms'} in ${glades.length === 1 ? 'it' : 'them'}` : ''}.`,
      `${campClearing ? `A ${tuning.camp === 'large' ? 'large' : 'small'} dwarf camp stands half overgrown in its own clearing. ` : ''}The rock round the edge holds ${caves.length} small caves and ${tunnels} tunnels. The stairs are in two of the caves.`,
      `You can chop through the mushroom walls, but you never have to: the way between the stairs takes ${route} steps without cutting any.`,
      `Glowing caps light about ${Math.round(lit * 100)}% of the open ground.`,
    );
    return b;
  },
};

interface Cave {
  readonly squares: Point[];
  readonly centre: Point;
  /** Which side of the level it is on: 0 west, 1 east, 2 north, 3 south. */
  readonly side: number;
}

/** Small caves in the rock band, spread round the four sides. */
function bandCaves(b: LevelBuilder, area: Rect): Cave[] {
  const r = b.random;
  const caves: Cave[] = [];
  const want = between(r, TUNING.caves.count);
  // West and east first, so the stairs can be at the two ends; then north and south.
  const order = [0, 1, ...r.shuffle([0, 1, 2, 3, 2, 3, 2, 3, 0, 1])];
  for (const side of order) {
    if (caves.length >= want) break;
    for (let tries = 0; tries < 60; tries++) {
      const w = between(r, TUNING.caves.width);
      const h = between(r, TUNING.caves.height);
      const x = side === 0 ? r.int(1, Math.max(1, area.x + 4 - w)) : side === 1 ? r.int(Math.min(b.width - 1 - w, area.x + area.width - 5), b.width - 1 - w) : r.int(2, b.width - 2 - w);
      const y = side === 2 ? r.int(1, Math.max(1, area.y + 3 - h)) : side === 3 ? r.int(Math.min(b.height - 1 - h, area.y + area.height - 4), b.height - 1 - h) : r.int(2, b.height - 2 - h);
      const rect = { x, y, width: w, height: h };
      if (!b.isClear(rect, 1)) continue;
      if (x < 1 || y < 1 || x + w > b.width - 1 || y + h > b.height - 1) continue;
      if (caves.some((c) => Math.hypot(c.centre.x - (x + w / 2), c.centre.y - (y + h / 2)) < TUNING.caves.apart)) continue;
      const squares = oval(b, rect);
      if (squares.length === 0) continue;
      const centre = squares[Math.floor(squares.length / 2)] ?? squares[0]!;
      caves.push({ squares, centre, side });
      break;
    }
  }
  return caves;
}

/** An oval of natural floor in a rectangle, its edge a little ragged. */
function oval(b: LevelBuilder, rect: Rect): Point[] {
  const squares: Point[] = [];
  const cx = rect.x + (rect.width - 1) / 2;
  const cy = rect.y + (rect.height - 1) / 2;
  const rx = Math.max(0.6, rect.width / 2);
  const ry = Math.max(0.6, rect.height / 2);
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d <= 1 - b.random.next() * TUNING.caves.rough) {
        b.set(x, y, 'floor', 'natural', false);
        squares.push({ x, y });
      }
    }
  }
  return squares;
}

/**
 * Join each cave to the nearest edge of the maze by a winding tunnel through
 * the rock, then join a few neighbouring caves to each other, and dig a few
 * tunnels that end in the rock. Tunnels are widened here and there to two or
 * three squares. Returns how many tunnels there are.
 */
function joinCaves(b: LevelBuilder, caves: readonly Cave[], maze: HedgeMaze): number {
  const r = b.random;
  const edge: Point[] = [];
  for (let j = 0; j < maze.rows; j++) {
    for (let i = 0; i < maze.columns; i++) {
      if (!maze.isInside(i, j)) continue;
      if (SIDES.some((s) => !maze.isInside(i + s.x, j + s.y))) edge.push(maze.centreOf(i, j));
    }
  }
  const dug: Point[][] = [];
  // A cave's floor square against the rock nearest a point: tunnels start there, as dig only cuts through rock.
  const rim = (cave: Cave, toward: Point): Point => {
    const edge = cave.squares.filter((p) => SIDES.some((s) => b.ground(p.x + s.x, p.y + s.y) === 'rock'));
    return [...edge].sort((p, q) => dist(p, toward) - dist(q, toward))[0] ?? cave.centre;
  };
  const dig = (from: Point, to: Point): void => {
    const before = new Set(b.walkable().map((p) => p.y * b.width + p.x));
    if (!b.dig(from, to, { wander: TUNING.tunnelWander, made: 'natural' })) return;
    dug.push(b.walkable().filter((p) => !before.has(p.y * b.width + p.x)));
  };
  for (const cave of caves) {
    const near = [...edge].sort((p, q) => dist(p, cave.centre) - dist(q, cave.centre)).slice(0, 3);
    const target = near.length > 0 ? r.pick(near) : null;
    if (target) dig(rim(cave, target), target);
  }
  // Tunnels from cave to cave along the band, for loops through the rock.
  let links = between(r, TUNING.caves.links);
  const pairs: [Cave, Cave][] = [];
  for (let i = 0; i < caves.length; i++) for (let j = i + 1; j < caves.length; j++) pairs.push([caves[i]!, caves[j]!]);
  for (const [a, c] of r.shuffle(pairs).sort((p, q) => dist(p[0].centre, p[1].centre) - dist(q[0].centre, q[1].centre))) {
    if (links <= 0) break;
    if (dist(a.centre, c.centre) > TUNING.caves.linkReach) continue;
    const from = rim(a, c.centre);
    dig(from, rim(c, from));
    links--;
  }
  // Dead-end tunnels: from a cave into the rock, going nowhere.
  for (let n = between(r, TUNING.caves.deadEnds); n > 0 && caves.length > 0; n--) {
    const cave = r.pick(caves);
    for (let tries = 0; tries < 20; tries++) {
      const length = between(r, TUNING.caves.deadEndLength);
      const s = r.pick(SIDES);
      const to = { x: cave.centre.x + s.x * length + r.int(-2, 2) * Math.abs(s.y), y: cave.centre.y + s.y * length + r.int(-2, 2) * Math.abs(s.x) };
      if (!b.interior(to.x, to.y) || b.ground(to.x, to.y) !== 'rock') continue;
      if (AROUND.some((a) => b.ground(to.x + a.x, to.y + a.y) !== 'rock' && dist(cave.centre, { x: to.x + a.x, y: to.y + a.y }) > length - 1)) continue;
      dig(rim(cave, to), to);
      break;
    }
  }
  // Widen tunnels here and there, so they vary from one to three squares.
  for (const run of dug) {
    for (const p of run) {
      if (!r.chance(TUNING.tunnelWiden)) continue;
      const s = r.pick(SIDES);
      const q = { x: p.x + s.x, y: p.y + s.y };
      if (b.interior(q.x, q.y) && q.x > 1 && q.y > 1 && q.x < b.width - 2 && q.y < b.height - 2 && b.ground(q.x, q.y) === 'rock') b.set(q.x, q.y, 'corridor', 'natural', false);
    }
  }
  return dug.length;
}

function dist(p: Point, q: Point): number {
  return Math.hypot(p.x - q.x, p.y - q.y);
}

/** The stairs in two caves of the band, as far apart on foot as they can be. Without caves, at the two ends of the maze. */
function placeStairs(b: LevelBuilder, caves: readonly Cave[], maze: HedgeMaze): void {
  const r = b.random;
  const floorOf = (c: Cave): Point[] => c.squares.filter((p) => b.ground(p.x, p.y) === 'floor');
  let best: [Point, Point] | null = null;
  let most = -1;
  for (const a of caves) {
    const from = floorOf(a)[0];
    if (!from) continue;
    const steps = b.distances(from);
    for (const c of caves) {
      if (c === a) continue;
      const to = floorOf(c)[0];
      const d = to ? steps.get(to.y * b.width + to.x) : undefined;
      if (to && d !== undefined && d > most) {
        most = d;
        best = [from, to];
      }
    }
  }
  if (!best) {
    const first = maze.centreOf(Math.floor(maze.columns / 2), Math.floor(maze.rows / 2));
    const far = (from: Point): Point => {
      let pick = from;
      let longest = -1;
      for (const [k, d] of b.distances(from)) {
        if (d > longest) {
          longest = d;
          pick = { x: k % b.width, y: Math.floor(k / b.width) };
        }
      }
      return pick;
    };
    const up = far(first);
    best = [up, far(up)];
  }
  // A random floor square in each cave, not just its first.
  const inCave = (p: Point): Point => {
    const cave = caves.find((c) => c.squares.some((q) => q.x === p.x && q.y === p.y));
    const floor = cave ? floorOf(cave) : [];
    return floor.length > 0 ? r.pick(floor) : p;
  };
  const up = inCave(best[0]);
  b.start = up;
  b.set(up.x, up.y, 'stairsUp');
  const down = inCave(best[1]);
  b.exit = down;
  b.set(down.x, down.y, 'stairsDown');
}

/** Whether a square of a clearing is free floor. */
function freeFloor(b: LevelBuilder, p: Point, taken: ReadonlySet<number>): boolean {
  return b.ground(p.x, p.y) === 'floor' && !taken.has(p.y * b.width + p.x);
}

/** Whether a clearing square lies against its hedge or rock. */
function atEdge(c: Clearing, p: Point): boolean {
  return SIDES.some((s) => !c.squares.some((q) => q.x === p.x + s.x && q.y === p.y + s.y));
}

/** Whether every open square round a point stays open, so a blocking piece there shuts nothing in. */
function roomAround(b: LevelBuilder, p: Point, taken: ReadonlySet<number>): boolean {
  for (const a of AROUND) {
    const x = p.x + a.x;
    const y = p.y + a.y;
    if (taken.has(y * b.width + x)) return false;
    if (b.ground(x, y) === 'corridor') return false;
  }
  return true;
}

/** Place a blocking piece if it keeps the stairs joined and leaves room round it. */
function block(b: LevelBuilder, id: string, p: Point, taken: Set<number>, roomy: boolean): boolean {
  if (!freeFloor(b, p, taken) || (roomy && !roomAround(b, p, taken))) return false;
  if (!b.feature(id, p.x, p.y, true, b.random.int(0, 3))) return false;
  taken.add(p.y * b.width + p.x);
  return true;
}

/** Lone giant mushrooms through a clearing, never two side by side. Returns how many. */
function scatterStems(b: LevelBuilder, c: Clearing, share: number, taken: Set<number>): number {
  let left = Math.round(c.squares.length * share);
  let placed = 0;
  for (const p of b.random.shuffle(c.squares)) {
    if (left <= 0) break;
    if (atEdge(c, p)) continue;
    if (!block(b, 'giant-mushroom', p, taken, true)) continue;
    left--;
    placed++;
  }
  return placed;
}

/** The dwarves' old camp, half overgrown: their stores and table, with mushrooms coming up through them. */
function dwarfCamp(b: LevelBuilder, c: Clearing, camp: CampTuning, taken: Set<number>): void {
  const r = b.random;
  const put = (id: string, edge: boolean): void => {
    for (const p of r.shuffle(c.squares)) {
      if (atEdge(c, p) !== edge) continue;
      if (block(b, id, p, taken, !edge)) return;
    }
  };
  for (let n = between(r, camp.barricades); n > 0; n--) put('barricade', true);
  for (let n = between(r, camp.barrels); n > 0; n--) put('barrel', r.chance(0.6));
  for (let n = between(r, camp.crates); n > 0; n--) put('crate', r.chance(0.6));
  for (let n = between(r, camp.racks); n > 0; n--) put('weapon-rack', true);
  for (let n = between(r, camp.tables); n > 0; n--) put('table-and-stools', false);
  for (let n = between(r, camp.stems); n > 0; n--) put('giant-mushroom', false);
  // Overgrowth: mushroom clusters over one half of the camp, the half the forest has taken back.
  const side = r.chance(0.5) ? 1 : -1;
  for (const p of c.squares) {
    if (!freeFloor(b, p, taken)) continue;
    const overgrown = (p.x - c.centre.x) * side >= 0;
    if (r.chance(overgrown ? camp.overgrowth * 2 : camp.overgrowth / 3)) {
      taken.add(p.y * b.width + p.x);
      b.feature(r.chance(0.2) ? 'glowing-mushroom-patch' : 'mushroom-cluster', p.x, p.y, false, r.int(0, 3));
    }
  }
  const left = ['rations', 'pick', 'lantern-oil', 'rope-coil', 'axe', 'helmet'];
  for (let n = between(r, camp.items); n > 0; n--) {
    const spot = r.shuffle(c.squares).find((p) => freeFloor(b, p, taken));
    if (!spot) break;
    taken.add(spot.y * b.width + spot.x);
    b.items.push({ id: r.pick(left), x: spot.x, y: spot.y });
  }
}

/** A fairy ring: small mushrooms all round the clearing's edge, glowing caps among them. */
function fairyRing(b: LevelBuilder, c: Clearing, taken: Set<number>): void {
  for (const p of c.squares) {
    if (!freeFloor(b, p, taken) || !atEdge(c, p)) continue;
    taken.add(p.y * b.width + p.x);
    b.feature((p.x + p.y) % 3 === 0 ? 'glowing-mushroom-patch' : 'mushroom-cluster', p.x, p.y, false, b.random.int(0, 3));
  }
}

/** Small mushrooms at the foot of some hedge stems, and glowing caps among them, so the hedge reads as living growth. */
function undergrowth(b: LevelBuilder, hedge: readonly Point[]): void {
  const r = b.random;
  for (const p of hedge) {
    if (r.chance(TUNING.hedgeGlow)) b.feature('glowing-mushroom-patch', p.x, p.y, false, r.int(0, 3));
    else if (r.chance(TUNING.hedgeClusters)) b.feature('mushroom-cluster', p.x, p.y, false, r.int(0, 3));
  }
}

/** Glowing patches, clusters and spore puffs on the floor, then the light of every glowing cap. Returns the share lit. */
function dress(b: LevelBuilder, maze: HedgeMaze, deadEnds: readonly Point[], caves: readonly Cave[], taken: Set<number>): number {
  const r = b.random;
  const open = b.walkable();
  const free = (p: Point): boolean => !taken.has(p.y * b.width + p.x) && (b.ground(p.x, p.y) === 'floor' || b.ground(p.x, p.y) === 'corridor');
  const put = (id: string, from: readonly Point[], count: number): void => {
    for (const p of r.shuffle(from)) {
      if (count <= 0) return;
      if (!free(p)) continue;
      taken.add(p.y * b.width + p.x);
      b.feature(id, p.x, p.y, false, r.int(0, 3));
      count--;
    }
  };
  const paths = open.filter((p) => b.ground(p.x, p.y) === 'corridor');
  // A glowing patch at the end of some dead ends, so they draw the eye.
  put('glowing-mushroom-patch', deadEnds.map((c) => maze.centreOf(c.x, c.y)), Math.round(deadEnds.length * TUNING.deadEndGlow));
  put('glowing-mushroom-patch', paths, Math.round((open.length * TUNING.glowPer100) / 100));
  put('glowing-mushroom-patch', caves.flatMap((c) => c.squares), caves.length);
  put('mushroom-cluster', paths, Math.round((paths.length * TUNING.pathClustersPer100) / 100));
  put('spore-puff', paths, between(r, TUNING.sporePuffs));

  const radius = TUNING.glowRadius;
  const reach = Math.ceil(radius);
  for (const f of b.features) {
    if (f.id !== 'glowing-mushroom-patch') continue;
    for (let y = f.y - reach; y <= f.y + reach; y++) {
      for (let x = f.x - reach; x <= f.x + reach; x++) {
        if (Math.hypot(x - f.x, y - f.y) <= radius && b.ground(x, y) !== 'rock') b.light(x, y, true);
      }
    }
  }
  const lit = open.filter((p) => b.at(p.x, p.y).lit).length;
  return open.length > 0 ? lit / open.length : 0;
}
