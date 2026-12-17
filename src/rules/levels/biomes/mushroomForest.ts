import TUNING from '../../../data/levels/mushroom-forest.json';
import { SeededRandom } from '../../../core/random';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, between, type LevelId } from '../level';

/**
 * The Mushroom Forest, level 11: a cave filled with giant mushrooms. Their
 * stems block the way like pillars, so the forest is a natural maze of
 * winding paths and clearings.
 *
 * How it is made: clearings, the dwarf camp and a scatter of waypoints are
 * set out first. They are joined by paths that follow the low ground of a
 * smooth random field, so each path bends and twists rather than running
 * straight. Everything near a path that is not path becomes a thicket of
 * stems; deeper in, the thicket is solid rock. Glowing caps light the
 * squares round them, so the forest is lit in patches.
 *
 * Variants: a dense forest of narrow paths; clearings joined by paths;
 * fairy rings of mushrooms round clearings; and a large dwarf camp at the
 * heart of the forest.
 */

interface VariantTuning {
  readonly spacing: number;
  readonly widen: number;
  readonly extraLinks: readonly number[];
  readonly clearings: readonly number[];
  readonly clearingRadius: readonly number[];
  readonly rings: readonly number[];
  readonly ringRadius: readonly number[];
  readonly camp: string;
}

interface CampTuning {
  readonly width: readonly number[];
  readonly height: readonly number[];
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

/** A clearing in the forest: a plain one, a fairy ring, or the dwarf camp. */
interface Clearing {
  readonly kind: 'plain' | 'ring' | 'camp';
  readonly centre: Point;
  readonly radius: number;
  /** The camp's rectangle; the others are round. */
  readonly width: number;
  readonly height: number;
}

export const generator: BiomeGenerator = {
  biome: 'mushroom-forest',
  variants: ['dense forest', 'clearings', 'fairy rings', 'the dwarf camp'],
  build(_level: LevelId, variant: string, seed: number): LevelBuilder {
    const tuning = VARIANTS[variant] ?? VARIANTS['dense forest'];
    if (!tuning) throw new Error('The Mushroom Forest has no variants');
    const sizer = new SeededRandom(seed ^ 0x5eed);
    const b = new LevelBuilder(between(sizer, TUNING.width), between(sizer, TUNING.height), seed);
    const forest = new Forest(b);

    const clearings = layClearings(b, tuning);
    const nodes = [...clearings.map((c) => c.centre), ...waypoints(b, clearings, tuning.spacing)];
    for (const clearing of clearings) forest.openClearing(clearing);
    for (const [from, to] of links(b, nodes, tuning)) forest.path(from, to);
    forest.widen(tuning.widen);
    forest.thicket(clearings);
    const stems = forest.commit();

    const first = clearings[0]?.centre ?? nodes[0] ?? { x: 1, y: 1 };
    placeStairsAtEnds(b, first);
    const taken = new Set<number>();
    for (const clearing of clearings) {
      if (clearing.kind === 'camp') dwarfCamp(b, clearing, CAMPS[tuning.camp] ?? CAMPS.small, taken);
      if (clearing.kind === 'ring') fairyRing(b, clearing, taken);
    }
    const lit = dress(b, forest, taken);

    const route = b.distances(b.start).get((b.exit?.y ?? 0) * b.width + (b.exit?.x ?? 0)) ?? 0;
    const crow = b.exit ? Math.max(Math.abs(b.exit.x - b.start.x), Math.abs(b.exit.y - b.start.y)) : 0;
    const rings = clearings.filter((c) => c.kind === 'ring').length;
    const plain = clearings.filter((c) => c.kind === 'plain').length;
    b.notes.push(
      `The Mushroom Forest, ${variant}: ${stems} giant mushroom stems, ${plain} clearings, ${rings} fairy ${rings === 1 ? 'ring' : 'rings'}, and a ${tuning.camp === 'large' ? 'large' : 'small'} dwarf camp, half overgrown.`,
      `Glowing caps light about ${Math.round(lit * 100)}% of the open ground. The path between the stairs winds for ${route} steps, where a straight line would take ${crow}.`,
    );
    return b;
  },
};

/** The camp first, then fairy rings and plain clearings, spread apart. */
function layClearings(b: LevelBuilder, tuning: VariantTuning): Clearing[] {
  const clearings: Clearing[] = [];
  const camp = CAMPS[tuning.camp] ?? CAMPS.small;
  if (camp) {
    const width = Math.min(between(b.random, camp.width), b.width - 8);
    const height = Math.min(between(b.random, camp.height), b.height - 8);
    const centre =
      tuning.camp === 'large'
        ? { x: Math.floor(b.width / 2) + b.random.int(-3, 3), y: Math.floor(b.height / 2) + b.random.int(-2, 2) }
        : { x: b.random.int(3 + width / 2, b.width - 4 - width / 2), y: b.random.int(3 + height / 2, b.height - 4 - height / 2) };
    clearings.push({ kind: 'camp', centre: { x: Math.round(centre.x), y: Math.round(centre.y) }, radius: Math.ceil(Math.max(width, height) / 2), width, height });
  }
  const add = (kind: 'plain' | 'ring', radius: number): void => {
    for (let tries = 0; tries < 80; tries++) {
      const centre = { x: b.random.int(radius + 3, b.width - radius - 4), y: b.random.int(radius + 3, b.height - radius - 4) };
      const apart = clearings.every((c) => Math.hypot(c.centre.x - centre.x, c.centre.y - centre.y) > c.radius + radius + 5);
      if (!apart) continue;
      clearings.push({ kind, centre, radius, width: radius * 2 + 1, height: radius * 2 + 1 });
      return;
    }
  };
  for (let n = between(b.random, tuning.rings); n > 0; n--) add('ring', between(b.random, tuning.ringRadius));
  for (let n = between(b.random, tuning.clearings); n > 0; n--) add('plain', between(b.random, tuning.clearingRadius));
  return clearings;
}

/** Waypoints the paths wander between, no closer than the spacing to each other or a clearing. */
function waypoints(b: LevelBuilder, clearings: readonly Clearing[], spacing: number): Point[] {
  const points: Point[] = [];
  for (let tries = 0; tries < 1500; tries++) {
    const p = { x: b.random.int(2, b.width - 3), y: b.random.int(2, b.height - 3) };
    if (points.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < spacing)) continue;
    if (clearings.some((c) => Math.hypot(c.centre.x - p.x, c.centre.y - p.y) < c.radius + spacing * 0.8)) continue;
    points.push(p);
  }
  return points;
}

