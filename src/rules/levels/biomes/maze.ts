import TUNING from '../../../data/levels/maze.json';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, between, type LevelId } from '../level';

/**
 * The Maze, level 19: the last level before the Amulet. One great maze of
 * built stone fills the level, as Rogue drew it: paths one square wide on
 * every other square, with whole-square walls between. It is dark, and
 * there are extra openings so it loops: the danger is meeting the minotaur
 * round a corner, not solving a puzzle. The pick can always dig through.
 *
 * Somewhere deep in it lie the remains of the fallen hero who came to kill
 * the minotaur, with the hero's spear beside them.
 *
 * Variants: a perfect maze with a few loops; a braided maze, with many
 * loops and few dead ends; rooms in the maze, with small chambers opened
 * inside it. The minotaur and the stragglers come from the population step.
 */
export const generator: BiomeGenerator = {
  biome: 'maze',
  variants: ['perfect maze', 'braided maze', 'rooms in the maze'],
  build(_level: LevelId, variant: string, seed: number): LevelBuilder {
    const b = new LevelBuilder(TUNING.width, TUNING.height, seed);
    const maze = new Maze(b);
    maze.carve();
    if (variant === 'braided maze') {
      maze.braid(TUNING.braidShare);
      maze.loops(between(b.random, TUNING.braidedLoops));
    } else maze.loops(between(b.random, TUNING.loops));
    const chambers = variant === 'rooms in the maze' ? maze.chambers(between(b.random, TUNING.chambers)) : [];
    b.placeStairs();
    const hero = fallenHero(b, maze, chambers, variant === 'rooms in the maze');
    dress(b, hero);
    const deadEnds = maze.deadEnds().length;
    b.notes.push(
      `The Maze, ${variant}: ${maze.columns} by ${maze.rows} cells of built stone, all dark, with ${deadEnds} dead ends${chambers.length > 0 ? ` and ${chambers.length} small chambers` : ''}.`,
      'The remains of the fallen hero lie deep in the maze, with the hero’s spear: especially deadly against the minotaur.',
    );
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
 * between cells are walls until they are opened. The rock round the outside
 * stays rock, so the walls stand inside a margin.
 */
class Maze {
  readonly columns: number;
  readonly rows: number;
  readonly #b: LevelBuilder;

  constructor(b: LevelBuilder) {
    this.#b = b;
    this.columns = Math.floor((b.width - 3) / 2);
    this.rows = Math.floor((b.height - 3) / 2);
    b.fill({ x: 1, y: 1, width: this.columns * 2 + 1, height: this.rows * 2 + 1 }, 'wall', 'built', false);
  }

  square(i: number, j: number): Point {
    return { x: 2 + i * 2, y: 2 + j * 2 };
  }

  #inGrid(i: number, j: number): boolean {
    return i >= 0 && j >= 0 && i < this.columns && j < this.rows;
  }

  #open(x: number, y: number): void {
    this.#b.set(x, y, 'floor', 'built', false);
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
    const stack: Point[] = [{ x: b.random.int(0, this.columns - 1), y: b.random.int(0, this.rows - 1) }];
    seen.add(stack[0]!.y * this.columns + stack[0]!.x);
    const first = this.square(stack[0]!.x, stack[0]!.y);
    this.#open(first.x, first.y);
    while (stack.length > 0) {
      const cell = stack[stack.length - 1]!;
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
      return this.#b.ground(wall.x, wall.y) === 'wall';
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

  /** Cells with only one way out. */
  deadEnds(): Point[] {
    const ends: Point[] = [];
    for (let j = 0; j < this.rows; j++) {
      for (let i = 0; i < this.columns; i++) {
        const sq = this.square(i, j);
        if (this.#b.ground(sq.x, sq.y) !== 'floor') continue;
        const ways = SIDES.filter((s) => this.#b.ground(sq.x + s.x, sq.y + s.y) !== 'wall').length;
        if (ways === 1) ends.push({ x: i, y: j });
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
      if (SIDES.filter((s) => b.ground(sq.x + s.x, sq.y + s.y) !== 'wall').length !== 1) continue;
      if (!b.random.chance(share)) continue;
      const standing = this.#standing(cell.x, cell.y);
      if (standing.length === 0) continue;
      const toEnd = standing.filter((s) => {
        const n = this.square(cell.x + s.x, cell.y + s.y);
        return SIDES.filter((t) => b.ground(n.x + t.x, n.y + t.y) !== 'wall').length === 1;
      });
      const wall = this.#between(cell.x, cell.y, b.random.pick(toEnd.length > 0 ? toEnd : standing));
      this.#open(wall.x, wall.y);
    }
  }

  /** Open a block of cells into one small room, walls and all. Returns its squares' corner and size. */
  openChamber(i: number, j: number, cellsWide: number, cellsHigh: number): { x: number; y: number; width: number; height: number } {
    const corner = this.square(i, j);
    const width = cellsWide * 2 - 1;
    const height = cellsHigh * 2 - 1;
    // Only walls give way: stairs already placed stay where they are.
    for (let y = corner.y; y < corner.y + height; y++) for (let x = corner.x; x < corner.x + width; x++) if (this.#b.ground(x, y) === 'wall') this.#open(x, y);
    return { x: corner.x, y: corner.y, width, height };
  }

  /** A few small chambers opened inside the maze, not touching each other. */
  chambers(count: number): { x: number; y: number; width: number; height: number }[] {
    const b = this.#b;
    const made: { x: number; y: number; width: number; height: number }[] = [];
    for (let tries = 0; made.length < count && tries < count * 30; tries++) {
      const w = between(b.random, TUNING.chamberWidth);
      const h = between(b.random, TUNING.chamberHeight);
      const i = b.random.int(0, this.columns - w);
      const j = b.random.int(0, this.rows - h);
      const corner = this.square(i, j);
      const rect = { x: corner.x, y: corner.y, width: w * 2 - 1, height: h * 2 - 1 };
      const clash = made.some((r) => rect.x < r.x + r.width + 3 && r.x < rect.x + rect.width + 3 && rect.y < r.y + r.height + 3 && r.y < rect.y + rect.height + 3);
      if (clash) continue;
      made.push(this.openChamber(i, j, w, h));
    }
    return made;
  }
}

/** The fallen hero: in a dead end or a small widened chamber deep in the maze, the spear beside them. */
function fallenHero(b: LevelBuilder, maze: Maze, chambers: readonly { x: number; y: number; width: number; height: number }[], inChamber: boolean): Point {
  const fromStart = b.distances(b.start);
  const fromExit = b.exit ? b.distances(b.exit) : fromStart;
  const depth = (p: Point): number => Math.min(fromStart.get(p.y * b.width + p.x) ?? 0, fromExit.get(p.y * b.width + p.x) ?? 0);
  const deepest = <T extends Point>(points: readonly T[]): T | null => {
    // One of the deepest quarter, so the hero is far from both stairs but not always in the same spot.
    const sorted = [...points].sort((p, q) => depth(q) - depth(p));
    const pool = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 4)));
    return pool.length > 0 ? b.random.pick(pool) : null;
  };

  let spot: Point | null = null;
  let where = 'a dead end';
  if (inChamber && chambers.length > 0) {
    const room = deepest(chambers.map((r) => ({ ...r, x: r.x + Math.floor(r.width / 2), y: r.y + Math.floor(r.height / 2) })));
    if (room) {
      spot = { x: room.x, y: room.y };
      where = 'one of the chambers';
    }
  }
  if (!spot && !b.random.chance(TUNING.heroChamberChance)) {
    const ends = maze.deadEnds().map((c) => maze.square(c.x, c.y));
    spot = deepest(ends.filter((p) => b.ground(p.x, p.y) === 'floor'));
  }
  if (!spot) {
    // Widen a small chamber, two cells by two, round a cell deep in the maze.
    const cells: Point[] = [];
    for (let j = 0; j < maze.rows - 1; j++) for (let i = 0; i < maze.columns - 1; i++) cells.push({ x: i, y: j });
    const cell = deepest(cells.map((c) => ({ ...maze.square(c.x, c.y), i: c.x, j: c.y })).filter((p) => b.ground(p.x, p.y) === 'floor'));
    if (cell) {
      const room = maze.openChamber(cell.i, cell.j, 2, 2);
      spot = { x: room.x + 1, y: room.y + 1 };
      where = 'a small widened chamber';
    }
  }
  const hero = spot ?? b.freeSquare([b.start], 10) ?? b.start;
  b.feature('fallen-hero', hero.x, hero.y, false);
  const beside = b.random.shuffle(SIDES).map((s) => ({ x: hero.x + s.x, y: hero.y + s.y })).find((p) => b.ground(p.x, p.y) === 'floor');
  const spear = beside ?? hero;
  b.items.push({ id: 'hero-spear', x: spear.x, y: spear.y });
  b.notes.push(`The fallen hero lies in ${where}.`);
  return hero;
}

/** Quarter turns that face a wall piece toward the open square beside it: south, east, north, west. */
function facing(b: LevelBuilder, x: number, y: number): number | null {
  const ways: readonly [Point, number][] = [
    [{ x: 0, y: 1 }, 0],
    [{ x: 1, y: 0 }, 1],
    [{ x: 0, y: -1 }, 2],
    [{ x: -1, y: 0 }, 3],
  ];
  const open = ways.filter(([s]) => b.ground(x + s.x, y + s.y) === 'floor');
  return open.length > 0 ? b.random.pick(open)[1] : null;
}

/** Runes, cracks and carvings on the walls, and bones in the dead ends and round the hero. */
function dress(b: LevelBuilder, hero: Point): void {
  const taken = new Set<number>();
  const walls: Point[] = [];
  for (let y = 1; y < b.height - 1; y++) for (let x = 1; x < b.width - 1; x++) if (b.ground(x, y) === 'wall' && facing(b, x, y) !== null) walls.push({ x, y });
  const onWalls = (ids: readonly string[], count: number): void => {
    for (let n = count, tries = 0; n > 0 && tries < count * 10; tries++) {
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

  // Bones: one by the hero, the rest in dead ends, where the unlucky were cornered.
  const near = SIDES.map((s) => ({ x: hero.x + s.x * 2, y: hero.y + s.y * 2 })).find((p) => b.ground(p.x, p.y) === 'floor');
  if (near) b.feature('bone-pile', near.x, near.y, false);
  const ends = b.random.shuffle(
    b.walkable().filter((p) => b.ground(p.x, p.y) === 'floor' && SIDES.filter((s) => b.ground(p.x + s.x, p.y + s.y) !== 'wall').length === 1),
  );
  const used = new Set([...b.features, ...b.items].map((p) => p.y * b.width + p.x));
  let bones = between(b.random, TUNING.bonePiles);
  for (const p of ends) {
    if (bones <= 0) break;
    if (used.has(p.y * b.width + p.x)) continue;
    b.feature('bone-pile', p.x, p.y, false);
    bones--;
  }
  for (; bones > 0; bones--) {
    const spot = b.freeSquare([b.start], 6);
    if (spot) b.feature('bone-pile', spot.x, spot.y, false);
  }
}
