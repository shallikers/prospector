import {
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';
import lookLab from '../data/lookLab.json';
import { WALL_HEIGHTS, type LookSettings, type Palette } from '../lab/lookSettings';
import { shadeFor, type Shade } from '../lab/shading';
import { distance, type Point } from '../rules/grid';
import type { Sight } from '../rules/sight';
import type { Tile, TileMap } from '../rules/tileMap';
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
} from './models/features';
import { disposeObject, makeShadeUniform, setShade, shadeObject, shadeWithAttribute, type ShadeUniform } from './shadeMaterial';

const VIEW = lookLab.view;

/** Squares that have a floor slab under them. */
const FLOORED = new Set(['floor', 'corridor', 'door', 'well']);

/** A feature that stands on one square, with its own shade. */
interface Feature {
  readonly point: Point;
  readonly object: Group;
  readonly shade: ShadeUniform;
  /** Doors stand in walls, so they fade with them. */
  readonly fades: boolean;
  faded: boolean;
}

/** What the level view needs to know each time it redraws its light. */
export interface LevelLight {
  readonly sight: Sight;
  readonly prospector: Point;
  readonly settings: LookSettings;
  /** The camera's height as an angle: 90 is straight down. Walls only fade when the camera is tilted. */
  readonly elevation: number;
}

/**
 * The level's stone: every floor slab, wall and grid line, and the fixed
 * features: doors, stairs, the well and the chasm.
 *
 * Slabs, walls and grid lines are instanced: one mesh draws every copy, in
 * one draw call, each copy with its own place and shade. This is how
 * three.js is meant to draw many of the same thing.
 */
export class LevelView {
  readonly object = new Group();
  readonly #map: TileMap;
  readonly #floors: Point[] = [];
  readonly #walls: Point[] = [];
  readonly #floorMesh: InstancedMesh;
  readonly #wallMesh: InstancedMesh;
  /** Walls near the prospector, between them and the camera, drawn see-through. */
  readonly #fadedWallMesh: InstancedMesh;
  readonly #gridMesh: InstancedMesh;
  readonly #gridMaterial: MeshBasicMaterial;
  readonly #fadedMaterial: MeshLambertMaterial;
  #features: Feature[] = [];
  #palette: Palette;
  #featureKey = '';

