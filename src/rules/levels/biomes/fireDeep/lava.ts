import type { Point } from '../../../grid';
import type { LevelBuilder, Rect } from '../../level';
import { SIDES, type Space, type Spaces } from './carve';

/**
 * Lava tools for the Fire Deep: rivers of lava that flow across the level
 * from one edge to another, the crossings over them (black rock bridges and
 * stepping stones), and which bank of the lava each square lies on.
 */

/** A point on a river's middle line, in squares, not rounded. */
export interface Flow {
  readonly x: number;
  readonly y: number;
}

export interface RiverTuning {
  /** How fast the river's heading can swing, in turns of a circle per step. */
  readonly wiggle: number;
  /** How strongly the river is pulled back to its main heading. */
  readonly pull: number;
  /** The least and most half-width of the river, in squares. */
  readonly radius: readonly number[];
}

/**
 * The middle line of a river from one edge of the map to another. It
 * starts just off the map at `from`, heads along `heading` (in radians:
 * 0 east, a half-turn of pi south), and meanders until it leaves the map.
 * `keep` holds it inside a band, so it does not hug the side edges.
 */
export function riverLine(b: LevelBuilder, from: Flow, heading: number, t: RiverTuning, keep: Rect): Flow[] {
  const line: Flow[] = [];
  let x = from.x;
  let y = from.y;
  let h = heading;
  let turn = 0;
  for (let step = 0; step < 2000; step++) {
    line.push({ x, y });
    turn = turn * 0.85 + (b.random.next() - 0.5) * t.wiggle;
    h += turn + (heading - h) * t.pull;
    // Steer back into the band.
    const ax = Math.cos(heading);
    const ay = Math.sin(heading);
    if (Math.abs(ax) < 0.5) {
      if (x < keep.x) h += (ay > 0 ? -1 : 1) * 0.15;
      if (x > keep.x + keep.width) h += (ay > 0 ? 1 : -1) * 0.15;
    } else {
      if (y < keep.y) h += (ax > 0 ? 1 : -1) * 0.15;
      if (y > keep.y + keep.height) h += (ax > 0 ? -1 : 1) * 0.15;
    }
    x += Math.cos(h) * 0.5;
    y += Math.sin(h) * 0.5;
    if (x < -2 || y < -2 || x > b.width + 1 || y > b.height + 1) break;
  }
  return line;
}

/**
 * Paint a river along its line: lava in a band whose half-width swells and
 * narrows between the tuning's least and most. Lava may touch the map's
 * edge, as nobody walks on it. Returns the half-width at each point.
 */
export function paintRiver(b: LevelBuilder, line: readonly Flow[], radius: readonly number[]): number[] {
  const [low = 1.5, high = low] = radius;
  const phase = b.random.next() * Math.PI * 2;
  const speed = 0.05 + b.random.next() * 0.05;
  const widths: number[] = [];
  for (let i = 0; i < line.length; i++) {
    const p = line[i] as Flow;
    const r = low + (high - low) * (0.5 + 0.5 * Math.sin(i * speed + phase));
    widths.push(r);
    const reach = Math.ceil(r);
    for (let y = Math.floor(p.y) - reach; y <= Math.ceil(p.y) + reach; y++) {
      for (let x = Math.floor(p.x) - reach; x <= Math.ceil(p.x) + reach; x++) {
        if (!b.inside(x, y) || Math.hypot(x - p.x, y - p.y) > r) continue;
        const g = b.ground(x, y);
        if (g === 'rock' || g === 'floor' || g === 'corridor') b.set(x, y, 'lava', 'natural', false);
      }
    }
  }
  return widths;
}

/**
 * Which bank each square lies on: the level split into parts by lava,
 * square by square along the sides. Bridges join the parts on either
 * side of them, so a bridged lake is one part. Stepping stones are left
 * out, as they only touch corner to corner; their banks are joined by hand.
 */
export class Banks {
  readonly #label: Int32Array;
  readonly #parent: number[] = [];
  readonly #b: LevelBuilder;

