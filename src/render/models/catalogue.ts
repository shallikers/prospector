import { Color, Mesh, MeshLambertMaterial, MeshPhongMaterial, type Material, type Object3D } from 'three';

/**
 * The catalogue of every model the game uses, so they can all be seen side
 * by side in the model gallery. Each file in the catalogue folder adds one
 * section, such as the Old Mine's monsters or the weapons, and is found
 * automatically: adding a section needs no change anywhere else.
 */

/** What kind of thing a model is. */
export type ModelCategory = 'creature' | 'weapon' | 'armour' | 'gem' | 'item' | 'scenery' | 'maze';

/** One model in the catalogue. */
export interface ModelEntry {
  /** A short id in lower case with hyphens, such as "giant-rat". */
  readonly id: string;
  /** Its name as the game would say it. */
  readonly name: string;
  /** The classic letter, for monsters. */
  readonly letter?: string;
  /** One line on what to look for, or what it is based on. */
  readonly note?: string;
  /** Build a fresh copy. Built facing south (+z), standing on y = 0, centred on its square. */
  readonly build: () => Object3D;
  /** True when the model makes its own floor, such as stairs going down, so the gallery draws no floor square under it. */
  readonly ownFloor?: boolean;
  /** True for a piece of the level in a section that is otherwise scaled, so it keeps its made size. */
  readonly lifeSize?: boolean;
}

/** One section of the gallery: a group of models that belong together. */
export interface CatalogueSection {
  readonly title: string;
  /** Where the section sits in the gallery: lower comes first. */
  readonly order: number;
  readonly category: ModelCategory;
  readonly entries: readonly ModelEntry[];
  /**
   * True for pieces that are part of the level, such as traps, scenery and
   * walls: they keep their made size and ignore the look lab's model size.
   * Scenery and maze sections are always life size.
   */
  readonly lifeSize?: boolean;
}

/** Whether a model keeps its made size, ignoring the look lab's model size. */
export function isLifeSize(section: CatalogueSection, entry: ModelEntry): boolean {
  return entry.lifeSize === true || section.lifeSize === true || section.category === 'scenery' || section.category === 'maze';
}

/** Every catalogue section, in gallery order. */
export function catalogue(): CatalogueSection[] {
  const modules = import.meta.glob<{ section: CatalogueSection }>('./catalogue/*.ts', { eager: true });
  return Object.values(modules)
    .map((module) => module.section)
    .sort((a, b) => a.order - b.order);
}

/** A colour swap: every part of the first colour takes the second. */
export type Swap = readonly [from: number, to: number];

/**
 * A colour variant of a model, as the monster list's variants are: the same
 * shape in new colours. Parts whose colour is not swapped keep theirs.
 * `glow` makes the swapped parts give off a little of their own colour, for
 * fire versions.
 */
export function recoloured(build: () => Object3D, swaps: readonly Swap[], glow = 0): () => Object3D {
  return () => {
    const model = build();
    model.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      const materials: Material[] = Array.isArray(child.material) ? child.material : [child.material];
      const swapped = materials.map((material) => {
        if (!(material instanceof MeshLambertMaterial || material instanceof MeshPhongMaterial)) return material;
        const swap = swaps.find(([from]) => material.color.getHex() === from);
        if (!swap) return material;
        const copy = material.clone();
        copy.color.setHex(swap[1]);
        if (glow > 0) copy.emissive = new Color(swap[1]).multiplyScalar(glow);
        return copy;
      });
      child.material = Array.isArray(child.material) ? swapped : (swapped[0] ?? child.material);
    });
    return model;
  };
}
