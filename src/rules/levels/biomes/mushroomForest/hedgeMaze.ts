import type { SeededRandom } from '../../../../core/random';
import type { Point } from '../../../grid';
import type { Rect } from '../../level';

/**
 * The mushroom hedge maze: a grid maze like the Maze's on level 19, but its
 * cells are 1 or 2 squares across, so its passages are 1 or 2 wide, and its
 * walls are giant mushrooms standing on the forest floor, not stone.
 *
 * Cells sit in columns and rows of their own widths, with a one-square wall
 * line between each. The outermost lines, and any edge cell left out, stay
 * rock: the rock band round the level. Cells left out bite into the maze, so
 * its edge is not a straight line.
 */

const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** What a maze square turned out to be. */
export type MazeSquare = 'passage' | 'clearing' | 'hedge' | 'rock';

export interface Clearing {
  /** The block of cells it fills: first column and row, and how many of each. */
  readonly cells: Rect;
  /** Its floor squares, hedge squares inside it opened up. */
  readonly squares: Point[];
  readonly centre: Point;
  kind: string;
}

export class HedgeMaze {
  readonly columns: number;
  readonly rows: number;
  /** Where each column of cells starts, and how wide it is. */
  readonly cx: number[] = [];
  readonly cw: number[] = [];
  readonly cy: number[] = [];
  readonly ch: number[] = [];
  /** The rectangle the maze takes, its rock border lines included. */
  readonly area: Rect;
  readonly clearings: Clearing[] = [];
  readonly #r: SeededRandom;
  readonly #inside: boolean[];
  /** Whether the wall east of, and south of, each cell is open. */
  readonly #east: boolean[];
  readonly #south: boolean[];
  /** Whether the corner south-east of each cell is open: only inside a clearing. */
  readonly #corner: boolean[];
  /** Which clearing each cell belongs to, or -1. */
  readonly #clearingOf: number[];

  /** Lay out the columns and rows of cells in the area. Leftover squares go to the rock band on the far sides. */
  constructor(random: SeededRandom, area: Rect, wideShare: number) {
    this.#r = random;
    const lay = (from: number, size: number, starts: number[], widths: number[]): number => {
      let at = from + 1;
      const end = from + size - 1;
      while (true) {
        const wide = random.chance(wideShare) ? 2 : 1;
        if (at + wide < end + 1 && at + wide <= end) {
          starts.push(at);
          widths.push(wide);
          at += wide + 1;
        } else if (at + 1 <= end) {
          starts.push(at);
          widths.push(1);
          at += 2;
        } else break;
      }
      return at - from;
    };
    const width = lay(area.x, area.width, this.cx, this.cw);
    const height = lay(area.y, area.height, this.cy, this.ch);
    this.area = { x: area.x, y: area.y, width, height };
    this.columns = this.cx.length;
    this.rows = this.cy.length;
    const n = this.columns * this.rows;
    this.#inside = new Array<boolean>(n).fill(true);
    this.#east = new Array<boolean>(n).fill(false);
    this.#south = new Array<boolean>(n).fill(false);
    this.#corner = new Array<boolean>(n).fill(false);
    this.#clearingOf = new Array<number>(n).fill(-1);
  }

