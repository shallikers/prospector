import TUNING from '../../../data/levels/maze.json';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generator';
import { LevelBuilder, between, type Ground, type LevelId, type Made, type Rect } from '../level';

/**
 * The Maze, level 19: the last level before the Amulet. One maze fills the
 * level, as Rogue drew it: passages one square wide on every other square,
 * with solid walls on both sides. It is dark, and there are extra openings
 * so it loops: the danger is meeting the minotaur round a corner, not
 * solving a puzzle. The pick can always dig through.
 *
 * There is one room: the minotaur's chamber, at the centre of the maze or
 * at its far end. Somewhere deep in the maze lie the remains of the fallen
 * hero who came to kill the minotaur, with the hero's spear beside them.
 *
 * Variants: a perfect maze of built stone with a few loops; a braided maze
 * of built stone, with many loops and few dead ends; a hewn maze, cut
 * through the living rock. The minotaur and the stragglers come from the
 * population step.
 */
export const generator: BiomeGenerator = {
  biome: 'maze',
  variants: ['perfect maze', 'braided maze', 'hewn maze'],
  build(_level: LevelId, variant: string, seed: number): LevelBuilder {
    const b = new LevelBuilder(TUNING.width, TUNING.height, seed);
    const hewn = variant === 'hewn maze';
    const maze = new Maze(b, hewn ? 'rock' : 'wall', hewn ? 'dug' : 'built');
    maze.carve();
    if (variant === 'braided maze') {
      maze.braid(TUNING.braidShare);
      maze.loops(between(b.random, TUNING.braidedLoops));
    } else maze.loops(between(b.random, TUNING.loops));
    const atEnd = b.random.chance(TUNING.chamberAtEndChance);
    const chamber = maze.chamber(atEnd);
    stairs(b, maze, chamber);
    const hero = fallenHero(b, maze, chamber);
    const gates = portcullises(b, maze, chamber, hero);
    dress(b, maze, hero, chamber, !hewn);
    const deadEnds = maze.deadEnds().length;
    b.notes.push(
      `The Maze, ${variant}: ${maze.columns} by ${maze.rows} cells of ${hewn ? 'passages hewn through the rock' : 'built stone'}, all dark, with ${deadEnds} dead ends.`,
      `The minotaur's chamber, ${chamber.width} by ${chamber.height}, is the one room, ${atEnd ? 'at the far end of the maze' : 'at its centre'}.`,
      'The remains of the fallen hero lie deep in the maze, with the hero’s spear: especially deadly against the minotaur.',
    );
    if (gates.count > 0) {
      b.notes.push(
        `${gates.count} iron portcullis${gates.count === 1 ? '' : 'es'} hang in gaps in the maze walls${gates.pen ? ', one of them at a way into the minotaur’s chamber' : ''}. Each has a lever on the wall beside it, in plain sight.${hewn ? ' Each gate is set in a frame of built stone.' : ''}`,
      );
    }
    return b;
  },
};

const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/**
 * A grid maze. Cell (i, j) is the square (2 + 2i, 2 + 2j); the squares
 * between cells are solid until they are opened. The rock round the outside
 * stays rock, so the walls stand inside a margin.
 */
class Maze {
  readonly columns: number;
  readonly rows: number;
  readonly #b: LevelBuilder;
  /** What the walls are: built masonry, or the rock itself. */
  readonly #solid: Ground;
  readonly #made: Made;
  /** The chamber, once opened: its squares are floor, not passage. */
  #room: Rect | null = null;
  /** The ways into the chamber, once it is opened. */
  chamberWays: Point[] = [];

  constructor(b: LevelBuilder, solid: Ground, made: Made) {
    this.#b = b;
    this.#solid = solid;
    this.#made = made;
    this.columns = Math.floor((b.width - 3) / 2);
    this.rows = Math.floor((b.height - 3) / 2);
    b.fill({ x: 1, y: 1, width: this.columns * 2 + 1, height: this.rows * 2 + 1 }, solid, made, false);
  }

  square(i: number, j: number): Point {
    return { x: 2 + i * 2, y: 2 + j * 2 };
  }

  /** Whether a square is solid wall. */
  solid(x: number, y: number): boolean {
    const ground = this.#b.ground(x, y);
    // Built gate frames and lever walls count as solid in the hewn maze too.
    return ground === this.#solid || ground === 'wall';
  }

  /** Whether a square is in the chamber. */
  inRoom(p: Point): boolean {
    const r = this.#room;
    return !!r && p.x >= r.x && p.y >= r.y && p.x < r.x + r.width && p.y < r.y + r.height;
  }

