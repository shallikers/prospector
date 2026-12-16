import {
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  FrontSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  LinearFilter,
  Mesh,
  MeshLambertMaterial,
  RedFormat,
  Vector2,
  type Material,
  Vector3,
  type Texture,
} from 'three';
import lookLab from '../data/lookLab.json';
import type { Palette } from '../lab/lookSettings';
import type { TileMap } from '../rules/tileMap';
import { buildDug, dugFloorHeight, isDugGround, type DugShape } from './dugRock';
import type { FinishMap } from './finish';
import { rockPush } from './rockNoise';
import { addWear, type WearUniforms } from './wear';
import { pebbleGeometry, StoneSet } from './stoneSet';
import { pebblesFor, squareArea } from './stonework';
import { VOID, type OpenField } from './wallPlan';

const STONE = lookLab.stonework;

/** The shape of a natural pillar: a stalagmite and a stalactite grown together. Sizes are radii and heights, in squares. */
export interface PillarShape {
  /** The radius at its narrowest. */
  readonly waist: number;
  /** The radius where it meets the floor. */
  readonly foot: number;
  /** The radius where it meets the dark above. */
  readonly top: number;
  /** How far up from the floor, and down from the top, it flares. */
  readonly flare: number;
}

/** What the dug rock's shader shares with the rest of the level. */
export interface DugUniforms {
  /** Each square's light, as the wall shader has it. */
  readonly uLight: { value: Texture };
  /** The map's size in squares, and the samples per square of the dug field. */
  readonly uFieldSize: { value: Vector3 };
  readonly uFadeTops: { value: number };
  readonly uTopFade: { value: Vector2 };
}

type Part = 'rock' | 'top' | 'floor' | 'cap' | 'pillar';

/**
 * Everything dug out of the rock: the rough walls and their tops, the
 * uneven floor with its gravel, and the natural pillars. Its shapes come
 * from `buildDug`, in plain TypeScript; this class only turns them into
 * three.js meshes and redraws them when the settings change.
 *
 * Its light comes from the level's light map on the graphics card, square by
 * square and blended between squares, and nothing is drawn over a square
 * that has not been seen.
 */
export class DugView {
  readonly object = new Group();
  /** The gravel on the dug floor, laid again whenever the floor's bumps change. */
  readonly pebbles = new StoneSet(pebbleGeometry(STONE.pebbleRoughness), (p) => p.corridor);
  readonly #map: TileMap;
  readonly #finish: FinishMap;
  readonly #materials: Record<Part, MeshLambertMaterial>;
  readonly #field = { value: new DataTexture(new Uint8Array(1), 1, 1, RedFormat) as Texture };
  /** The dug field's size in samples, and its samples per square. */
  readonly #fieldSize = { value: new Vector3(1, 1, 1) };
  readonly #grid = { colour: { value: new Color() }, strength: { value: 0 } };
  readonly #meshes: Mesh[] = [];
  #key = '';
  #heightAt: (x: number, z: number) => number = () => 0;

