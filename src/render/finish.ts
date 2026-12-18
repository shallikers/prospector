import lookLab from '../data/lookLab.json';
import type { Point } from '../rules/grid';
import type { TileMap } from '../rules/tileMap';

/** How a place was made: built from masonry, like a room, or dug out of the rock. */
export type Made = 'built' | 'dug';

/** One area of a level's finish, as written in a level's data file. */
export interface FinishArea {
  readonly from: readonly number[];
  readonly to: readonly number[];
  readonly made: string;
  readonly condition: string;
}

/** A square's finish: how it was made, and how rough or damaged it is, from 0 to 1. */
export interface Finish {
  readonly made: Made;
  readonly amount: number;
}

const CONDITIONS: Readonly<Record<Made, Readonly<Record<string, number>>>> = { built: lookLab.finish.built, dug: lookLab.finish.dug };
const BUILT: Finish = { made: 'built', amount: 0 };
const ROCK_KINDS = new Set(['rock', 'wall']);

/**
 * How every open square of a level was made. Rooms are built and pristine
 * unless an area says otherwise; corridors are dug and rough. Solid squares
 * take the finish of the open squares around them, so the rock beside a dug
 * corridor is dug too.
 */
export class FinishMap {
  readonly #map: TileMap;
  readonly #open: Finish[];
  /**
   * Answers worked out once a square, on first asking: the drawing asks about the same square many thousands of
   * times. -1 is not yet known.
   */
  readonly #dugRock: Int8Array;
  readonly #builtRock: Int8Array;
  readonly #amount: Float32Array;

  constructor(map: TileMap, areas: readonly FinishArea[] = []) {
    this.#map = map;
    this.#dugRock = new Int8Array(map.width * map.height).fill(-1);
    this.#builtRock = new Int8Array(map.width * map.height).fill(-1);
    this.#amount = new Float32Array(map.width * map.height).fill(-1);
    const rough = CONDITIONS.dug.rough ?? 0.75;
    this.#open = [];
    for (const [, tile] of map.each()) {
      this.#open.push(tile.kind === 'corridor' ? { made: 'dug', amount: rough } : BUILT);
    }
    const covered = new Set<number>();
    for (const area of areas) {
      const made: Made = area.made === 'dug' ? 'dug' : 'built';
      const amount = CONDITIONS[made][area.condition];
      if (amount === undefined) throw new Error(`Unknown ${made} condition "${area.condition}"`);
      const [x0 = 0, y0 = 0] = area.from;
      const [x1 = x0, y1 = y0] = area.to;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (!map.inBounds({ x, y }) || ROCK_KINDS.has(map.at({ x, y }).kind)) continue;
          this.#open[y * map.width + x] = { made, amount };
          covered.add(y * map.width + x);
        }
      }
    }
    // A pillar no area covers takes the finish of the place it stands in: the roughest dug square beside it, or built.
    for (const [point, tile] of map.each()) {
      const index = point.y * map.width + point.x;
      if (tile.kind !== 'pillar' || covered.has(index)) continue;
      const dug = this.#around(point)
        .filter((p) => map.inBounds(p) && map.at(p).kind !== 'pillar')
        .map((p) => this.#open[p.y * map.width + p.x] ?? BUILT)
        .filter((f) => f.made === 'dug')
        .sort((a, b) => b.amount - a.amount)[0];
      this.#open[index] = dug ?? BUILT;
    }
  }

  /** An open square's own finish. A solid square, or one off the map, is built. */
  ownAt(point: Point): Finish {
    if (!this.#map.inBounds(point) || ROCK_KINDS.has(this.#map.at(point).kind)) return BUILT;
    return this.#open[point.y * this.#map.width + point.x] ?? BUILT;
  }

  /**
   * How damaged a built square is, from 0 to 1. A wall square takes the most of the built floor beside it, so
   * a room's walls are as broken as its floor.
   */
  damageAt(point: Point): number {
    if (!this.#map.inBounds(point)) return 0;
    if (!ROCK_KINDS.has(this.#map.at(point).kind)) {
      const own = this.ownAt(point);
      return own.made === 'built' ? own.amount : 0;
    }
    let most = 0;
    for (const p of this.#around(point)) {
      if (!this.#map.inBounds(p) || ROCK_KINDS.has(this.#map.at(p).kind)) continue;
      const near = this.ownAt(p);
      if (near.made === 'built') most = Math.max(most, near.amount);
    }
    return most;
  }

  /** Whether a square is open floor that was dug. */
  isDugFloor(point: Point): boolean {
    return this.ownAt(point).made === 'dug';
  }

  /** Whether a square of rock lines a dug place: rock, not a room wall, with dug floor beside or across a corner. */
  isDugRock(point: Point): boolean {
    if (this.#map.at(point).kind !== 'rock') return false;
    if (!this.#map.inBounds(point)) return this.#around(point).some((p) => this.isDugFloor(p));
    const index = point.y * this.#map.width + point.x;
    const known = this.#dugRock[index] ?? -1;
    if (known >= 0) return known === 1;
    const answer = this.#around(point).some((p) => this.isDugFloor(p));
    this.#dugRock[index] = answer ? 1 : 0;
    return answer;
  }

  /** Whether a square of rock lines a built place and no dug one, so it is drawn as masonry. */
  isBuiltRock(point: Point): boolean {
    if (this.#map.at(point).kind !== 'rock' || this.isDugRock(point)) return false;
    const ask = (): boolean => this.#around(point).some((p) => !ROCK_KINDS.has(this.#map.at(p).kind) && this.#map.at(p).kind !== 'door');
    if (!this.#map.inBounds(point)) return ask();
    const index = point.y * this.#map.width + point.x;
    const known = this.#builtRock[index] ?? -1;
    if (known >= 0) return known === 1;
    const answer = ask();
    this.#builtRock[index] = answer ? 1 : 0;
    return answer;
  }

  /**
   * How rough the rock or floor is at a point, from 0 to 1, blended smoothly
   * between square centres, so roughness never steps at a square's edge. A
   * solid square takes the most of the dug squares around it.
   */
  amountAt(x: number, z: number): number {
    const x0 = Math.floor(x);
    const z0 = Math.floor(z);
    const fx = x - x0;
    const fz = z - z0;
    const at = (cx: number, cz: number): number => this.#squareAmount({ x: cx, y: cz });
    const top = at(x0, z0) * (1 - fx) + at(x0 + 1, z0) * fx;
    const bottom = at(x0, z0 + 1) * (1 - fx) + at(x0 + 1, z0 + 1) * fx;
    return top * (1 - fz) + bottom * fz;
  }

  #squareAmount(point: Point): number {
    if (!this.#map.inBounds(point)) return this.#workOutAmount(point);
    const index = point.y * this.#map.width + point.x;
    const known = this.#amount[index] ?? -1;
    if (known >= 0) return known;
    const answer = this.#workOutAmount(point);
    this.#amount[index] = answer;
    return answer;
  }

  #workOutAmount(point: Point): number {
    const own = this.ownAt(point);
    if (own.made === 'dug') return own.amount;
    if (!ROCK_KINDS.has(this.#map.at(point).kind)) return 0;
    let most = 0;
    for (const p of this.#around(point)) {
      const near = this.ownAt(p);
      if (near.made === 'dug') most = Math.max(most, near.amount);
    }
    return most;
  }

  #around(point: Point): Point[] {
    const points: Point[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) if (dx !== 0 || dy !== 0) points.push({ x: point.x + dx, y: point.y + dy });
    }
    return points;
  }
}