  constructor(map: TileMap, palette: Palette, settings: LookSettings) {
    this.#map = map;
    this.#palette = palette;
    for (const [point, tile] of map.each()) {
      if (FLOORED.has(tile.kind)) this.#floors.push(point);
      if (tile.kind === 'wall') this.#walls.push(point);
    }

    const floorMaterial = new MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    shadeWithAttribute(floorMaterial);
    this.#floorMesh = new InstancedMesh(withShade(floorGeometry(settings.grid.gaps), this.#floors.length), floorMaterial, this.#floors.length);

    const wallMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    shadeWithAttribute(wallMaterial);
    this.#wallMesh = new InstancedMesh(withShade(wallGeometry(palette), this.#walls.length), wallMaterial, this.#walls.length);

    this.#fadedMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: VIEW.fadedOpacity, depthWrite: false });
    shadeWithAttribute(this.#fadedMaterial);
    this.#fadedWallMesh = new InstancedMesh(withShade(wallGeometry(palette), this.#walls.length), this.#fadedMaterial, this.#walls.length);
    this.#fadedWallMesh.renderOrder = 2;

    this.#gridMaterial = new MeshBasicMaterial({ color: palette.grid, transparent: true, depthWrite: false });
    shadeWithAttribute(this.#gridMaterial);
    this.#gridMesh = new InstancedMesh(withShade(squareOutline(0.035), this.#floors.length), this.#gridMaterial, this.#floors.length);
    this.#gridMesh.renderOrder = 1;

    for (const mesh of [this.#floorMesh, this.#wallMesh, this.#fadedWallMesh, this.#gridMesh]) {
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
    this.#floors.forEach((point, i) => {
      const tile = this.#map.at(point);
      // A gentle chequer of two stone tones, so the grid reads even with no lines.
      const colour = tile.kind === 'corridor' ? corridor : (point.x * 7 + point.y * 13) % 3 === 0 ? floorAlt : floor;
      this.#floorMesh.setColorAt(i, colour);
    });
    if (this.#floorMesh.instanceColor) this.#floorMesh.instanceColor.needsUpdate = true;
    paintWall(this.#wallMesh.geometry, palette);
    paintWall(this.#fadedWallMesh.geometry, palette);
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
    this.#rebuildFeatures(settings);
  }

  /** Redraw every square's light, and fade the walls near the prospector. */
  refresh(light: LevelLight): void {
    const { sight, prospector, settings } = light;
    const shadeAt = (point: Point, tile: Tile): Shade => shadeFor(tile, sight.knowledge(point), distance(point, prospector), settings);
    const matrix = new Matrix4();
    const hidden = new Matrix4().makeScale(0, 0, 0);

    const floorShade = this.#floorMesh.geometry.getAttribute('aShade') as InstancedBufferAttribute;
    const gridShade = this.#gridMesh.geometry.getAttribute('aShade') as InstancedBufferAttribute;
    this.#floors.forEach((point, i) => {
      const shade = shadeAt(point, this.#map.at(point));
      const seen = shade.brightness > 0;
      this.#floorMesh.setMatrixAt(i, seen ? matrix.makeTranslation(point.x, 0, point.y) : hidden);
      this.#gridMesh.setMatrixAt(i, seen ? matrix.makeTranslation(point.x, 0.004, point.y) : hidden);
      floorShade.setXY(i, shade.brightness, shade.saturation);
      gridShade.setXY(i, shade.brightness, shade.saturation);
    });

    const wallHeight = WALL_HEIGHTS[settings.walls.height];
    const fading = settings.walls.fadeNear && light.elevation < 90;
    const wallShade = this.#wallMesh.geometry.getAttribute('aShade') as InstancedBufferAttribute;
    const fadedShade = this.#fadedWallMesh.geometry.getAttribute('aShade') as InstancedBufferAttribute;
    const place = new Matrix4().compose(new Vector3(), new Quaternion(), new Vector3(1, wallHeight, 1));
    this.#walls.forEach((point, i) => {
      const shade = shadeAt(point, this.#map.at(point));
      const seen = shade.brightness > 0;
      const faded = fading && seen && isInFront(point, prospector);
      place.setPosition(point.x, 0, point.y);
      this.#wallMesh.setMatrixAt(i, seen && !faded ? place : hidden);
      this.#fadedWallMesh.setMatrixAt(i, faded ? place : hidden);
      wallShade.setXY(i, shade.brightness, shade.saturation);
      fadedShade.setXY(i, shade.brightness, shade.saturation);
    });

    for (const mesh of [this.#floorMesh, this.#wallMesh, this.#fadedWallMesh, this.#gridMesh]) {
      mesh.instanceMatrix.needsUpdate = true;
      (mesh.geometry.getAttribute('aShade') as InstancedBufferAttribute).needsUpdate = true;
    }

    for (const feature of this.#features) {
      const shade = shadeAt(feature.point, this.#map.at(feature.point));
      feature.object.visible = shade.brightness > 0;
      setShade(feature.shade, shade);
      const faded = feature.fades && fading && isInFront(feature.point, prospector);
      if (faded !== feature.faded) {
        feature.faded = faded;
        setSeeThrough(feature.object, faded);
      }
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
      if (tile.kind === 'door') object = doorModel(this.#palette, this.#doorFacing(point), wallHeight);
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
      this.#features.push({ point, object, shade, fades: tile.kind === 'door', faded: false });
    }
  }

  /** A door between walls to its east and west has its passage running north to south. */
  #doorFacing(point: Point): DoorFacing {
    const wallTo = (dx: number, dy: number): boolean => this.#map.at({ x: point.x + dx, y: point.y + dy }).kind === 'wall';
    return wallTo(-1, 0) || wallTo(1, 0) ? 'northSouth' : 'eastWest';
  }
}

/** Draw every part of an object see-through, or solid again. */
function setSeeThrough(object: Group, seeThrough: boolean): void {
  object.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      material.transparent = seeThrough;
      material.opacity = seeThrough ? VIEW.fadedOpacity : 1;
      material.depthWrite = !seeThrough;
      material.needsUpdate = true;
    }
  });
}

/** Give a geometry an aShade attribute for every copy, starting fully lit. */
function withShade(geometry: BufferGeometry, count: number): BufferGeometry {
  const values = new Float32Array(Math.max(1, count) * 2).fill(1);
  geometry.setAttribute('aShade', new InstancedBufferAttribute(values, 2));
  return geometry;
}

/** Whether a wall stands between the prospector and a camera looking from the south. */
function isInFront(wall: Point, prospector: Point): boolean {
  const ahead = wall.y - prospector.y;
  return ahead > 0 && ahead <= VIEW.fadeDepth && Math.abs(wall.x - prospector.x) <= VIEW.fadeAcross;
}
