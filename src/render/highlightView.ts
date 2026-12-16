import { Group, Mesh, MeshBasicMaterial, type BufferGeometry } from 'three';
import type { Point } from '../rules/grid';
import { squareOutline } from './models/features';

/**
 * Highlights drawn on the floor: the squares the prospector can reach in one
 * step, and the square under the pointer with the walk to it.
 */
export class HighlightView {
  readonly object = new Group();
  readonly #outline: BufferGeometry = squareOutline(0.05, 0.9);
  readonly #dot: BufferGeometry = squareOutline(0.09, 0.22);
  readonly #reachMaterial = new MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false });
  readonly #targetMaterial = new MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false });
  readonly #pathMaterial = new MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false });
  readonly #reach = new Group();
  readonly #target = new Group();
  #ground: (x: number, z: number) => number = () => 0;

  constructor() {
    this.object.add(this.#reach, this.#target);
    this.object.renderOrder = 3;
  }

  /** The height of the floor at a point, so the marks sit on the bumps of a dug floor rather than under them. */
  setGround(ground: (x: number, z: number) => number): void {
    this.#ground = ground;
  }

  setColour(colour: string): void {
    for (const material of [this.#reachMaterial, this.#targetMaterial, this.#pathMaterial]) material.color.set(colour);
  }

  showReach(squares: readonly Point[]): void {
    this.#fill(this.#reach, squares.map((point) => [point, this.#outline, this.#reachMaterial] as const));
  }

  /** Show the target square, and dots along the walk to it. */
  showTarget(target: Point | null, path: readonly Point[]): void {
    if (!target) {
      this.#fill(this.#target, []);
      return;
    }
    const dots = path.slice(0, -1).map((point) => [point, this.#dot, this.#pathMaterial] as const);
    this.#fill(this.#target, [...dots, [target, this.#outline, this.#targetMaterial] as const]);
  }

  #fill(group: Group, marks: readonly (readonly [Point, BufferGeometry, MeshBasicMaterial])[]): void {
    group.clear();
    for (const [point, geometry, material] of marks) {
      const mark = new Mesh(geometry, material);
      mark.position.set(point.x, this.#highest(point) + 0.012, point.y);
      mark.renderOrder = 3;
      group.add(mark);
    }
  }

  /** The highest the floor rises within a square, so a flat mark is never hidden by a bump. */
  #highest(point: Point): number {
    let top = 0;
    for (let i = 0; i <= 4; i++) {
      for (let j = 0; j <= 4; j++) top = Math.max(top, this.#ground(point.x - 0.5 + i / 4, point.y - 0.5 + j / 4));
    }
    return top;
  }
}
