import type { Motion } from '../play/motion';
import type { Game } from '../rules/game/game';
import type { Level } from '../rules/game/level';
import type { Point } from '../rules/grid';
import type { MapKind } from './store';

/** Something extra to mark on the map: the square under the pointer, or the target being chosen. */
export interface Marks {
  readonly hover?: Point | null;
  readonly target?: Point | null;
  /** The square the view follows instead of the prospector, such as the look cursor. */
  readonly focus?: Point | null;
}

/**
 * What the rest of the game needs from a map view, whichever way it draws:
 * the classic flat tiles or the 3D board. Play, the console, taps and the
 * floating words only use these, so neither view knows about the other.
 */
export interface MapView {
  /** The surface the pointer works on, and the box words are kept inside. */
  readonly canvas: HTMLCanvasElement;
  /** About how many CSS pixels a square takes on screen, for sizing words and flashes. */
  readonly tileSize: number;
  /** Creatures drawn as pictures, or as their Hack letters. */
  pictures: boolean;
  /** The map square under a point on the page, or null if off the level. */
  squareAt(clientX: number, clientY: number, level: Level): Point | null;
  /** Where a square's centre is on the page once the view has settled. */
  pageOf(at: Point): { x: number; y: number };
  /** Move the view by a drag of this many CSS pixels. */
  pan(dx: number, dy: number): void;
  /** Zoom in (more than 1) or out (less than 1). */
  zoom(by: number): void;
  /** Play a turn's motion over the next draws. */
  slide(motion: Motion, ms: number): void;
  draw(game: Game, marks?: Marks): void;
  /** Play a melee lunge by who, from one square towards another, in the view itself. Returns false if the view leaves it to the floating badges. */
  lunge?(who: string, from: Point, to: Point, delayMs: number, ms: number): boolean;
  /** Play a killed creature vanishing in the view itself. Returns false if the view leaves it to the floating badges. */
  vanish?(at: Point, kind: string, letter: string, ms: number): boolean;
  /** Stop drawing and let go of what the view holds. */
  dispose?(): void;
}

/** Whether the player's device asks for less motion. Both views then skip lunges and spins. */
export function reducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A 3D view is made by a function loaded only when the player chooses it, so the classic view never downloads the 3D library. */
export type MakeView = (host: HTMLElement) => MapView;

/**
 * The map view in use: the classic tiles, or the 3D board laid over the same
 * box. The classic canvas always stays on top and takes the pointer; while
 * the 3D board shows, it is left clear, so the board shows through it.
 */
export class MapSwitch implements MapView {
  readonly #flat: MapView & { clear(): void };
  readonly #host: HTMLElement;
  readonly #load: () => Promise<MakeView>;
  #deep: MapView | null = null;
  #kind: MapKind = 'classic';
  #pictures = true;
  /** Counts each choice, so a slow load that is no longer wanted is dropped. */
  #asked = 0;

  constructor(flat: MapView & { clear(): void }, host: HTMLElement, load: () => Promise<MakeView>) {
    this.#flat = flat;
    this.#host = host;
    this.#load = load;
  }

  get canvas(): HTMLCanvasElement {
    return this.#flat.canvas;
  }

  get #view(): MapView {
    return this.#deep ?? this.#flat;
  }

  get tileSize(): number {
    return this.#view.tileSize;
  }

  get pictures(): boolean {
    return this.#pictures;
  }

  set pictures(on: boolean) {
    this.#pictures = on;
    this.#flat.pictures = on;
    if (this.#deep) this.#deep.pictures = on;
  }

  /**
   * Show the classic view or the 3D board. The 3D code is loaded the first
   * time it is chosen. If it cannot start, as on a device with no WebGL, the
   * classic view stays and failed() says why.
   */
  async use(kind: MapKind, redraw: () => void, failed: (why: string) => void): Promise<void> {
    const asked = ++this.#asked;
    this.#kind = kind;
    if (kind === 'classic') {
      this.#deep?.dispose?.();
      this.#deep = null;
      redraw();
      return;
    }
    if (this.#deep) return;
    let make: MakeView;
    try {
      make = await this.#load();
    } catch {
      if (asked === this.#asked) {
        this.#kind = 'classic';
        failed('download');
      }
      return;
    }
    if (asked !== this.#asked || this.#kind !== '3d') return;
    try {
      const deep = make(this.#host);
      deep.pictures = this.#pictures;
      this.#deep = deep;
      this.#flat.clear();
    } catch {
      this.#kind = 'classic';
      failed('device');
    }
    redraw();
  }

  squareAt(clientX: number, clientY: number, level: Level): Point | null {
    return this.#view.squareAt(clientX, clientY, level);
  }

  pageOf(at: Point): { x: number; y: number } {
    return this.#view.pageOf(at);
  }

  pan(dx: number, dy: number): void {
    this.#view.pan(dx, dy);
  }

  zoom(by: number): void {
    this.#view.zoom(by);
  }

  slide(motion: Motion, ms: number): void {
    this.#view.slide(motion, ms);
  }

  draw(game: Game, marks: Marks = {}): void {
    this.#view.draw(game, marks);
  }

  lunge(who: string, from: Point, to: Point, delayMs: number, ms: number): boolean {
    return this.#view.lunge?.(who, from, to, delayMs, ms) ?? false;
  }

  vanish(at: Point, kind: string, letter: string, ms: number): boolean {
    return this.#view.vanish?.(at, kind, letter, ms) ?? false;
  }
}