  constructor(map: TileMap, finish: FinishMap, uniforms: DugUniforms) {
    this.#map = map;
    this.#finish = finish;
    this.#materials = {
      rock: dugMaterial('rock', uniforms, this.#field, this.#fieldSize, this.#grid),
      top: dugMaterial('top', uniforms, this.#field, this.#fieldSize, this.#grid),
      floor: dugMaterial('floor', uniforms, this.#field, this.#fieldSize, this.#grid),
      cap: dugMaterial('cap', uniforms, this.#field, this.#fieldSize, this.#grid),
      pillar: dugMaterial('pillar', uniforms, this.#field, this.#fieldSize, this.#grid),
    };
    this.object.add(this.pebbles.object);
  }

  /** The height of the floor at a point: 0 except on dug floor. */
  groundAt(x: number, z: number): number {
    return isDugGround(this.#finish, this.#map, { x: Math.round(x), y: Math.round(z) }) ? this.#heightAt(x, z) : 0;
  }
  /** Let the rock wear: dirt on the floor, rock faces and pillars, and grain on the faces and pillars. The tops stay clean, as they are the dark beyond. */
  /** Let the rock wear: dirt everywhere, and grain on the rock faces and pillars. */
  wear(uniforms: WearUniforms): void {
    addWear(this.#materials.rock, uniforms, 'rock');
    addWear(this.#materials.pillar, uniforms, 'rock');
    addWear(this.#materials.top, uniforms, 'surface');
    this.pebbles.wear(uniforms);
  }

  /** Build the rock, floor and pillars again, if their shape has changed. */
  rebuild(shape: DugShape, pillar: PillarShape, palette: Palette): void {
    const key = JSON.stringify([shape, pillar]);
    if (key === this.#key) return;
    this.#key = key;
    for (const mesh of this.#meshes) {
      this.object.remove(mesh);
      mesh.geometry.dispose();
    }
    this.#meshes.length = 0;

    const dug = buildDug(this.#map, this.#finish, shape);
    this.#heightAt = dugFloorHeight(this.#map, this.#finish, shape);
    const old = this.#field.value;
    this.#field.value = fieldTexture(dug.field);
    this.#fieldSize.value.set(dug.field.width, dug.field.height, dug.field.perSquare);
    old.dispose();
    const walls = this.#add(dug.walls, this.#materials.rock);
    walls.geometry.setAttribute('aFacing', new Float32BufferAttribute(dug.wallFacing, 2));
    walls.geometry.setAttribute('aOwner', new Float32BufferAttribute(dug.wallOwners, 2));
    const tops = this.#add(dug.tops, this.#materials.top);
    tops.geometry.setAttribute('aOwner', new Float32BufferAttribute(dug.topOwners, 2));
    const caps = this.#add(dug.caps, this.#materials.cap);
    caps.geometry.setAttribute('aOwner', new Float32BufferAttribute(dug.capOwners, 2));
    caps.geometry.setAttribute('aFacing', new Float32BufferAttribute(dug.capFacing, 2));
    const floor = this.#add(dug.floor, this.#materials.floor);
    floor.geometry.setAttribute('aGrid', new Float32BufferAttribute(dug.floorGrid, 1));
    this.#add(this.#pillars(shape, pillar), this.#materials.pillar);

    // Gravel on the dug floor and in front of its walls, lying on the bumps.
    const stones = [];
    for (const [point, tile] of this.#map.each()) {
      const onFloor = this.#finish.isDugFloor(point) && tile.kind !== 'door' && tile.kind !== 'pillar';
      const floorSides = this.#finish.isDugRock(point)
        ? SIDES.filter(([dx, dy]) => this.#finish.isDugFloor({ x: point.x + dx, y: point.y + dy }))
        : [];
      if (!onFloor && floorSides.length === 0) continue;
      for (const stone of pebblesFor(squareArea(point), STONE)) {
        // In rock, only the pebbles at the foot of the wall, near the floor: deeper ones would show where the floor under the rock stops.
        const nearFloor = onFloor || floorSides.some(([dx, dy]) => 0.5 - ((stone.x - point.x) * dx + (stone.z - point.y) * dy) < shape.setback + PEBBLE_REACH);
        if (nearFloor) stones.push({ ...stone, y: stone.y + this.#heightAt(stone.x, stone.z) });
      }
    }
    this.pebbles.setStones(stones, palette);
  }

  /** Colour the rock, tops and floor for a palette. */
  paint(palette: Palette): void {
    this.#materials.rock.color.set(palette.corridorWall);
    this.#materials.cap.color.set(palette.corridorWall);
    this.#materials.top.color.set(palette.wallTop);
    // A pillar stands in the open, so its colour lies partway from the rock towards the wall tops, to stand out from the floor.
    this.#materials.pillar.color.set(palette.corridorWall).lerp(new Color(palette.wallTop), lookLab.dug.pillarShade);
    this.#materials.floor.color.set(palette.corridor).multiplyScalar(STONE.gravelBaseShade);
    this.#grid.colour.value.set(palette.grid);
    this.pebbles.paint(palette);
  }

  /** How strong the grid lines on the dug floor are, as for the rest of the level. */
  setGridStrength(strength: number): void {
    this.#grid.strength.value = strength;
  }

  #add(positions: Float32Array, material: Material): Mesh {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    const mesh = new Mesh(geometry, material);
    // One mesh spans the whole level, so it is never culled by its bounds.
    mesh.frustumCulled = false;
    this.object.add(mesh);
    this.#meshes.push(mesh);
    return mesh;
  }

  /** Every pillar on the map, as one list of triangle corners: an hourglass spun round, then roughened like the rock. */
  #pillars(shape: DugShape, pillar: PillarShape): Float32Array {
    const corners: number[] = [];
    const top = shape.wallHeight;
    const bottom = -shape.footing;
    const steps = lookLab.dug.pillarSteps;
    const profile: Vector2[] = [new Vector2(0, bottom)];
    for (let k = 0; k <= steps; k++) {
      const y = bottom + ((top - bottom) * k) / steps;
      const footBlend = Math.min(1, Math.max(0, 1 - y / pillar.flare)) ** 2;
      const topBlend = Math.min(1, Math.max(0, 1 - (top - y) / pillar.flare)) ** 2;
      profile.push(new Vector2(pillar.waist + (pillar.foot - pillar.waist) * footBlend + (pillar.top - pillar.waist) * topBlend, y));
    }
    profile.push(new Vector2(0, top));
    for (const [point, tile] of this.#map.each()) {
      if (tile.kind !== 'pillar') continue;
      const lathe = new LatheGeometry(profile, lookLab.dug.pillarSides).toNonIndexed();
      const position = lathe.getAttribute('position');
      const amount = shape.roughness * Math.max(lookLab.dug.pillarLeast, this.#finish.ownAt(point).amount);
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i) + point.x;
        const y = position.getY(i);
        const z = position.getZ(i) + point.y;
        const [px, py, pz] = rockPush(x, y, z, shape.noiseScale);
        corners.push(x + px * amount, y + py * amount, z + pz * amount);
      }
      lathe.dispose();
    }
    return new Float32Array(corners);
  }
}

/** Pack a dug field into a one-byte texture, as the walls' field is packed. */
function fieldTexture(field: OpenField): DataTexture {
  const bytes = new Uint8Array(field.distance.length);
  field.distance.forEach((value, i) => {
    bytes[i] = value === 0 ? 0 : value >= VOID ? 255 : Math.min(254, Math.max(1, Math.round((value / 2) * 254)));
  });
  const texture = new DataTexture(bytes, field.width, field.height, RedFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** The four squares beside a square. */
const SIDES: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** How far past the foot of a wall, in squares, pebbles may lie under the rock. */
const PEBBLE_REACH = lookLab.dug.pebbleReach;

/** The parts of the rock that carry the square they were built for, as they are pushed off it. */
const OWNED: ReadonlySet<Part> = new Set(['rock', 'top', 'cap']);

/** The end of three.js's fragment shader, where the colour is written out. */
const OUTPUT = '#include <opaque_fragment>';

/** How far a wall's face stands back from its square's edge, written for a shader. */
const SETBACK = lookLab.wallShape.setback.toFixed(3);

/**
 * A flat-shaded material for one part of the dug rock. It takes its light
 * from the level's light map at each point, and draws nothing over a square
 * not yet seen. Tops fade into the dark as they run back from the floor, and
 * the floor draws its own grid lines, so they lie on its bumps.
 */
function dugMaterial(
  part: Part,
  uniforms: DugUniforms,
  field: { value: Texture },
  fieldSize: { value: Vector3 },
  grid: { colour: { value: Color }; strength: { value: number } },
): MeshLambertMaterial {
  // Rock is drawn from both sides. Where rock is thin, or cut off at a square not yet seen, its back shows, and must not be see-through.
  const material = new MeshLambertMaterial({ color: 0xffffff, flatShading: true, side: part === 'rock' ? DoubleSide : FrontSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uDugField: field, uDugFieldSize: fieldSize, uGridColour: grid.colour, uGridStrength: grid.strength });
    shader.vertexShader = `varying vec3 vDugWorld;\n${part === 'floor' ? 'attribute float aGrid;\nvarying float vGrid;\n' : ''}${OWNED.has(part) ? 'attribute vec2 aOwner;\nvarying vec2 vOwner;\n' : ''}${part === 'rock' || part === 'cap' ? 'attribute vec2 aFacing;\nvarying vec2 vFacing;\n' : ''}${shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
  vDugWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;${part === 'floor' ? '\n  vGrid = aGrid;' : ''}${OWNED.has(part) ? '\n  vOwner = aOwner;' : ''}${part === 'rock' || part === 'cap' ? '\n  vFacing = aFacing;' : ''}`,
    )}`;
    shader.fragmentShader = `varying vec3 vDugWorld;\n${part === 'floor' ? 'varying float vGrid;\n' : ''}${OWNED.has(part) ? 'varying vec2 vOwner;\n' : ''}${part === 'rock' || part === 'cap' ? 'varying vec2 vFacing;\n' : ''}uniform sampler2D uLight;\nuniform sampler2D uDugField;\nuniform vec3 uDugFieldSize;\nuniform vec3 uFieldSize;\nuniform float uFadeTops;\nuniform vec2 uTopFade;\nuniform vec3 uGridColour;\nuniform float uGridStrength;
// How far a point is from the nearest floor already seen, measured to the edge of its square. Rock beside floor not
// yet seen is treated as deep rock, so nothing of it shows that the prospector could not know.
float dugSeenGap(vec2 p) {
  vec2 here = floor(p + 0.5);
  float gap = 9.0;
  for (int dz = -2; dz <= 2; dz++) {
    for (int dx = -2; dx <= 2; dx++) {
      vec2 square = here + vec2(float(dx), float(dz));
      if (texelFetch(uLight, ivec2(square), 0).r <= 0.0) continue;
      vec2 centreUv = ((square + 0.5) * uDugFieldSize.z + 0.5) / uDugFieldSize.xy;
      if (texture(uDugField, centreUv).r > 0.0) continue;
      gap = min(gap, length(max(abs(p - square) - 0.5, 0.0)));
    }
  }
  return gap;
}
${shader.fragmentShader.replace(
  OUTPUT,
  `{
    // Nothing over a square not yet seen: its light is zero.
    // Rock is pushed about, so it may lie a little over the next square. It asks about the square it was built for.
    vec2 dugSquare = ${OWNED.has(part) ? 'floor(vOwner + 0.5)' : 'floor(vDugWorld.xz + 0.5)'};
    if (texelFetch(uLight, ivec2(dugSquare), 0).r <= 0.0) discard;${part === 'cap' ? `
    // Where the square beyond is seen too, the rock is not cut, and the cap would only show its edge through the top.
    if (texelFetch(uLight, ivec2(floor(vFacing + 0.5)), 0).r > 0.0) discard;` : ''}
  }
  vec2 dugUv = ${part === 'cap' ? '(vOwner + 0.5)' : '(vDugWorld.xz + 0.5)'} / uFieldSize.xy;
  vec2 dugLight = texture(uLight, dugUv).rg * vec2(2.0, 1.0);
  ${
    part === 'top'
      ? `if (uFadeTops > 0.5) {
    // The field's samples sit on square edges and between them, so a sample's place is a whole number of steps from the map's corner.
    vec2 fieldUv = ((vDugWorld.xz + 0.5) * uDugFieldSize.z + 0.5) / uDugFieldSize.xy;
    float inside = max(texture(uDugField, fieldUv).r * 255.0 / 254.0 * 2.0, dugSeenGap(vDugWorld.xz) - ${SETBACK});
    outgoingLight *= 1.0 - smoothstep(uTopFade.x, uTopFade.x + uTopFade.y, inside);
  }`
      : ''
  }
  ${
    part === 'floor'
      ? `{
    // The floor runs on under the rock only far enough to meet the walls' feet. Deeper in, where the rock has no top, it would show.
    vec2 underUv = ((vDugWorld.xz + 0.5) * uDugFieldSize.z + 0.5) / uDugFieldSize.xy;
    float under = texture(uDugField, underUv).r * 255.0 / 254.0 * 2.0;
    if (under > 0.0 && max(under, dugSeenGap(vDugWorld.xz) - ${SETBACK}) > ${lookLab.dug.floorUnderRock.toFixed(3)}) discard;
  }
  {
    vec2 edge = abs(fract(vDugWorld.xz + 0.5) - 0.5);
    float line = step(0.5 - ${lookLab.dug.gridLineWidth.toFixed(4)}, max(edge.x, edge.y)) * vGrid;
    outgoingLight = mix(outgoingLight, uGridColour, line * uGridStrength);
  }`
      : ''
  }
  vec3 shadeGrey = vec3(dot(outgoingLight, vec3(0.299, 0.587, 0.114)));
  outgoingLight = mix(shadeGrey, outgoingLight, dugLight.y) * dugLight.x;
  ${part === 'cap' ? '// A cap only shows where its rock is cut off at a square not yet seen, so it looks onto that square and is drawn black.\n  outgoingLight = vec3(0.0);' : ''}
  ${part === 'rock' ? '// The back of a rock face looks into solid rock, and a face that looks onto a square not yet seen shows nothing the prospector knows. Both are drawn black, as the wall faces that look into rock are.\n  if (!gl_FrontFacing || texelFetch(uLight, ivec2(floor(vFacing + 0.5)), 0).r <= 0.0) outgoingLight = vec3(0.0);' : ''}
  ${OUTPUT}`,
)}`;
  };
  material.customProgramCacheKey = () => `dug-${part}`;
  return material;
}
