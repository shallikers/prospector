import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  Mesh,
  MeshLambertMaterial,
  MeshPhongMaterial,
  type BufferGeometry,
  type ColorRepresentation,
} from 'three';

/**
 * Helpers for building low-poly models in code. Every part is a few flat
 * faces with one colour, in the series' mesh approach: no textures, and
 * flat shading so each face reads.
 */

/** A matt part. */
export function part(geometry: BufferGeometry, colour: ColorRepresentation): Mesh {
  return new Mesh(geometry, new MeshLambertMaterial({ color: colour, flatShading: true }));
}

/** A shiny part, such as glass or a gem, with an optional glow of its own. */
export function shinyPart(geometry: BufferGeometry, colour: ColorRepresentation, glow = 0, shininess = 80): Mesh {
  const material = new MeshPhongMaterial({
    color: colour,
    specular: new Color(0xffffff),
    shininess,
    flatShading: true,
    emissive: new Color(colour).multiplyScalar(glow),
  });
  return new Mesh(geometry, material);
}

export const box = (w: number, h: number, d: number): BufferGeometry => new BoxGeometry(w, h, d);

/** A low-poly cylinder, with few sides. */
export const tube = (top: number, bottom: number, height: number, sides = 6): BufferGeometry =>
  new CylinderGeometry(top, bottom, height, sides);

export const cone = (radius: number, height: number, sides = 5): BufferGeometry => new ConeGeometry(radius, height, sides);

/** A rough ball of twenty faces. */
export const lump = (radius: number): BufferGeometry => new IcosahedronGeometry(radius, 0);

/** Place a mesh and return it, to keep model code short. */
export function at<T extends Mesh>(mesh: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  return mesh;
}
