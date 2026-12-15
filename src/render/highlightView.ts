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

  constructor() {
    this.object.add(this.#reach, this.#target);
    this.object.renderOrder = 3;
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
      mark.position.set(point.x, 0.012, point.y);
      mark.renderOrder = 3;
      group.add(mark);
    }
  }
}