  #k(i: number, j: number): number {
    return j * this.columns + i;
  }

  inGrid(i: number, j: number): boolean {
    return i >= 0 && j >= 0 && i < this.columns && j < this.rows;
  }

  isInside(i: number, j: number): boolean {
    return this.inGrid(i, j) && (this.#inside[this.#k(i, j)] ?? false);
  }

  /** The squares of a cell. */
  cellRect(i: number, j: number): Rect {
    return { x: this.cx[i] ?? 0, y: this.cy[j] ?? 0, width: this.cw[i] ?? 1, height: this.ch[j] ?? 1 };
  }

  /** A square in the middle of a cell. */
  centreOf(i: number, j: number): Point {
    const r = this.cellRect(i, j);
    return { x: r.x + Math.floor((r.width - 1) / 2), y: r.y + Math.floor((r.height - 1) / 2) };
  }

  /** Leave some cells of the outer ring out, in short runs, so the rock bites into the maze. */
  bite(share: number, runs: readonly number[]): void {
    const r = this.#r;
    const ring: Point[] = [];
    for (let i = 0; i < this.columns; i++) ring.push({ x: i, y: 0 });
    for (let j = 1; j < this.rows; j++) ring.push({ x: this.columns - 1, y: j });
    for (let i = this.columns - 2; i >= 0; i--) ring.push({ x: i, y: this.rows - 1 });
    for (let j = this.rows - 2; j > 0; j--) ring.push({ x: 0, y: j });
    let left = Math.round(ring.length * share);
    for (let tries = 0; left > 0 && tries < 50; tries++) {
      const start = r.int(0, ring.length - 1);
      const length = r.int(runs[0] ?? 1, runs[1] ?? runs[0] ?? 2);
      for (let s = 0; s < length && left > 0; s++) {
        const c = ring[(start + s) % ring.length];
        if (!c) continue;
        this.#inside[this.#k(c.x, c.y)] = false;
        left--;
      }
      // A second bite, one cell deeper, now and then.
      const deep = ring[(start + Math.floor(length / 2)) % ring.length];
      if (deep && r.chance(0.35)) {
        const i = deep.x === 0 ? 1 : deep.x === this.columns - 1 ? this.columns - 2 : deep.x;
        const j = deep.y === 0 ? 1 : deep.y === this.rows - 1 ? this.rows - 2 : deep.y;
        if (this.inGrid(i, j)) this.#inside[this.#k(i, j)] = false;
      }
    }
  }

  /** A perfect maze over the cells left in, by the recursive backtracker: long winding runs. Cells it cannot reach are left out. */
  carve(): void {
    const r = this.#r;
    const seen = new Set<number>();
    let first: Point | null = null;
    const mid = { x: Math.floor(this.columns / 2), y: Math.floor(this.rows / 2) };
    for (let d = 0; d < Math.max(this.columns, this.rows) && !first; d++) {
      for (let j = mid.y - d; j <= mid.y + d && !first; j++) for (let i = mid.x - d; i <= mid.x + d && !first; i++) if (this.isInside(i, j)) first = { x: i, y: j };
    }
    if (!first) return;
    const stack: Point[] = [first];
    seen.add(this.#k(first.x, first.y));
    while (stack.length > 0) {
      const cell = stack[stack.length - 1];
      if (!cell) break;
      const ways = SIDES.filter((s) => this.isInside(cell.x + s.x, cell.y + s.y) && !seen.has(this.#k(cell.x + s.x, cell.y + s.y)));
      if (ways.length === 0) {
        stack.pop();
        continue;
      }
      const side = r.pick(ways);
      this.#setOpen(cell.x, cell.y, side, true);
      const next = { x: cell.x + side.x, y: cell.y + side.y };
      seen.add(this.#k(next.x, next.y));
      stack.push(next);
    }
    for (let k = 0; k < this.#inside.length; k++) if (!seen.has(k)) this.#inside[k] = false;
  }

  #setOpen(i: number, j: number, side: Point, open: boolean): void {
    if (side.x === 1) this.#east[this.#k(i, j)] = open;
    else if (side.x === -1) this.#east[this.#k(i - 1, j)] = open;
    else if (side.y === 1) this.#south[this.#k(i, j)] = open;
    else this.#south[this.#k(i, j - 1)] = open;
  }

  isOpen(i: number, j: number, side: Point): boolean {
    if (!this.isInside(i, j) || !this.isInside(i + side.x, j + side.y)) return false;
    if (side.x === 1) return this.#east[this.#k(i, j)] ?? false;
    if (side.x === -1) return this.#east[this.#k(i - 1, j)] ?? false;
    if (side.y === 1) return this.#south[this.#k(i, j)] ?? false;
    return this.#south[this.#k(i, j - 1)] ?? false;
  }

  /** How many ways out a cell has. */
  ways(i: number, j: number): number {
    return SIDES.filter((s) => this.isOpen(i, j, s)).length;
  }

  /** Cells with one way out, outside the clearings. */
  deadEnds(): Point[] {
    const ends: Point[] = [];
    for (let j = 0; j < this.rows; j++) for (let i = 0; i < this.columns; i++) if (this.isInside(i, j) && this.#clearingOf[this.#k(i, j)] === -1 && this.ways(i, j) === 1) ends.push({ x: i, y: j });
    return ends;
  }

  /** Open up a share of the dead ends into a neighbour, so the maze is braided: it loops, and fewer ways stop short. */
  braid(share: number): number {
    const r = this.#r;
    let opened = 0;
    for (const c of r.shuffle(this.deadEnds())) {
      if (this.ways(c.x, c.y) !== 1 || !r.chance(share)) continue;
      const shut = SIDES.filter((s) => this.isInside(c.x + s.x, c.y + s.y) && !this.isOpen(c.x, c.y, s));
      if (shut.length === 0) continue;
      const toEnd = shut.filter((s) => this.ways(c.x + s.x, c.y + s.y) === 1);
      this.#setOpen(c.x, c.y, r.pick(toEnd.length > 0 ? toEnd : shut), true);
      opened++;
    }
    return opened;
  }

  /** Knock through some more hedges between cells, for loops. */
  loops(count: number): number {
    const r = this.#r;
    let made = 0;
    for (let tries = 0; made < count && tries < count * 30; tries++) {
      const i = r.int(0, this.columns - 1);
      const j = r.int(0, this.rows - 1);
      if (!this.isInside(i, j)) continue;
      const shut = SIDES.filter((s) => this.isInside(i + s.x, j + s.y) && !this.isOpen(i, j, s));
      if (shut.length === 0) continue;
      this.#setOpen(i, j, r.pick(shut), true);
      made++;
    }
    return made;
  }

  /** How many squares a block of cells spans. */
  span(i: number, j: number, across: number, down: number): { width: number; height: number } {
    const last = (starts: number[], widths: number[], at: number): number => (starts[at] ?? 0) + (widths[at] ?? 1);
    return {
      width: last(this.cx, this.cw, i + across - 1) - (this.cx[i] ?? 0),
      height: last(this.cy, this.ch, j + down - 1) - (this.cy[j] ?? 0),
    };
  }

  /**
   * A clearing: a block of cells with every hedge inside it gone. It keeps
   * the ways in it already had. The block is tried near the centre when
   * `central` is set, otherwise anywhere, at least one cell from another
   * clearing. Returns null when none fits.
   */
  clearing(across: number, down: number, kind: string, central: boolean): Clearing | null {
    const r = this.#r;
    for (let tries = 0; tries < 80; tries++) {
      const i = central ? Math.floor((this.columns - across) / 2) + r.int(-2, 2) : r.int(1, this.columns - across - 1);
      const j = central ? Math.floor((this.rows - down) / 2) + r.int(-1, 1) : r.int(1, this.rows - down - 1);
      if (!this.#free(i, j, across, down)) continue;
      const index = this.clearings.length;
      for (let jj = j; jj < j + down; jj++) {
        for (let ii = i; ii < i + across; ii++) {
          this.#clearingOf[this.#k(ii, jj)] = index;
          if (ii < i + across - 1) this.#east[this.#k(ii, jj)] = true;
          if (jj < j + down - 1) this.#south[this.#k(ii, jj)] = true;
          if (ii < i + across - 1 && jj < j + down - 1) this.#corner[this.#k(ii, jj)] = true;
        }
      }
      const { width, height } = this.span(i, j, across, down);
      const x = this.cx[i] ?? 0;
      const y = this.cy[j] ?? 0;
      const squares: Point[] = [];
      for (let yy = y; yy < y + height; yy++) for (let xx = x; xx < x + width; xx++) squares.push({ x: xx, y: yy });
      const made: Clearing = { cells: { x: i, y: j, width: across, height: down }, squares, centre: { x: x + Math.floor(width / 2), y: y + Math.floor(height / 2) }, kind };
      this.clearings.push(made);
      return made;
    }
    return null;
  }

  /** Whether a block of cells is all in the maze, clear of other clearings by one cell. */
  #free(i: number, j: number, across: number, down: number): boolean {
    if (i < 0 || j < 0 || i + across > this.columns || j + down > this.rows) return false;
    for (let jj = j; jj < j + down; jj++) for (let ii = i; ii < i + across; ii++) if (!this.isInside(ii, jj)) return false;
    for (let jj = j - 1; jj <= j + down; jj++) for (let ii = i - 1; ii <= i + across; ii++) if (this.inGrid(ii, jj) && this.#clearingOf[this.#k(ii, jj)] !== -1) return false;
    return true;
  }

  /** Which clearing a cell is in, or -1. */
  clearingAt(i: number, j: number): number {
    return this.inGrid(i, j) ? (this.#clearingOf[this.#k(i, j)] ?? -1) : -1;
  }

  /** What every square of the maze's area is. Keyed by y * width + x of the level. */
  squares(levelWidth: number): Map<number, MazeSquare> {
    const out = new Map<number, MazeSquare>();
    const put = (x: number, y: number, what: MazeSquare): void => {
      out.set(y * levelWidth + x, what);
    };
    for (let j = 0; j < this.rows; j++) {
      for (let i = 0; i < this.columns; i++) {
        const rect = this.cellRect(i, j);
        const here = this.isInside(i, j);
        const inClearing = this.clearingAt(i, j) !== -1;
        for (let y = rect.y; y < rect.y + rect.height; y++) for (let x = rect.x; x < rect.x + rect.width; x++) put(x, y, here ? (inClearing ? 'clearing' : 'passage') : 'rock');
        // The hedge east of the cell, the hedge south of it, and the corner between.
        const ex = rect.x + rect.width;
        const sy = rect.y + rect.height;
        const east = here && this.isInside(i + 1, j);
        const south = here && this.isInside(i, j + 1);
        const sameEast = inClearing && this.clearingAt(i + 1, j) === this.clearingAt(i, j);
        const sameSouth = inClearing && this.clearingAt(i, j + 1) === this.clearingAt(i, j);
        for (let y = rect.y; y < rect.y + rect.height; y++) put(ex, y, !east ? 'rock' : this.isOpen(i, j, SIDES[0]!) ? (sameEast ? 'clearing' : 'passage') : 'hedge');
        for (let x = rect.x; x < rect.x + rect.width; x++) put(x, sy, !south ? 'rock' : this.isOpen(i, j, SIDES[2]!) ? (sameSouth ? 'clearing' : 'passage') : 'hedge');
        const four = here && this.isInside(i + 1, j) && this.isInside(i, j + 1) && this.isInside(i + 1, j + 1);
        put(ex, sy, !four ? 'rock' : this.#corner[this.#k(i, j)] ? 'clearing' : 'hedge');
      }
    }
    return out;
  }
}
