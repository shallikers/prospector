import { distance, key, type Point } from './grid';
import { shadowcast } from './shadowcast';
import { isOpaque, type TileMap } from './tileMap';

/** How the prospector knows a square: never seen, seen before and remembered, or in view now. */
export type Knowledge = 'unseen' | 'remembered' | 'visible';

/** Sight is never worked out further than this, however large a lit room is. */
const SIGHT_LIMIT = 60;

/**
 * What the prospector can see, and what they remember.
 *
 * A square is in view when it is in line of sight and either lit or inside
 * the lantern's reach. Every square once in view is remembered.
 */
export class Sight {
  readonly #map: TileMap;
  #visible = new Set<string>();
  readonly #remembered = new Set<string>();

  constructor(map: TileMap) {
    this.#map = map;
  }

  /**
   * Look again from where the viewer stands.
   * @param lanternRadius How far the lantern lights, in squares.
   */
  update(viewer: Point, lanternRadius: number): void {
    const inLine = shadowcast(viewer, (point) => isOpaque(this.#map.at(point).kind), SIGHT_LIMIT);
    const visible = new Set<string>();
    for (const square of inLine) {
      const [x = 0, y = 0] = square.split(',').map(Number);
      const point = { x, y };
      if (!this.#map.inBounds(point)) continue;
      if (this.#map.at(point).lit || distance(viewer, point) <= lanternRadius + 0.5) visible.add(square);
    }
    this.#visible = visible;
    for (const square of visible) this.#remembered.add(square);
  }

  knowledge(point: Point): Knowledge {
    const square = key(point);
    if (this.#visible.has(square)) return 'visible';
    if (this.#remembered.has(square)) return 'remembered';
    return 'unseen';
  }

  canSee(point: Point): boolean {
    return this.#visible.has(key(point));
  }

  /** Whether the square has ever been seen. */
  knows(point: Point): boolean {
    return this.#remembered.has(key(point));
  }
}