/** Which nodes to join: a tree that reaches every node by its shortest links, and a few extra loops. */
function links(b: LevelBuilder, nodes: readonly Point[], tuning: VariantTuning): [Point, Point][] {
  const pairs: [Point, Point][] = [];
  const joined = new Set<string>();
  const distance = (p: Point, q: Point): number => Math.hypot(p.x - q.x, p.y - q.y);
  const inTree = [0];
  const left = new Set(nodes.map((_, i) => i).slice(1));
  while (left.size > 0) {
    let best: [number, number] = [0, 0];
    let bestDistance = Infinity;
    for (const i of inTree) {
      for (const j of left) {
        const d = distance(nodes[i] ?? { x: 0, y: 0 }, nodes[j] ?? { x: 0, y: 0 });
        if (d < bestDistance) {
          bestDistance = d;
          best = [i, j];
        }
      }
    }
    left.delete(best[1]);
    inTree.push(best[1]);
    joined.add(`${Math.min(...best)},${Math.max(...best)}`);
  }
  for (const key of joined) {
    const [i = 0, j = 0] = key.split(',').map(Number);
    const p = nodes[i];
    const q = nodes[j];
    if (p && q) pairs.push([p, q]);
  }
  // Extra loops: a node to its second or third nearest neighbour, so not every path is a dead end.
  for (let n = between(b.random, tuning.extraLinks); n > 0 && nodes.length > 3; n--) {
    const i = b.random.int(0, nodes.length - 1);
    const from = nodes[i];
    if (!from) continue;
    const near = nodes
      .map((p, j) => ({ j, d: distance(from, p) }))
      .filter(({ j }) => j !== i && !joined.has(`${Math.min(i, j)},${Math.max(i, j)}`))
      .sort((p, q) => p.d - q.d);
    const pick = near[b.random.int(0, Math.min(2, near.length - 1))];
    const to = pick ? nodes[pick.j] : undefined;
    if (!pick || !to) continue;
    joined.add(`${Math.min(i, pick.j)},${Math.max(i, pick.j)}`);
    pairs.push([from, to]);
  }
  return pairs;
}

/**
 * The forest's plan, before it is written to the level: which squares are
 * open (paths and clearings), which hold a stem, which are mossy hollows.
 */
