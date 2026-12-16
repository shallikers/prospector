import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  Euler,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { Palette } from '../lab/lookSettings';
import type { Shade } from '../lab/shading';
import type { Point } from '../rules/grid';
import { shadeWithAttribute } from './shadeMaterial';
import { hash, type Stone } from './stonework';

/**
 * One kind of stone, drawn as one instanced mesh: every copy in one draw
 * call, each with its own place, size, tone and light.
 *
 * Like a Godot MultiMeshInstance: the set owns its mesh, and the level view
 * only tells it which stones to show, what colour they are, and how they are
 * lit.
 */
export class StoneSet {
  readonly object = new Group();
  readonly #geometry: BufferGeometry;
  readonly #material: MeshLambertMaterial;
  readonly #colourOf: (palette: Palette) => string;
  #mesh: InstancedMesh | null = null;
  #stones: readonly Stone[] = [];
  #matrices: Matrix4[] = [];

  /**
   * @param geometry The stone's shape, one unit each way, scaled to each stone's size.
   * @param colourOf Which palette colour the stones take, before each stone's own tone.
   */
  constructor(geometry: BufferGeometry, colourOf: (palette: Palette) => string) {
    this.#geometry = geometry;
    this.#colourOf = colourOf;
    this.#material = new MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    shadeWithAttribute(this.#material);
  }

  get count(): number {
    return this.#stones.length;
  }

  /** Show a new set of stones, such as after the walls change height. */
  setStones(stones: readonly Stone[], palette: Palette): void {
    this.#stones = stones;
    const turn = new Quaternion();
    const tilt = new Euler();
    this.#matrices = stones.map((stone) => {
      tilt.set(stone.tilt[0], stone.turn, stone.tilt[1], 'YXZ');
      return new Matrix4().compose(new Vector3(stone.x, stone.y, stone.z), turn.setFromEuler(tilt), new Vector3(stone.width, stone.height, stone.depth));
    });
    const capacity = this.#mesh?.instanceMatrix.count ?? 0;
    if (!this.#mesh || stones.length > capacity) {
      if (this.#mesh) this.object.remove(this.#mesh);
      const geometry = this.#geometry.clone();
      const room = Math.max(1, stones.length);
      geometry.setAttribute('aShade', new InstancedBufferAttribute(new Float32Array(room * 2).fill(1), 2));
      this.#mesh = new InstancedMesh(geometry, this.#material, room);
      // The stones are spread over the whole level, so three.js must not cull them by the first one's bounds.
      this.#mesh.frustumCulled = false;
      this.object.add(this.#mesh);
    }
    this.#mesh.count = stones.length;
    this.paint(palette);
  }

  /** Colour every stone: its palette colour, times its own tone. */
  paint(palette: Palette): void {
    const mesh = this.#mesh;
    if (!mesh) return;
    const base = new Color(this.#colourOf(palette));
    const colour = new Color();
    this.#stones.forEach((stone, i) => mesh.setColorAt(i, colour.copy(base).multiplyScalar(stone.tone)));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /**
   * Light every stone from its square. A stone shows only when every square it covers is shown, so a stone
   * near the end of a seen wall never hangs out over the unseen wall beyond.
   */
  shade(shadeAt: (cell: Point) => Shade): void {
    const mesh = this.#mesh;
    if (!mesh) return;
    const hidden = new Matrix4().makeScale(0, 0, 0);
    const shades = mesh.geometry.getAttribute('aShade') as InstancedBufferAttribute;
    this.#stones.forEach((stone, i) => {
      const shade = shadeAt(stone.cell);
      const seen = shade.brightness > 0 && coveredSquares(stone).every((cell) => shadeAt(cell).brightness > 0);
      mesh.setMatrixAt(i, seen ? (this.#matrices[i] ?? hidden) : hidden);
      shades.setXY(i, shade.brightness, shade.saturation);
    });
    mesh.instanceMatrix.needsUpdate = true;
    shades.needsUpdate = true;
  }
}

/** The map squares a stone's footprint reaches into, seen from above. A stone just touching an edge does not count. */
function coveredSquares(stone: Stone): Point[] {
  const cos = Math.abs(Math.cos(stone.turn));
  const sin = Math.abs(Math.sin(stone.turn));
  const margin = 0.01;
  const halfX = Math.max(0, (cos * stone.width + sin * stone.depth) / 2 - margin);
  const halfZ = Math.max(0, (sin * stone.width + cos * stone.depth) / 2 - margin);
  const cells: Point[] = [];
  for (let y = Math.round(stone.z - halfZ); y <= Math.round(stone.z + halfZ); y++) {
    for (let x = Math.round(stone.x - halfX); x <= Math.round(stone.x + halfX); x++) cells.push({ x, y });
  }
  return cells;
}

/** A block with its front edges cut at an angle: one unit each way, its front facing +z. */
export function blockGeometry(): BufferGeometry {
  // A four-sided cylinder turned 45 degrees is a square; a smaller front gives the bevel.
  const half = Math.SQRT2 / 2;
  const geometry = new CylinderGeometry(half * 0.72, half, 1, 4, 1);
  geometry.rotateY(Math.PI / 4);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

/** A floor slab with its top edges cut at an angle: one unit each way, its top at y = 0. */
export function slabGeometry(): BufferGeometry {
  const half = Math.SQRT2 / 2;
  const geometry = new CylinderGeometry(half * 0.88, half, 1, 4, 1);
  geometry.rotateY(Math.PI / 4);
  geometry.translate(0, -0.5, 0);
  return geometry;
}

/** A plain bed one unit each way, its top at y = 0, under gravel and kerbs. */
export function bedGeometry(): BufferGeometry {
  const geometry = new BoxGeometry(1, 1, 1);
  geometry.translate(0, -0.5, 0);
  return geometry;
}

/** A rough rock: a twelve-sided lump with its corners pushed about, one unit across. */
export function rockGeometry(): BufferGeometry {
  return roughen(new DodecahedronGeometry(0.5, 0), 0.22, 1);
}

/** A pebble: a twenty-sided lump with its corners pushed about, one unit across. */
export function pebbleGeometry(): BufferGeometry {
  return roughen(new IcosahedronGeometry(0.5, 0), 0.18, 2);
}

/**
 * Push each corner of a shape in or out a little. Faces share corners, so a
 * corner moves by the same amount wherever it appears, and the shape stays
 * closed.
 */
function roughen(geometry: BufferGeometry, amount: number, salt: number): BufferGeometry {
  const position = geometry.getAttribute('position');
  const corner = new Vector3();
  for (let i = 0; i < position.count; i++) {
    corner.fromBufferAttribute(position, i);
    const scale = 1 + (hash(corner.x + corner.z * 3, corner.y, salt) - 0.5) * 2 * amount;
    corner.multiplyScalar(scale);
    position.setXYZ(i, corner.x, corner.y, corner.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}