  #inGrid(i: number, j: number): boolean {
    return i >= 0 && j >= 0 && i < this.columns && j < this.rows;
  }

  #open(x: number, y: number): void {
    this.#b.set(x, y, 'corridor', this.#made, false);
  }

  /** The wall square between a cell and its neighbour one step away. */
  #between(i: number, j: number, side: Point): Point {
    const here = this.square(i, j);
    return { x: here.x + side.x, y: here.y + side.y };
  }

  /** A perfect maze by the recursive backtracker: long winding runs, one way between any two cells. */
  carve(): void {
    const b = this.#b;
    const seen = new Set<number>();
    const first = { x: b.random.int(0, this.columns - 1), y: b.random.int(0, this.rows - 1) };
    const stack: Point[] = [first];
    seen.add(first.y * this.columns + first.x);
    const sq = this.square(first.x, first.y);
    this.#open(sq.x, sq.y);
    while (stack.length > 0) {
      const cell = stack[stack.length - 1];
      if (!cell) break;
      const ways = SIDES.filter((s) => this.#inGrid(cell.x + s.x, cell.y + s.y) && !seen.has((cell.y + s.y) * this.columns + cell.x + s.x));
      if (ways.length === 0) {
        stack.pop();
        continue;
      }
      const side = b.random.pick(ways);
      const next = { x: cell.x + side.x, y: cell.y + side.y };
      const wall = this.#between(cell.x, cell.y, side);
      const square = this.square(next.x, next.y);
      this.#open(wall.x, wall.y);
      this.#open(square.x, square.y);
      seen.add(next.y * this.columns + next.x);
      stack.push(next);
    }
  }

  /** Walls between two cells that are still standing. */
  #standing(i: number, j: number): Point[] {
    return SIDES.filter((s) => {
      if (!this.#inGrid(i + s.x, j + s.y)) return false;
      const wall = this.#between(i, j, s);
      return this.solid(wall.x, wall.y);
    });
  }

  /** Knock through some walls between cells, so the maze has loops. */
  loops(count: number): void {
    const b = this.#b;
    for (let made = 0, tries = 0; made < count && tries < count * 20; tries++) {
      const i = b.random.int(0, this.columns - 1);
      const j = b.random.int(0, this.rows - 1);
      const standing = this.#standing(i, j);
      if (standing.length === 0) continue;
      const wall = this.#between(i, j, b.random.pick(standing));
      this.#open(wall.x, wall.y);
      made++;
    }
  }

  /** How many ways out a square has. */
  ways(p: Point): number {
    return SIDES.filter((s) => !this.solid(p.x + s.x, p.y + s.y)).length;
  }

  /** Cells with only one way out, outside the chamber. */
  deadEnds(): Point[] {
    const ends: Point[] = [];
    for (let j = 0; j < this.rows; j++) {
      for (let i = 0; i < this.columns; i++) {
        const sq = this.square(i, j);
        if (this.#b.ground(sq.x, sq.y) !== 'corridor' || this.inRoom(sq)) continue;
        if (this.ways(sq) === 1) ends.push({ x: i, y: j });
      }
    }
    return ends;
  }

  /** Open most dead ends into a neighbour, best into another dead end, so few are left. */
  braid(share: number): void {
    const b = this.#b;
    for (const cell of b.random.shuffle(this.deadEnds())) {
      const sq = this.square(cell.x, cell.y);
      // An earlier opening may already have joined this one up.
      if (this.ways(sq) !== 1) continue;
      if (!b.random.chance(share)) continue;
      const standing = this.#standing(cell.x, cell.y);
      if (standing.length === 0) continue;
      const toEnd = standing.filter((s) => this.ways(this.square(cell.x + s.x, cell.y + s.y)) === 1);
      const wall = this.#between(cell.x, cell.y, b.random.pick(toEnd.length > 0 ? toEnd : standing));
      this.#open(wall.x, wall.y);
    }
  }

  /**
   * The minotaur's chamber: a block of cells opened into one room, at the
   * centre of the maze or at one end. Its wall keeps a few ways in; built
   * mazes give them doors. Returns the room's floor.
   */
  chamber(atEnd: boolean): Rect {
    const b = this.#b;
    const wide = between(b.random, TUNING.chamberCells.width);
    const high = between(b.random, TUNING.chamberCells.height);
    const j = Math.floor((this.rows - high) / 2) + b.random.int(-1, 1);
    const i = atEnd ? (b.random.chance(0.5) ? 0 : this.columns - wide) : Math.floor((this.columns - wide) / 2) + b.random.int(-1, 1);
    const corner = this.square(i, Math.max(0, Math.min(this.rows - high, j)));
    const room = { x: corner.x, y: corner.y, width: wide * 2 - 1, height: high * 2 - 1 };
    this.#room = room;
    for (let y = room.y; y < room.y + room.height; y++) for (let x = room.x; x < room.x + room.width; x++) b.set(x, y, 'floor', this.#made, false);
    // The ways in: the openings already in its wall, then more until there are enough, then thinned to the most.
    const ring: Point[] = [];
    for (let x = room.x; x < room.x + room.width; x += 2) ring.push({ x, y: room.y - 1 }, { x, y: room.y + room.height });
    for (let y = room.y; y < room.y + room.height; y += 2) ring.push({ x: room.x - 1, y }, { x: room.x + room.width, y });
    const usable = ring.filter((p) => b.interior(p.x, p.y) && p.x > 1 && p.y > 1 && p.x < b.width - 2 && p.y < b.height - 2);
    const [least = 2, most = 3] = TUNING.chamberWays;
    let open = b.random.shuffle(usable.filter((p) => !this.solid(p.x, p.y)));
    for (const p of b.random.shuffle(usable.filter((q) => this.solid(q.x, q.y)))) {
      if (open.length >= least) break;
      this.#open(p.x, p.y);
      open.push(p);
    }
    // Close extra ways in, but only where the rest of the maze stays joined to the chamber.
    for (const p of [...open]) {
      if (open.length <= most) break;
      b.set(p.x, p.y, this.#solid, this.#made, false);
      if (this.#joined()) open = open.filter((q) => q !== p);
      else this.#open(p.x, p.y);
    }
    if (this.#solid === 'wall') for (const p of open) b.set(p.x, p.y, 'door', 'built', false);
    this.chamberWays = open;
    return room;
  }

  /** Whether every open square of the maze can be reached from every other. */
  #joined(): boolean {
    const b = this.#b;
    const all = b.walkable();
    const first = all[0];
    return !first || b.distances(first).size === all.length;
  }
}

/** The stairs: up far from the chamber, down far from the stairs up, both in the passages. */
function stairs(b: LevelBuilder, maze: Maze, room: Rect): void {
  const centre = { x: room.x + Math.floor(room.width / 2), y: room.y + Math.floor(room.height / 2) };
  const far = (from: Point): Point => {
    let best = from;
    let most = -1;
    for (const [k, steps] of b.distances(from)) {
      const p = { x: k % b.width, y: Math.floor(k / b.width) };
      if (steps > most && b.ground(p.x, p.y) === 'corridor' && !maze.inRoom(p)) {
        most = steps;
        best = p;
      }
    }
    return best;
  };
  const up = far(centre);
  b.start = up;
  b.set(up.x, up.y, 'stairsUp');
  const down = far(up);
  b.exit = down;
  b.set(down.x, down.y, 'stairsDown');
}

/** The fallen hero: in a dead end deep in the maze, far from both stairs, the spear beside them. */
function fallenHero(b: LevelBuilder, maze: Maze, room: Rect): Point {
  const fromStart = b.distances(b.start);
  const fromExit = b.exit ? b.distances(b.exit) : fromStart;
  const depth = (p: Point): number => Math.min(fromStart.get(p.y * b.width + p.x) ?? 0, fromExit.get(p.y * b.width + p.x) ?? 0);
  // One of the deepest quarter, so the hero is far from both stairs but not always in the same spot.
  const ends = maze
    .deadEnds()
    .map((c) => maze.square(c.x, c.y))
    .filter((p) => b.ground(p.x, p.y) === 'corridor' && !(p.x >= room.x - 1 && p.y >= room.y - 1 && p.x <= room.x + room.width && p.y <= room.y + room.height))
    .sort((p, q) => depth(q) - depth(p));
  const pool = ends.slice(0, Math.max(1, Math.ceil(ends.length / 4)));
  const spot = pool.length > 0 ? b.random.pick(pool) : null;
  const hero = spot ?? b.freeSquare([b.start], 10, ['corridor']) ?? b.start;
  b.feature('fallen-hero', hero.x, hero.y, false);
  const beside = b.random
    .shuffle(SIDES)
    .map((s) => ({ x: hero.x + s.x, y: hero.y + s.y }))
    .find((p) => b.ground(p.x, p.y) === 'corridor');
  const spear = beside ?? hero;
  b.items.push({ id: 'hero-spear', x: spear.x, y: spear.y });
  b.notes.push(spot ? 'The fallen hero lies in a dead end, far from both stairs.' : 'The fallen hero lies in the passages.');
  return hero;
}

/**
 * Iron portcullises in gaps in the maze walls: one square deep, solid on
 * both sides. Some hang on the way from the stairs to the chamber and on,
 * the rest anywhere, all spread apart. One may close a way into the
 * minotaur's chamber. Each has a lever on a wall square beside it, facing
 * the passage it is reached from, so it is always in plain sight. In the
 * hewn maze the gate and its frame are built stone set into the rock.
 */
function portcullises(b: LevelBuilder, maze: Maze, room: Rect, hero: Point): { count: number; pen: boolean } {
  const t = TUNING.portcullis;
  const gates: Point[] = [];
  const near = (p: Point, q: Point, d: number): boolean => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) < d;
  const keepClear = [b.start, ...(b.exit ? [b.exit] : []), hero];
  // A gap between two cells: exactly one of its coordinates is odd.
  const isGap = (p: Point): boolean => (p.x % 2 === 1) !== (p.y % 2 === 1);
  const ok = (p: Point, apart: number): boolean =>
    isGap(p) &&
    (b.ground(p.x, p.y) === 'corridor' || b.ground(p.x, p.y) === 'door') &&
    !maze.inRoom(p) &&
    keepClear.every((q) => !near(p, q, t.clearOfStairs)) &&
    gates.every((q) => !near(p, q, apart)) &&
    lever(b, maze, p, false) !== null;
  let pen = false;
  if (b.random.chance(t.chamberChance)) {
    const way = b.random.shuffle(maze.chamberWays).find((p) => ok(p, 0));
    if (way) {
      gate(b, maze, way);
      gates.push(way);
      pen = true;
    }
  }
  const wanted = between(b.random, t.count);
  // First on the way through: from the stairs up to the chamber, and on to the stairs down.
  const centre = { x: room.x + Math.floor(room.width / 2), y: room.y + Math.floor(room.height / 2) };
  const route = [...pathBetween(b, b.start, centre), ...(b.exit ? pathBetween(b, centre, b.exit) : [])];
  const onRoute = Math.round(wanted * t.onRouteShare);
  for (const p of b.random.shuffle(route)) {
    if (gates.length - (pen ? 1 : 0) >= onRoute) break;
    if (ok(p, t.apart)) {
      gate(b, maze, p);
      gates.push(p);
    }
  }
  const all: Point[] = [];
  for (let y = 2; y < b.height - 2; y++) for (let x = 2; x < b.width - 2; x++) all.push({ x, y });
  for (const p of b.random.shuffle(all)) {
    if (gates.length - (pen ? 1 : 0) >= wanted) break;
    if (ok(p, t.apart)) {
      gate(b, maze, p);
      gates.push(p);
    }
  }
  return { count: gates.length, pen };
}

/** Make a gap a portcullis: the gate itself, built walls either side, and its lever. */
function gate(b: LevelBuilder, maze: Maze, p: Point): void {
  const across = p.x % 2 === 1 ? { x: 0, y: 1 } : { x: 1, y: 0 };
  for (const s of [1, -1]) b.set(p.x + across.x * s, p.y + across.y * s, 'wall', 'built', false);
  b.set(p.x, p.y, 'portcullis', 'built', false);
  lever(b, maze, p, true);
}

/**
 * The lever for a gate: on a solid wall square diagonally beside it, on the
 * face looking into the passage square just before the gate. With `place`
 * set it is put there (as built wall, so the hewn maze can hold it); either
 * way it returns the spot, or null if there is none.
 */
function lever(b: LevelBuilder, maze: Maze, p: Point, place: boolean): Point | null {
  const along = p.x % 2 === 1 ? { x: 1, y: 0 } : { x: 0, y: 1 };
  const across = { x: along.y, y: along.x };
  const options: { spot: Point; turn: number }[] = [];
  for (const a of [1, -1]) {
    const before = { x: p.x + along.x * a, y: p.y + along.y * a };
    if (maze.inRoom(before)) continue;
    for (const c of [1, -1]) {
      const spot = { x: before.x + across.x * c, y: before.y + across.y * c };
      // The lever faces back across, toward the square before the gate.
      const facing = { x: -across.x * c, y: -across.y * c };
      const turn = facing.y === 1 ? 0 : facing.x === 1 ? 1 : facing.y === -1 ? 2 : 3;
      if (maze.solid(spot.x, spot.y) && !b.features.some((f) => f.x === spot.x && f.y === spot.y)) options.push({ spot, turn });
    }
  }
  if (options.length === 0) return null;
  if (!place) return options[0]?.spot ?? null;
  const chosen = b.random.pick(options);
  b.set(chosen.spot.x, chosen.spot.y, 'wall', 'built', false);
  b.feature('wall-lever-up', chosen.spot.x, chosen.spot.y, false, chosen.turn);
  return chosen.spot;
}

/** The squares of a shortest walk from one point to another, stepping four ways. */
function pathBetween(b: LevelBuilder, from: Point, to: Point): Point[] {
  const back = new Map<number, number>([[from.y * b.width + from.x, -1]]);
  const queue: Point[] = [from];
  const goal = to.y * b.width + to.x;
  for (let i = 0; i < queue.length && !back.has(goal); i++) {
    const here = queue[i] as Point;
    for (const s of SIDES) {
      const x = here.x + s.x;
      const y = here.y + s.y;
      const k = y * b.width + x;
      if (back.has(k) || b.ground(x, y) === 'wall' || b.ground(x, y) === 'rock') continue;
      back.set(k, here.y * b.width + here.x);
      queue.push({ x, y });
    }
  }
  const path: Point[] = [];
  for (let k = back.has(goal) ? goal : -1; k >= 0; k = back.get(k) ?? -1) path.push({ x: k % b.width, y: Math.floor(k / b.width) });
  return path;
}

/** Quarter turns that face a wall piece toward the open square beside it: south, east, north, west. */
function facing(b: LevelBuilder, x: number, y: number): number | null {
  const ways: readonly [Point, number][] = [
    [{ x: 0, y: 1 }, 0],
    [{ x: 1, y: 0 }, 1],
    [{ x: 0, y: -1 }, 2],
    [{ x: -1, y: 0 }, 3],
  ];
  const open = ways.filter(([s]) => b.ground(x + s.x, y + s.y) === 'corridor' || b.ground(x + s.x, y + s.y) === 'floor');
  return open.length > 0 ? b.random.pick(open)[1] : null;
}

/** Runes, cracks and carvings on built walls, bones in the chamber, in the dead ends and round the hero. */
function dress(b: LevelBuilder, maze: Maze, hero: Point, room: Rect, built: boolean): void {
  if (built) {
    const taken = new Set<number>(b.features.map((f) => f.y * b.width + f.x));
    const walls: Point[] = [];
    for (let y = 1; y < b.height - 1; y++) for (let x = 1; x < b.width - 1; x++) if (b.ground(x, y) === 'wall' && facing(b, x, y) !== null) walls.push({ x, y });
    const onWalls = (ids: readonly string[], count: number): void => {
      for (let n = count, tries = 0; n > 0 && tries < count * 10 && walls.length > 0; tries++) {
        const p = b.random.pick(walls);
        const k = p.y * b.width + p.x;
        if (taken.has(k)) continue;
        taken.add(k);
        b.feature(b.random.pick(ids), p.x, p.y, false, facing(b, p.x, p.y) ?? 0);
        n--;
      }
    };
    onWalls(['maze-wall-rune'], between(b.random, TUNING.runes));
    onWalls(['maze-wall-cracked'], between(b.random, TUNING.cracks));
    onWalls(['maze-wall-face', 'maze-wall-niche'], between(b.random, TUNING.carvings));
  }

  // Bones: one by the hero, a heap in the minotaur's chamber, the rest in dead ends, where the unlucky were cornered.
  const near = SIDES.map((s) => ({ x: hero.x + s.x * 2, y: hero.y + s.y * 2 })).find((p) => b.ground(p.x, p.y) === 'corridor');
  if (near) b.feature('bone-pile', near.x, near.y, false);
  const inRoom: Point[] = [];
  for (let y = room.y; y < room.y + room.height; y++) for (let x = room.x; x < room.x + room.width; x++) if (b.ground(x, y) === 'floor') inRoom.push({ x, y });
  for (const p of b.random.shuffle(inRoom).slice(0, between(b.random, TUNING.chamberBones))) b.feature('bone-pile', p.x, p.y, false);
  const used = new Set([...b.features, ...b.items].map((p) => p.y * b.width + p.x));
  let bones = between(b.random, TUNING.bonePiles);
  for (const c of b.random.shuffle(maze.deadEnds())) {
    if (bones <= 0) break;
    const p = maze.square(c.x, c.y);
    if (used.has(p.y * b.width + p.x) || b.ground(p.x, p.y) !== 'corridor') continue;
    b.feature('bone-pile', p.x, p.y, false);
    bones--;
  }
}