  constructor(b: LevelBuilder, skip: ReadonlySet<number> = new Set()) {
    this.#b = b;
    this.#label = new Int32Array(b.width * b.height).fill(-1);
    const w = b.width;
    for (let y = 1; y < b.height - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const k = y * w + x;
        if (this.#label[k] !== -1 || b.ground(x, y) === 'lava' || skip.has(k)) continue;
        const id = this.#parent.length;
        this.#parent.push(id);
        this.#label[k] = id;
        const queue = [k];
        for (let i = 0; i < queue.length; i++) {
          const here = queue[i] ?? 0;
          const hx = here % w;
          const hy = Math.floor(here / w);
          for (const s of SIDES) {
            const nx = hx + s.x;
            const ny = hy + s.y;
            const n = ny * w + nx;
            if (!b.interior(nx, ny) || this.#label[n] !== -1 || b.ground(nx, ny) === 'lava' || skip.has(n)) continue;
            this.#label[n] = id;
            queue.push(n);
          }
        }
      }
    }
  }

  /** The bank a square is on, or -1 for lava and the outer edge. */
  of(p: Point): number {
    const id = this.#label[p.y * this.#b.width + p.x] ?? -1;
    return id < 0 ? -1 : this.find(id);
  }

  find(id: number): number {
    let root = id;
    while ((this.#parent[root] ?? root) !== root) root = this.#parent[root] ?? root;
    this.#parent[id] = root;
    return root;
  }

  /** Join two banks, once a crossing links them. */
  join(p: number, q: number): void {
    if (p < 0 || q < 0) return;
    const a = this.find(p);
    const c = this.find(q);
    if (a !== c) this.#parent[a] = c;
  }

  /** The bank most of a chamber's open squares lie on. */
  ofSpace(spaces: Spaces, space: Space): number {
    const count = new Map<number, number>();
    for (const p of spaces.squares(space)) {
      const bank = this.of(p);
      if (bank >= 0) count.set(bank, (count.get(bank) ?? 0) + 1);
    }
    let best = -1;
    let most = 0;
    for (const [bank, n] of count) {
      if (n > most) {
        most = n;
        best = bank;
      }
    }
    return best;
  }
}

/** A straight run of lava with solid rock at both ends: where a crossing could go. */
export interface Run {
  /** The lava squares, from one bank to the other. */
  readonly lava: Point[];
  /** The rock square on each bank, just past the lava. */
  readonly near: Point;
  readonly far: Point;
  /** The step from near to far. */
  readonly step: Point;
}

/** Every straight run of lava, along or across, between two to `longest` squares long, with rock at both ends. */
export function lavaRuns(b: LevelBuilder, longest: number, margin: number): Run[] {
  const runs: Run[] = [];
  for (const step of [{ x: 1, y: 0 }, { x: 0, y: 1 }]) {
    for (let y = margin; y < b.height - margin; y++) {
      for (let x = margin; x < b.width - margin; x++) {
        // A run starts at rock with lava next along.
        if (b.ground(x, y) !== 'rock' || b.ground(x + step.x, y + step.y) !== 'lava') continue;
        const lava: Point[] = [];
        let p = { x: x + step.x, y: y + step.y };
        while (b.ground(p.x, p.y) === 'lava' && lava.length <= longest) {
          lava.push(p);
          p = { x: p.x + step.x, y: p.y + step.y };
        }
        if (lava.length < 2 || lava.length > longest || b.ground(p.x, p.y) !== 'rock') continue;
        if (p.x < margin || p.y < margin || p.x >= b.width - margin || p.y >= b.height - margin) continue;
        runs.push({ lava, near: { x, y }, far: p, step });
      }
    }
  }
  return runs;
}

/**
 * Stepping stones across a run: black rock stones that touch corner to
 * corner, zigzagging between the run and the row beside it. Returns the
 * stones, or null if the row beside it is not lava all the way.
 */
export function steppingStones(b: LevelBuilder, run: Run): Point[] | null {
  const across = { x: run.step.y, y: run.step.x };
  for (const sign of b.random.shuffle([1, -1])) {
    const stones: Point[] = run.lava.map((p, i) => (i % 2 === 1 ? { x: p.x + across.x * sign, y: p.y + across.y * sign } : p));
    if (stones.length < 3 || !stones.every((s) => b.ground(s.x, s.y) === 'lava')) continue;
    // The last stone must touch the far bank, side on or corner to corner.
    const last = stones[stones.length - 1] as Point;
    if (Math.max(Math.abs(last.x - run.far.x), Math.abs(last.y - run.far.y)) > 1) continue;
    for (const s of stones) b.set(s.x, s.y, 'floor', 'natural', true);
    return stones;
  }
  return null;
}