class Forest {
  readonly #b: LevelBuilder;
  readonly #cave: Uint8Array;
  readonly #noise: Float64Array;
  /** 0 rock, 1 open, 2 stem, 3 moss. */
  readonly plan: Uint8Array;
  /** Squares of the plain clearings and the camp, kept clear of stems at the edges too. */
  readonly #clear = new Set<number>();

  constructor(b: LevelBuilder) {
    this.#b = b;
    const size = b.width * b.height;
    b.caves({ x: 1, y: 1, width: b.width - 2, height: b.height - 2 }, TUNING.caveOpenness, TUNING.caveSteps);
    this.#cave = new Uint8Array(size);
    for (let k = 0; k < size; k++) this.#cave[k] = b.ground(k % b.width, Math.floor(k / b.width)) === 'floor' ? 1 : 0;
    this.#noise = smoothNoise(b, TUNING.noiseScale);
    this.plan = new Uint8Array(size);
  }

  #key(x: number, y: number): number {
    return y * this.#b.width + x;
  }

  #inside(x: number, y: number): boolean {
    return x >= 2 && y >= 2 && x < this.#b.width - 2 && y < this.#b.height - 2;
  }

  isOpen(x: number, y: number): boolean {
    return this.plan[this.#key(x, y)] === 1;
  }

  openClearing(c: Clearing): void {
    for (let y = c.centre.y - c.radius - 1; y <= c.centre.y + c.radius + 1; y++) {
      for (let x = c.centre.x - c.radius - 1; x <= c.centre.x + c.radius + 1; x++) {
        if (!this.#inside(x, y) || !inClearing(c, x, y)) continue;
        this.plan[this.#key(x, y)] = 1;
        if (c.kind !== 'ring') this.#clear.add(this.#key(x, y));
      }
    }
  }

  /** A winding path: the cheapest way across the smooth random field, which bends round its high ground. */
  path(from: Point, to: Point, depth = 0): void {
    const b = this.#b;
    // A long link first bends through a point pushed off to one side, so it makes an S rather than a line.
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (depth < 2 && length > TUNING.bendOver) {
      const push = b.random.range(-TUNING.bend, TUNING.bend) * length;
      const mid = {
        x: Math.round(Math.min(b.width - 3, Math.max(2, (from.x + to.x) / 2 + (-(to.y - from.y) / length) * push))),
        y: Math.round(Math.min(b.height - 3, Math.max(2, (from.y + to.y) / 2 + ((to.x - from.x) / length) * push))),
      };
      this.path(from, mid, depth + 1);
      this.path(mid, to, depth + 1);
      return;
    }
    const size = b.width * b.height;
    const cost = new Float64Array(size).fill(Infinity);
    const back = new Int32Array(size).fill(-1);
    const start = this.#key(from.x, from.y);
    const goal = this.#key(to.x, to.y);
    const heap = new Heap();
    // A fresh scatter of small costs for each path, so it jinks as well as bending.
    const jitter = Array.from({ length: size }, () => b.random.next() * TUNING.jitter);
    cost[start] = 0;
    heap.push(start, 0);
    while (heap.size > 0) {
      const here = heap.pop();
      if (here === goal) break;
      const hx = here % b.width;
      const hy = Math.floor(here / b.width);
      for (const [dx, dy] of SIDES) {
        const x = hx + dx;
        const y = hy + dy;
        if (!this.#inside(x, y)) continue;
        const k = this.#key(x, y);
        const step =
          this.plan[k] === 1 ? TUNING.reusedPathCost : 1 + TUNING.noiseWeight * (this.#noise[k] ?? 0) + (jitter[k] ?? 0) + (this.#cave[k] ? 0 : TUNING.rockCost);
        const next = (cost[here] ?? Infinity) + step;
        if (next < (cost[k] ?? Infinity)) {
          cost[k] = next;
          back[k] = here;
          heap.push(k, next);
        }
      }
    }
    for (let k = goal; k !== -1; k = back[k] ?? -1) this.plan[k] = 1;
  }

  /** Make some path squares two wide, on the side away from the field's high ground. */
  widen(share: number): void {
    if (share <= 0) return;
    const b = this.#b;
    const added: number[] = [];
    for (let y = 2; y < b.height - 2; y++) {
      for (let x = 2; x < b.width - 2; x++) {
        if (!this.isOpen(x, y) || !b.random.chance(share)) continue;
        const [dx, dy] = b.random.pick(SIDES);
        if (this.#inside(x + dx, y + dy)) added.push(this.#key(x + dx, y + dy));
      }
    }
    for (const k of added) this.plan[k] = 1;
  }

  /**
   * Stems round the open ground. Close to a path every square is thicket:
   * mostly stems, a few mossy hollows. Round a fairy ring the stems stand
   * unbroken except where paths come in. Further away it is rock.
   */
  thicket(clearings: readonly Clearing[]): void {
    const b = this.#b;
    const reach = chebyshevDistances(b, this.plan);
    const ringEdge = (x: number, y: number): boolean =>
      clearings.some((c) => c.kind === 'ring' && Math.hypot(x - c.centre.x, y - c.centre.y) <= c.radius + 1.6);
    for (let y = 1; y < b.height - 1; y++) {
      for (let x = 1; x < b.width - 1; x++) {
        const k = this.#key(x, y);
        if (this.plan[k] === 1) continue;
        const d = reach[k] ?? Infinity;
        if (d > TUNING.stemReach) continue;
        // Bare cave rock stays rock, except at the edge of a clearing, where the stems close in.
        if (!this.#cave[k] && d > 1) continue;
        if (ringEdge(x, y)) this.plan[k] = 2;
        else this.plan[k] = d === 1 && !b.random.chance(TUNING.stemDensity) && this.#safeHollow(x, y) ? 3 : 2;
      }
    }
  }

  /** A hollow only where it opens onto one stretch of path, so it never makes a shortcut between two. */
  #safeHollow(x: number, y: number): boolean {
    const open: Point[] = [];
    for (const [dx, dy] of AROUND) if (this.isOpen(x + dx, y + dy)) open.push({ x: x + dx, y: y + dy });
    return open.every((p) => open.every((q) => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= 1));
  }

  /** Write the plan into the level: moss floor, stems as blocking giant mushrooms, walls round it. */
  commit(): number {
    const b = this.#b;
    let stems = 0;
    for (let y = 0; y < b.height; y++) {
      for (let x = 0; x < b.width; x++) {
        const p = this.plan[this.#key(x, y)] ?? 0;
        if (p === 0 || !b.interior(x, y)) b.set(x, y, 'rock', 'natural', false);
        else b.set(x, y, 'floor', 'natural', false);
      }
    }
    b.edgeWithWalls('natural');
    // Before the stairs exist, so placing each stem is cheap. The plan already keeps the open ground joined.
    for (let y = 0; y < b.height; y++) {
      for (let x = 0; x < b.width; x++) {
        if (this.plan[this.#key(x, y)] === 2 && b.feature('giant-mushroom', x, y, true, b.random.int(0, 3))) stems++;
      }
    }
    return stems;
  }

  /** Every open square: path, clearing or hollow. */
  openSquares(): Point[] {
    const points: Point[] = [];
    for (let y = 0; y < this.#b.height; y++) for (let x = 0; x < this.#b.width; x++) if (this.isOpen(x, y)) points.push({ x, y });
    return points;
  }

  /** Path squares, not in a clearing. */
  pathSquares(): Point[] {
    return this.openSquares().filter((p) => !this.#clear.has(this.#key(p.x, p.y)));
  }
}

const SIDES: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const AROUND: readonly (readonly [number, number])[] = [...SIDES, [1, 1], [1, -1], [-1, 1], [-1, -1]];

function inClearing(c: Clearing, x: number, y: number): boolean {
  const dx = x - c.centre.x;
  const dy = y - c.centre.y;
  if (c.kind === 'camp') {
    const hw = Math.floor(c.width / 2);
    const hh = Math.floor(c.height / 2);
    // A rectangle with its corners rounded off.
    return Math.abs(dx) <= hw && Math.abs(dy) <= hh && !(Math.abs(dx) === hw && Math.abs(dy) === hh);
  }
  return dx * dx + dy * dy <= c.radius * c.radius + c.radius;
}

/** Steps to the nearest open square, counting the eight ways, for every square. */
function chebyshevDistances(b: LevelBuilder, plan: Uint8Array): Float64Array {
  const size = b.width * b.height;
  const d = new Float64Array(size).fill(Infinity);
  const queue: number[] = [];
  for (let k = 0; k < size; k++) {
    if (plan[k] === 1) {
      d[k] = 0;
      queue.push(k);
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const k = queue[i] ?? 0;
    const x = k % b.width;
    const y = Math.floor(k / b.width);
    for (const [dx, dy] of AROUND) {
      if (!b.inside(x + dx, y + dy)) continue;
      const n = (y + dy) * b.width + x + dx;
      if ((d[n] ?? 0) !== Infinity) continue;
      d[n] = (d[k] ?? 0) + 1;
      queue.push(n);
    }
  }
  return d;
}

/** A smooth random field from 0 to 1: random values on a coarse grid, blended between. */
function smoothNoise(b: LevelBuilder, scale: number): Float64Array {
  const cols = Math.ceil(b.width / scale) + 2;
  const rows = Math.ceil(b.height / scale) + 2;
  const coarse = Array.from({ length: cols * rows }, () => b.random.next());
  const at = (i: number, j: number): number => coarse[j * cols + i] ?? 0;
  const field = new Float64Array(b.width * b.height);
  const ease = (t: number): number => t * t * (3 - 2 * t);
  for (let y = 0; y < b.height; y++) {
    for (let x = 0; x < b.width; x++) {
      const fx = x / scale;
      const fy = y / scale;
      const i = Math.floor(fx);
      const j = Math.floor(fy);
      const tx = ease(fx - i);
      const ty = ease(fy - j);
      const top = at(i, j) * (1 - tx) + at(i + 1, j) * tx;
      const bottom = at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx;
      field[y * b.width + x] = top * (1 - ty) + bottom * ty;
    }
  }
  return field;
}

/** The stairs at the two ends of the forest: the farthest open square from a clearing, then the farthest from that. */
function placeStairsAtEnds(b: LevelBuilder, from: Point): void {
  const far = (p: Point): Point => {
    let best = p;
    let most = -1;
    for (const [k, steps] of b.distances(p)) {
      const x = k % b.width;
      const y = Math.floor(k / b.width);
      if (steps > most && b.ground(x, y) === 'floor') {
        most = steps;
        best = { x, y };
      }
    }
    return best;
  };
  const up = far(from);
  const down = far(up);
  b.start = up;
  b.set(up.x, up.y, 'stairsUp');
  b.exit = down;
  b.set(down.x, down.y, 'stairsDown');
}

/** Free floor in a clearing for a piece of scenery. */
function spotIn(b: LevelBuilder, c: Clearing, taken: Set<number>, edge: boolean): Point | null {
  const choices: Point[] = [];
  for (let y = c.centre.y - c.radius - 1; y <= c.centre.y + c.radius + 1; y++) {
    for (let x = c.centre.x - c.radius - 1; x <= c.centre.x + c.radius + 1; x++) {
      if (!inClearing(c, x, y) || b.ground(x, y) !== 'floor' || taken.has(y * b.width + x)) continue;
      const atEdge = !inClearing(c, x + 1, y) || !inClearing(c, x - 1, y) || !inClearing(c, x, y + 1) || !inClearing(c, x, y - 1);
      if (atEdge === edge) choices.push({ x, y });
    }
  }
  return choices.length > 0 ? b.random.pick(choices) : null;
}

/** Put a piece in a clearing, blocking or not, and mark the square taken. */
function putIn(b: LevelBuilder, c: Clearing, taken: Set<number>, id: string, blocks: boolean, edge: boolean): boolean {
  for (let tries = 0; tries < 6; tries++) {
    const spot = spotIn(b, c, taken, edge);
    if (!spot) return false;
    taken.add(spot.y * b.width + spot.x);
    if (b.feature(id, spot.x, spot.y, blocks, b.random.int(0, 3))) return true;
  }
  return false;
}

/** The dwarves' old camp, half overgrown: their stores and table, with mushrooms coming up through them. */
function dwarfCamp(b: LevelBuilder, c: Clearing, camp: CampTuning | undefined, taken: Set<number>): void {
  if (!camp) return;
  const r = b.random;
  for (let n = between(r, camp.barricades); n > 0; n--) putIn(b, c, taken, 'barricade', true, true);
  for (let n = between(r, camp.barrels); n > 0; n--) putIn(b, c, taken, 'barrel', true, b.random.chance(0.6));
  for (let n = between(r, camp.crates); n > 0; n--) putIn(b, c, taken, 'crate', true, b.random.chance(0.6));
  for (let n = between(r, camp.racks); n > 0; n--) putIn(b, c, taken, 'weapon-rack', true, true);
  for (let n = between(r, camp.tables); n > 0; n--) putIn(b, c, taken, 'table-and-stools', true, false);
  for (let n = between(r, camp.stems); n > 0; n--) putIn(b, c, taken, 'giant-mushroom', true, b.random.chance(0.5));
  // Overgrowth: mushroom clusters over one half of the camp, the half the forest has taken back.
  const side = r.chance(0.5) ? 1 : -1;
  for (let y = c.centre.y - c.radius; y <= c.centre.y + c.radius; y++) {
    for (let x = c.centre.x - c.radius; x <= c.centre.x + c.radius; x++) {
      const k = y * b.width + x;
      if (!inClearing(c, x, y) || b.ground(x, y) !== 'floor' || taken.has(k)) continue;
      const overgrown = (x - c.centre.x) * side >= 0;
      if (r.chance(overgrown ? camp.overgrowth * 2 : camp.overgrowth / 3)) {
        taken.add(k);
        b.feature(r.chance(0.2) ? 'glowing-mushroom-patch' : 'mushroom-cluster', x, y, false, r.int(0, 3));
      }
    }
  }
  const left = ['rations', 'pick', 'lantern-oil', 'rope-coil', 'axe', 'helmet'];
  for (let n = between(r, camp.items); n > 0; n--) {
    const spot = spotIn(b, c, taken, false);
    if (!spot) break;
    taken.add(spot.y * b.width + spot.x);
    b.items.push({ id: r.pick(left), x: spot.x, y: spot.y });
  }
}

/** A fairy ring: small mushrooms in a circle just inside the clearing's edge, glowing caps among them. */
function fairyRing(b: LevelBuilder, c: Clearing, taken: Set<number>): void {
  for (let y = c.centre.y - c.radius; y <= c.centre.y + c.radius; y++) {
    for (let x = c.centre.x - c.radius; x <= c.centre.x + c.radius; x++) {
      const d = Math.hypot(x - c.centre.x, y - c.centre.y);
      const k = y * b.width + x;
      if (d < c.radius - 1.5 || d > c.radius - 0.5 || b.ground(x, y) !== 'floor' || taken.has(k)) continue;
      taken.add(k);
      b.feature((x + y) % 3 === 0 ? 'glowing-mushroom-patch' : 'mushroom-cluster', x, y, false, b.random.int(0, 3));
    }
  }
}

/** Glowing patches, clusters and spore puffs along the paths, then the light of every glowing cap. Returns the share lit. */
function dress(b: LevelBuilder, forest: Forest, taken: Set<number>): number {
  const r = b.random;
  const open = forest.openSquares();
  const paths = r.shuffle(forest.pathSquares().filter((p) => b.ground(p.x, p.y) === 'floor' && !taken.has(p.y * b.width + p.x)));
  const take = (): Point | undefined => {
    for (let p = paths.pop(); p; p = paths.pop()) if (!taken.has(p.y * b.width + p.x)) return p;
    return undefined;
  };
  const put = (id: string, count: number): void => {
    for (let n = 0; n < count; n++) {
      const p = take();
      if (!p) return;
      taken.add(p.y * b.width + p.x);
      b.feature(id, p.x, p.y, false, r.int(0, 3));
    }
  };
  put('glowing-mushroom-patch', Math.round((open.length * TUNING.glowPer100) / 100));
  put('mushroom-cluster', Math.round((open.length * TUNING.clustersPer100) / 100));
  put('spore-puff', between(r, TUNING.sporePuffs));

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

/** A small priority queue of square numbers, cheapest first. */
class Heap {
  readonly #keys: number[] = [];
  readonly #costs: number[] = [];

  get size(): number {
    return this.#keys.length;
  }

  push(key: number, cost: number): void {
    const keys = this.#keys;
    const costs = this.#costs;
    let i = keys.length;
    keys.push(key);
    costs.push(cost);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if ((costs[parent] ?? 0) <= cost) break;
      keys[i] = keys[parent] ?? 0;
      costs[i] = costs[parent] ?? 0;
      i = parent;
    }
    keys[i] = key;
    costs[i] = cost;
  }

  pop(): number {
    const keys = this.#keys;
    const costs = this.#costs;
    const top = keys[0] ?? -1;
    const lastKey = keys.pop() ?? 0;
    const lastCost = costs.pop() ?? 0;
    if (keys.length === 0) return top;
    let i = 0;
    for (;;) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      let smallestCost = lastCost;
      if (left < keys.length && (costs[left] ?? 0) < smallestCost) {
        smallest = left;
        smallestCost = costs[left] ?? 0;
      }
      if (right < keys.length && (costs[right] ?? 0) < smallestCost) smallest = right;
      if (smallest === i) break;
      keys[i] = keys[smallest] ?? 0;
      costs[i] = costs[smallest] ?? 0;
      i = smallest;
    }
    keys[i] = lastKey;
    costs[i] = lastCost;
    return top;
  }
}
