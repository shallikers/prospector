import {
  BoxGeometry,
  Color,
  DataTexture,
  Group,
  LinearFilter,
  RedFormat,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three';
import lookLab from '../data/lookLab.json';
import { WALL_HEIGHTS, type LookSettings, type Palette } from '../lab/lookSettings';
import { shadeFor, type Shade } from '../lab/shading';
import { distance, type Point } from '../rules/grid';
import type { Sight } from '../rules/sight';
import type { Tile, TileKind, TileMap } from '../rules/tileMap';
import {
  chasmModel,
  doorModel,
  floorGeometry,
  paintWall,
  squareOutline,
  stairsModel,
  wallGeometry,
  wellModel,
  type DoorFacing,
  type WallKind,
} from './models/features';
import { openField, planWalls, VOID, type OpenField, type WallBox } from './wallPlan';
import {
  disposeObject,
  makeShadeUniform,
  setShade,
  shadeObject,
  shadeWallWithField,
  shadeWithAttribute,
  type ShadeUniform,
  type WallFieldUniforms,
} from './shadeMaterial';

const SHAPE = lookLab.wallShape;

/** How far walls reach below the floor's top, past the slabs and mortar. */
const FOOTING = 0.12;

/** The mortar under a set-back wall is a hair smaller than its square, so it stays inside the wall. */
const LEDGE_MORTAR = new Matrix4().makeScale(0.98, 1, 0.98);

/** Squares that have a floor slab under them. */
const FLOORED = new Set(['floor', 'corridor', 'door', 'well']);

/** A feature that stands on one square, with its own shade. */
interface Feature {
  readonly point: Point;
  readonly object: Group;
  readonly shade: ShadeUniform;
}

/** One kind of wall, room or corridor: its blocks, drawn by one instanced mesh in that kind's colour. */
interface WallSet {
  readonly kind: WallKind;
  readonly boxes: readonly WallBox[];
  readonly mesh: InstancedMesh;
}

/** A floor slab: an open square, or the strip of floor in front of a set-back wall. */
interface Slab {
  readonly point: Point;
  /** The kind of floor it shows, for its colour. */
  readonly looksLike: TileKind;
  /** Only open squares carry grid lines. */
  readonly gridded: boolean;
}

/** What the level view needs to know each time it redraws its light. */
export interface LevelLight {
  readonly sight: Sight;
  readonly prospector: Point;
  readonly settings: LookSettings;
}

/**
 * The level's stone: every floor slab, wall and grid line, and the fixed
 * features: doors, stairs, the well and the chasm.
 *
 * Walls stand back from the floor by a share of a square, set in the data
 * file, and rock beside a corridor becomes the corridor's walls. A strip of
 * floor shows in front of each set-back wall.
 *
 * Slabs, walls and grid lines are instanced: one mesh draws every copy, in
 * one draw call, each copy with its own place and shade. This is how
 * three.js is meant to draw many of the same thing.
 */
export class LevelView {
  readonly object = new Group();
  readonly #map: TileMap;
  readonly #floors: Slab[] = [];
  readonly #wallSets: readonly WallSet[];
  readonly #floorMesh: InstancedMesh;
  /** The dark mortar bed under the floor tiles, so the gaps between them read as grout, not as a drop. */
  readonly #mortarMesh: InstancedMesh;
  readonly #wallField: WallFieldUniforms;
  readonly #gridMesh: InstancedMesh;
  readonly #gridMaterial: MeshBasicMaterial;
  #features: Feature[] = [];
  #palette: Palette;
  #featureKey = '';

  constructor(map: TileMap, palette: Palette, settings: LookSettings) {
    this.#map = map;
    this.#palette = palette;
    for (const [point, tile] of map.each()) {
      if (FLOORED.has(tile.kind)) this.#floors.push({ point, looksLike: tile.kind, gridded: true });
    }
    const plan = planWalls(map, SHAPE.setback);
    for (const ledge of plan.ledges) this.#floors.push({ point: ledge.cell, looksLike: ledge.beside, gridded: false });

    const floorMaterial = new MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    shadeWithAttribute(floorMaterial);
    this.#floorMesh = new InstancedMesh(withShade(floorGeometry(settings.grid.gaps), this.#floors.length), floorMaterial, this.#floors.length);

    const mortarMaterial = new MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    shadeWithAttribute(mortarMaterial);
    const mortarGeometry = new BoxGeometry(1, 0.06, 1);
    mortarGeometry.translate(0, -0.07, 0);
    this.#mortarMesh = new InstancedMesh(withShade(mortarGeometry, this.#floors.length), mortarMaterial, this.#floors.length);

    this.#wallField = {
      uField: { value: fieldTexture(openField(map, plan, SHAPE.fieldPerSquare)) },
      uFieldSize: { value: new Vector3(map.width, map.height, SHAPE.fieldPerSquare) },
      uFadeTops: { value: 1 },
      uTopFade: { value: new Vector2(SHAPE.topLitEdge, SHAPE.topFadeLength) },
    };
    const wallMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    shadeWallWithField(wallMaterial, this.#wallField);
    // Room walls are built from wall squares; corridor walls from the rock beside a corridor.
    this.#wallSets = (['room', 'corridor'] as const).map((kind) => {
      const boxes = plan.boxes.filter((box) => (map.at(box.cell).kind === 'wall') === (kind === 'room'));
      return { kind, boxes, mesh: new InstancedMesh(withShade(wallGeometry(palette, kind), boxes.length), wallMaterial, boxes.length) };
    });

    this.#gridMaterial = new MeshBasicMaterial({ color: palette.grid, transparent: true, depthWrite: false });
    shadeWithAttribute(this.#gridMaterial);
    this.#gridMesh = new InstancedMesh(withShade(squareOutline(0.035), this.#floors.length), this.#gridMaterial, this.#floors.length);
    this.#gridMesh.renderOrder = 1;

    for (const mesh of [this.#floorMesh, this.#mortarMesh, this.#gridMesh, ...this.#wallSets.map((set) => set.mesh)]) {
      // The copies move about as the light changes, so three.js must not cull the mesh by its first copy's bounds.
      mesh.frustumCulled = false;
      this.object.add(mesh);
    }
    this.setPalette(palette, settings);
  }

  /** Recolour everything for a new palette. */
  setPalette(palette: Palette, settings: LookSettings): void {
    this.#palette = palette;
    const floor = new Color(palette.floor);
    const floorAlt = new Color(palette.floorAlt);
    const corridor = new Color(palette.corridor);
    const strip = new Color(palette.strip);
    this.#floors.forEach(({ point, looksLike, gridded }, i) => {
      // A gentle chequer of two stone tones, so the grid reads even with no lines.
      // The strip along the foot of a room wall has its own colour; along a corridor wall, the corridor's.
      const colour =
        looksLike === 'corridor' ? corridor : !gridded ? strip : (point.x * 7 + point.y * 13) % 3 === 0 ? floorAlt : floor;
      this.#floorMesh.setColorAt(i, colour);
      this.#mortarMesh.setColorAt(i, colour.clone().multiplyScalar(SHAPE.mortarShade));
    });
    if (this.#floorMesh.instanceColor) this.#floorMesh.instanceColor.needsUpdate = true;
    if (this.#mortarMesh.instanceColor) this.#mortarMesh.instanceColor.needsUpdate = true;
    for (const set of this.#wallSets) paintWall(set.mesh.geometry, palette, set.kind);
    this.#gridMaterial.color.set(palette.grid);
    this.#featureKey = '';
    this.#rebuildFeatures(settings);
  }

  /** Apply the settings that change the level's shape: tile gaps, wall height and grid strength. */
  applySettings(settings: LookSettings): void {
    const old = this.#floorMesh.geometry;
    this.#floorMesh.geometry = withShade(floorGeometry(settings.grid.gaps), this.#floors.length);
    old.dispose();
    this.#gridMaterial.opacity = settings.grid.lineStrength;
    this.#gridMesh.visible = settings.grid.lineStrength > 0;
    this.#wallField.uFadeTops.value = settings.walls.tops === 'fade' ? 1 : 0;
    this.#rebuildFeatures(settings);
  }

  /** Redraw every square's light. */
  refresh(light: LevelLight): void {
    const { sight, prospector, settings } = light;
    const shadeAt = (point: Point, tile: Tile): Shade => shadeFor(tile, sight.knowledge(point), distance(point, prospector), settings);
    const matrix = new Matrix4();
    const hidden = new Matrix4().makeScale(0, 0, 0);
    const ledgeMortar = new Matrix4();

    const floorShade = this.#floorMesh.geometry.getAttribute('aShade') as InstancedBufferAttribute;
    const mortarShade = this.#mortarMesh.geometry.getAttribute('aShade') as InstancedBufferAttribute;
    const gridShade = this.#gridMesh.geometry.getAttribute('aShade') as InstancedBufferAttribute;
    this.#floors.forEach(({ point, gridded }, i) => {
      const shade = shadeAt(point, this.#map.at(point));
      const seen = shade.brightness > 0;
      this.#floorMesh.setMatrixAt(i, seen ? matrix.makeTranslation(point.x, 0, point.y) : hidden);
      // Under a wall, the mortar stops just inside the wall's faces.
      this.#mortarMesh.setMatrixAt(i, !seen ? hidden : gridded ? matrix : ledgeMortar.copy(matrix).multiply(LEDGE_MORTAR));
      mortarShade.setXY(i, shade.brightness, shade.saturation);
      this.#gridMesh.setMatrixAt(i, seen && gridded ? matrix.makeTranslation(point.x, 0.004, point.y) : hidden);
      floorShade.setXY(i, shade.brightness, shade.saturation);
      gridShade.setXY(i, shade.brightness, shade.saturation);
    });

    const wallHeight = WALL_HEIGHTS[settings.walls.height];
    const place = new Matrix4();
    const centre = new Vector3();
    const size = new Vector3();
    const upright = new Quaternion();
    for (const { boxes, mesh } of this.#wallSets) {
      const wallShade = mesh.geometry.getAttribute('aShade') as InstancedBufferAttribute;
      boxes.forEach((box, i) => {
        const shade = shadeAt(box.cell, this.#map.at(box.cell));
        // Walls reach a little below the floor, so the edges of the slabs under them never peek out.
        centre.set((box.west + box.east) / 2, -FOOTING, (box.north + box.south) / 2);
        size.set(box.east - box.west, wallHeight + FOOTING, box.south - box.north);
        mesh.setMatrixAt(i, shade.brightness > 0 ? place.compose(centre, upright, size) : hidden);
        wallShade.setXY(i, shade.brightness, shade.saturation);
      });
    }

    for (const mesh of [this.#floorMesh, this.#mortarMesh, this.#gridMesh, ...this.#wallSets.map((set) => set.mesh)]) {
      mesh.instanceMatrix.needsUpdate = true;
      (mesh.geometry.getAttribute('aShade') as InstancedBufferAttribute).needsUpdate = true;
    }

    for (const feature of this.#features) {
      const shade = shadeAt(feature.point, this.#map.at(feature.point));
      feature.object.visible = shade.brightness > 0;
      setShade(feature.shade, shade);
    }
  }

  /** Build the doors, stairs, well and chasm again, for a new palette or wall height. */
  #rebuildFeatures(settings: LookSettings): void {
    const key = `${this.#palette.name}|${settings.walls.height}`;
    if (key === this.#featureKey) return;
    this.#featureKey = key;
    for (const feature of this.#features) {
      this.object.remove(feature.object);
      disposeObject(feature.object);
    }
    this.#features = [];
    const wallHeight = WALL_HEIGHTS[settings.walls.height];
    for (const [point, tile] of this.#map.each()) {
      let object: Group | null = null;
      if (tile.kind === 'door') object = doorModel(this.#palette, this.#doorFacing(point), { wallHeight, openingHeight: SHAPE.doorHeight, setback: SHAPE.setback });
      else if (tile.kind === 'stairsDown') object = stairsModel(this.#palette);
      else if (tile.kind === 'well') object = wellModel(this.#palette);
      else if (tile.kind === 'chasm') {
        const isChasm = (dx: number, dy: number): boolean => this.#map.at({ x: point.x + dx, y: point.y + dy }).kind === 'chasm';
        object = chasmModel(this.#palette, { north: !isChasm(0, -1), south: !isChasm(0, 1), east: !isChasm(1, 0), west: !isChasm(-1, 0) });
      }
      if (!object) continue;
      object.position.set(point.x, 0, point.y);
      const shade = makeShadeUniform();
      shadeObject(object, shade);
      this.object.add(object);
      this.#features.push({ point, object, shade });
    }
  }

  /** A door between walls to its east and west has its passage running north to south. */
  #doorFacing(point: Point): DoorFacing {
    const wallTo = (dx: number, dy: number): boolean => this.#map.at({ x: point.x + dx, y: point.y + dy }).kind === 'wall';
    return wallTo(-1, 0) || wallTo(1, 0) ? 'northSouth' : 'eastWest';
  }
}

/**
 * Pack the open field into a one-byte texture for the wall shader: 0 is open
 * floor, 1 to 254 is up to two squares inside a wall, and 255 is rock.
 */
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

/** Give a geometry an aShade attribute for every copy, starting fully lit. */
function withShade(geometry: BufferGeometry, count: number): BufferGeometry {
  const values = new Float32Array(Math.max(1, count) * 2).fill(1);
  geometry.setAttribute('aShade', new InstancedBufferAttribute(values, 2));
  return geometry;
}
