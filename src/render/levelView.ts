import {
  BoxGeometry,
  Color,
  DataTexture,
  Euler,
  Group,
  LinearFilter,
  RedFormat,
  RGFormat,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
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
  type WallKind,
} from './models/features';
import { DugView } from './dugView';
import { addWear, makeWear } from './wear';
import type { FinishMap } from './finish';
import { doorRunsNorthSouth, lightSources, openField, planWalls, VOID, type OpenField, type WallBox } from './wallPlan';
import { StoneSet, bedGeometry, blockGeometry, pebbleGeometry, rockGeometry, slabGeometry } from './stoneSet';
import { blocksFor, damaged, hash, joinStrips, kerbsFor, pebblesFor, rocksFor, rubbleFor, squareArea, wallFaces, type FloorArea, type Stone, type WallFace } from './stonework';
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
const STONE = lookLab.stonework;
const WEAR = lookLab.wear;

/** How far walls reach below the floor's top, past the slabs and mortar. */
const FOOTING = SHAPE.footing;

/** How far below the wall tops the lid over deep rock lies, in squares. */
const LID_DROP = 0.004;


/** Squares that have a floor slab under them. */
const FLOORED = new Set(['floor', 'corridor', 'door', 'well', 'pillar']);

/** A feature that stands on one square, with its own shade. */
interface Feature {
  readonly point: Point;
  readonly object: Group;
  readonly shade: ShadeUniform;
}

/**
 * One set of wall blocks, drawn by one instanced mesh: the room walls, the corridor walls, or the
 * headers over doors. A header stands on its door's lintel and has no stones laid over its sides.
 */
interface WallSet {
  readonly kind: WallKind;
  readonly boxes: readonly WallBox[];
  readonly mesh: InstancedMesh;
  readonly header: boolean;
}

/** An open square of floor: tiled in a room, gravel in a corridor. Both carry grid lines. */
interface Slab {
  readonly point: Point;
  readonly gravel: boolean;
}

/** Every kind of stonework, each drawn by its own stone set. */
interface Stonework {
  /** The packed base of a corridor floor. */
  readonly gravelBed: StoneSet;
  readonly pebbles: StoneSet;
  /** The dark bed the kerb stones sit in, showing in the joints between them. */
  readonly kerbBed: StoneSet;
  readonly kerbs: StoneSet;
  /** Chunks of stone fallen from damaged walls. */
  readonly rubble: StoneSet;
  /** Blocks laid like brickwork on room walls. */
  readonly blocks: StoneSet;
  /** Rough rocks bedded into corridor walls. */
  readonly rocks: StoneSet;
}

/** What the level view needs to know each time it redraws its light. */
export interface LevelLight {
  /** What the viewer knows of each square. The level prototypes pass one that knows every square. */
  readonly sight: Pick<Sight, 'knowledge'>;
  readonly prospector: Point;
  readonly settings: LookSettings;
}

/**
 * The level's stone: every floor slab, wall and grid line, and the fixed
 * features: doors, stairs, the well and the chasm.
 *
 * Walls stand back from the floor by a share of a square, set in the data
 * file, and rock beside a corridor becomes the corridor's walls. A strip of
 * floor shows in front of each set-back wall: kerb stones in a room, gravel
 * in a corridor. Room walls are faced with blocks and corridor walls with
 * rough rock; each kind of stone is a StoneSet.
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
  readonly #stonework: Stonework;
  /** The wall faces that look onto floor, which the blocks and rocks are laid on. */
  readonly #faces: readonly WallFace[];
  /** The wall height the blocks and rocks were last laid for. */
  /** What the wall stones were last laid for: wall height, damage and rubble, so they are laid again only on a change. */
  #laidFor = '';
  /** How each square was made, and how damaged its stone is. */
  readonly #finish: FinishMap;
  /** The kerb stones as laid, before damage. */
  readonly #kerbStones: readonly Stone[];
  #features: Feature[] = [];
  /** How worn the level looks, shared by every material that wears. */
  readonly #wear = makeWear();
  /** The rock, floor and pillars of dug places. */
  readonly #dug: DugView;
  #palette: Palette;
  #featureKey = '';
  /**
   * A dark lid over rock that lies deeper than the walls' tops reach, so that from a low angle the rock reads as
   * solid, and nobody can see down into the passage behind it.
   */
  readonly #lid: InstancedMesh;

  constructor(map: TileMap, palette: Palette, settings: LookSettings, finish: FinishMap) {
    this.#map = map;
    this.#palette = palette;
    this.#finish = finish;
    // Dug floor is drawn by the dug view, uneven; built floor has slabs.
    for (const [point, tile] of map.each()) {
      if (FLOORED.has(tile.kind) && !(finish.isDugFloor(point) && tile.kind !== 'door')) this.#floors.push({ point, gravel: false });
    }
    // Rock beside dug floor is drawn by the dug view, so it has no blocks or strips here.
    const fullPlan = planWalls(map, SHAPE.setback, SHAPE.doorInset);
    const plan = {
      ...fullPlan,
      boxes: fullPlan.boxes.filter((box) => !finish.isDugRock(box.cell)),
      strips: fullPlan.strips.filter((strip) => !finish.isDugRock(strip.cell)),
    };
    // Rock that lines only built places is masonry, like a room's walls.
    const builtLike = (cell: Point): boolean => map.at(cell).kind === 'wall' || finish.isBuiltRock(cell);
    this.#faces = wallFaces(map, plan, (cell) => (builtLike(cell) ? 'room' : 'corridor'));

    // Gravel covers the strips beside corridor walls; kerbs line the strips beside masonry.
    const corridorStrips = plan.strips.filter((strip) => !builtLike(strip.cell));
    const roomStrips = plan.strips.filter((strip) => builtLike(strip.cell));
    const gravelAreas: FloorArea[] = [...this.#floors.filter((slab) => slab.gravel).map((slab) => squareArea(slab.point)), ...corridorStrips];
    const bed = (area: FloorArea, top: number, depth: number, tone: number): Stone => ({
      cell: area.cell,
      x: (area.west + area.east) / 2,
      y: top,
      z: (area.north + area.south) / 2,
      width: area.east - area.west,
      height: depth,
      depth: area.south - area.north,
      turn: 0,
      tilt: [0, 0],
      tone,
    });
    this.#stonework = {
      gravelBed: new StoneSet(bedGeometry(), (p) => p.corridor),
      pebbles: new StoneSet(pebbleGeometry(STONE.pebbleRoughness), (p) => p.corridor),
      kerbBed: new StoneSet(bedGeometry(), (p) => p.strip),
      kerbs: new StoneSet(slabGeometry(STONE.kerbBevel), (p) => p.strip),
      blocks: new StoneSet(blockGeometry(STONE.blockBevel), (p) => p.roomWall),
      rocks: new StoneSet(rockGeometry(STONE.rockRoughness), (p) => p.corridorWall),
      rubble: new StoneSet(rockGeometry(STONE.rockRoughness), (p) => p.roomWall),
    };
    const work = this.#stonework;
    work.gravelBed.setStones(gravelAreas.map((area) => bed(area, 0, STONE.gravelBedDepth, STONE.gravelBaseShade)), palette);
    work.pebbles.setStones(gravelAreas.flatMap((area) => pebblesFor(area, STONE)), palette);
    work.kerbBed.setStones(roomStrips.map((strip) => bed(strip, STONE.kerbBedTop, STONE.kerbBedDepth, SHAPE.mortarShade)), palette);
    this.#kerbStones = joinStrips(roomStrips).flatMap((strip) => kerbsFor(strip, STONE));
    for (const set of Object.values(work)) {
      set.wear(this.#wear);
      this.object.add(set.object);
    }

    const floorMaterial = new MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    shadeWithAttribute(floorMaterial);
    addWear(floorMaterial, this.#wear, 'surface');
    this.#floorMesh = new InstancedMesh(withShade(floorGeometry(settings.grid.gaps), this.#floors.length), floorMaterial, this.#floors.length);

    const mortarMaterial = new MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    shadeWithAttribute(mortarMaterial);
    addWear(mortarMaterial, this.#wear, 'surface');
    const mortarGeometry = new BoxGeometry(1, STONE.mortarDepth, 1);
    mortarGeometry.translate(0, STONE.mortarTop - STONE.mortarDepth / 2, 0);
    this.#mortarMesh = new InstancedMesh(withShade(mortarGeometry, this.#floors.length), mortarMaterial, this.#floors.length);

    this.#wallField = {
      uField: { value: fieldTexture(openField(map, plan, SHAPE.fieldPerSquare)) },
      uLight: { value: lightTexture(map.width, map.height) },
      uFieldSize: { value: new Vector3(map.width, map.height, SHAPE.fieldPerSquare) },
      uFadeTops: { value: 1 },
      uTopFade: { value: new Vector2(SHAPE.topLitEdge, SHAPE.topFadeLength) },
    };
    this.#dug = new DugView(map, finish, this.#wallField);
    this.#dug.wear(this.#wear);
    this.object.add(this.#dug.object);
    const wallMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    shadeWallWithField(wallMaterial, this.#wallField);
    addWear(wallMaterial, this.#wear, 'surface');
    // Room walls are built from wall squares; corridor walls from the rock beside a corridor.
    const wallSet = (kind: WallKind, boxes: readonly WallBox[], header: boolean): WallSet => ({
      kind,
      boxes,
      header,
      mesh: new InstancedMesh(withShade(wallGeometry(palette, kind), boxes.length), wallMaterial, boxes.length),
    });
    this.#wallSets = [
      wallSet('room', plan.boxes.filter((box) => builtLike(box.cell)), false),
      wallSet('corridor', plan.boxes.filter((box) => !builtLike(box.cell)), false),
      wallSet('room', plan.headers, true),
    ];

    this.#gridMaterial = new MeshBasicMaterial({ color: palette.grid, transparent: true, depthWrite: false });
    shadeWithAttribute(this.#gridMaterial);
    this.#gridMesh = new InstancedMesh(withShade(squareOutline(lookLab.dug.gridLineWidth), this.#floors.length), this.#gridMaterial, this.#floors.length);
    this.#gridMesh.renderOrder = 1;

    for (const mesh of [this.#floorMesh, this.#mortarMesh, this.#gridMesh, ...this.#wallSets.map((set) => set.mesh)]) {
      // The copies move about as the light changes, so three.js must not cull the mesh by its first copy's bounds.
      mesh.frustumCulled = false;
      this.object.add(mesh);
    }
    const deep: Point[] = [];
    for (const [point, tile] of map.each()) {
      if (tile.kind === 'rock' && !finish.isDugRock(point) && !finish.isBuiltRock(point)) deep.push(point);
    }
    this.#lid = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x000000 }), Math.max(1, deep.length));
    this.#lid.count = deep.length;
    const lidAt = new Matrix4();
    deep.forEach((point, i) => this.#lid.setMatrixAt(i, lidAt.makeTranslation(point.x, 0, point.y)));
    this.#lid.frustumCulled = false;
    this.object.add(this.#lid);
    this.setPalette(palette, settings);
  }

  /** Recolour everything for a new palette. */
  setPalette(palette: Palette, settings: LookSettings): void {
    this.#palette = palette;
    const floor = new Color(palette.floor);
    const floorAlt = new Color(palette.floorAlt);
    const corridor = new Color(palette.corridor);
    this.#floors.forEach(({ point, gravel }, i) => {
      // A gentle chequer of two stone tones, so the grid reads even with no lines, and each tile a shade of its own.
      const tone = 1 + (hash(point.x, point.y, 20) * 2 - 1) * STONE.tileTone;
      const colour = (gravel ? corridor : (point.x * 7 + point.y * 13) % 3 === 0 ? floorAlt : floor).clone().multiplyScalar(tone);
      this.#floorMesh.setColorAt(i, colour);
      this.#mortarMesh.setColorAt(i, colour.clone().multiplyScalar(SHAPE.mortarShade));
    });
    if (this.#floorMesh.instanceColor) this.#floorMesh.instanceColor.needsUpdate = true;
    if (this.#mortarMesh.instanceColor) this.#mortarMesh.instanceColor.needsUpdate = true;
    // The wall behind the stones is darker, so it reads as mortar in the joints.
    for (const set of this.#wallSets) paintWall(set.mesh.geometry, palette, set.kind, set.header ? 1 : STONE.mortarBehind);
    for (const set of Object.values(this.#stonework)) set.paint(palette);
    this.#dug.paint(palette);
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
    // The lid sits just under the tops, so where a top runs over it, the top shows.
    this.#lid.position.y = WALL_HEIGHTS[settings.walls.height] - LID_DROP;
    this.#wear.uDirt.value = settings.wear.dirt;
    this.#wear.uGrain.value = settings.wear.grain;
    this.#layWallStones(WALL_HEIGHTS[settings.walls.height], settings.wear);
    this.#dug.setGridStrength(settings.grid.lineStrength);
    this.#dug.rebuild(
      {
        ...settings.dug,
        wallHeight: WALL_HEIGHTS[settings.walls.height],
        setback: SHAPE.setback,
        footing: SHAPE.footing,
        perSquare: lookLab.dug.perSquare,
        wallRows: lookLab.dug.wallRows,
        floorPerSquare: lookLab.dug.floorPerSquare,
        noiseScale: lookLab.dug.noiseScale,
        floorNoiseScale: lookLab.dug.floorNoiseScale,
      },
      settings.pillar,
      this.#palette,
    );
    this.#rebuildFeatures(settings);
  }

  /** The height of the floor at a point, for anything standing on it. */
  groundAt(x: number, z: number): number {
    return this.#dug.groundAt(x, z);
  }

  /** Lay the blocks, rocks, kerbs and rubble again, for a new wall height or a new amount of damage or rubble. */
  #layWallStones(wallHeight: number, wear: LookSettings['wear']): void {
    const key = `${wallHeight}|${wear.damage}|${wear.rubble}`;
    if (key === this.#laidFor) return;
    this.#laidFor = key;
    const room = this.#faces.filter((face) => face.kind === 'room');
    const corridor = this.#faces.filter((face) => face.kind === 'corridor');
    const damageOf = (cell: Point): number => this.#finish.damageAt(cell) * wear.damage;
    const broken = (stones: readonly Stone[]): Stone[] => stones.flatMap((stone) => damaged(stone, damageOf(stone.cell), WEAR) ?? []);
    this.#stonework.blocks.setStones(broken(room.flatMap((face) => blocksFor(face, wallHeight, STONE))), this.#palette);
    this.#stonework.kerbs.setStones(broken(this.#kerbStones), this.#palette);
    const rubbleOf = (cell: Point): number => this.#finish.damageAt(cell) * wear.rubble;
    this.#stonework.rubble.setStones(room.flatMap((face) => rubbleFor(face, rubbleOf, WEAR)), this.#palette);
    this.#stonework.rocks.setStones(corridor.flatMap((face) => rocksFor(face, wallHeight, STONE)), this.#palette);
  }

  /** Redraw every square's light. */
  refresh(light: LevelLight): void {
    const { sight, prospector, settings } = light;
    const shadeAt = (point: Point, tile: Tile): Shade => shadeFor(tile, sight.knowledge(point), distance(point, prospector), settings);
    // A wall, or the header over a door, takes the light of the brightest square it may take light from.
    const wallLit = (point: Point, tile: Tile): Shade => {
      let best = shadeAt(point, tile);
      for (const source of lightSources(this.#map, point)) {
        const shade = shadeAt(source, this.#map.at(source));
        if (shade.brightness > best.brightness) best = shade;
      }
      return best;
    };
    const matrix = new Matrix4();
    const hidden = new Matrix4().makeScale(0, 0, 0);
    const tile = new Euler();
    const tileMatrix = new Matrix4();
    const tilePlace = new Vector3();
    const tileTurn = new Quaternion();
    const tileSize = new Vector3();

    const floorShade = this.#floorMesh.geometry.getAttribute('aShade') as InstancedBufferAttribute;
    const mortarShade = this.#mortarMesh.geometry.getAttribute('aShade') as InstancedBufferAttribute;
    const gridShade = this.#gridMesh.geometry.getAttribute('aShade') as InstancedBufferAttribute;
    this.#floors.forEach(({ point, gravel }, i) => {
      const shade = shadeAt(point, this.#map.at(point));
      const seen = shade.brightness > 0;
      // Each tile sits a hair higher or lower than its neighbours, as laid stone does. Corridors have gravel instead.
      const rise = (hash(point.x, point.y, 21) * 2 - 1) * STONE.tileRise;
      // A damaged tile tips, sinks, turns and shrinks, so its joints open up.
      const broken = this.#finish.damageAt(point) * settings.wear.damage;
      const spread = (salt: number): number => (hash(point.x, point.y, salt) * 2 - 1) * broken;
      tile.set(spread(22) * WEAR.tileTilt, spread(23) * WEAR.tileTwist, spread(24) * WEAR.tileTilt);
      const shrink = 1 - hash(point.x, point.y, 25) * broken * WEAR.tileShrink;
      const sink = hash(point.x, point.y, 26) * broken * WEAR.tileSink;
      tileMatrix.compose(tilePlace.set(point.x, rise - sink, point.y), tileTurn.setFromEuler(tile), tileSize.set(shrink, 1, shrink));
      this.#floorMesh.setMatrixAt(i, seen && !gravel ? tileMatrix : hidden);
      this.#mortarMesh.setMatrixAt(i, seen && !gravel ? matrix.makeTranslation(point.x, rise, point.y) : hidden);
      mortarShade.setXY(i, shade.brightness, shade.saturation);
      this.#gridMesh.setMatrixAt(i, seen ? matrix.makeTranslation(point.x, gravel ? STONE.gravelGridLift : 0.004, point.y) : hidden);
      floorShade.setXY(i, shade.brightness, shade.saturation);
      gridShade.setXY(i, shade.brightness, shade.saturation);
    });

    const wallHeight = WALL_HEIGHTS[settings.walls.height];
    const place = new Matrix4();
    const centre = new Vector3();
    const size = new Vector3();
    const upright = new Quaternion();
    // A header stands on the lintel. A wall too low to span the doorway has none.
    const headerBottom = SHAPE.doorHeight + SHAPE.lintelHeight;
    for (const { boxes, mesh, header } of this.#wallSets) {
      const wallShade = mesh.geometry.getAttribute('aShade') as InstancedBufferAttribute;
      // Walls reach a little below the floor, so the edges of the slabs under them never peek out.
      const bottom = header ? headerBottom : -FOOTING;
      const shown = wallHeight - bottom > 0.001;
      boxes.forEach((box, i) => {
        const shade = wallLit(box.cell, this.#map.at(box.cell));
        centre.set((box.west + box.east) / 2, bottom, (box.north + box.south) / 2);
        size.set(box.east - box.west, wallHeight - bottom, box.south - box.north);
        mesh.setMatrixAt(i, shown && shade.brightness > 0 ? place.compose(centre, upright, size) : hidden);
        wallShade.setXY(i, shade.brightness, shade.saturation);
      });
    }

    for (const mesh of [this.#floorMesh, this.#mortarMesh, this.#gridMesh, ...this.#wallSets.map((set) => set.mesh)]) {
      mesh.instanceMatrix.needsUpdate = true;
      (mesh.geometry.getAttribute('aShade') as InstancedBufferAttribute).needsUpdate = true;
    }

    const shadeOfCell = (cell: Point): Shade => wallLit(cell, this.#map.at(cell));
    // Every square's light, for the wall tops to blend between.
    const lightMap = this.#wallField.uLight.value as DataTexture;
    const bytes = lightMap.image.data as Uint8Array;
    for (const [point] of this.#map.each()) {
      const shade = shadeOfCell(point);
      const k = (point.y * this.#map.width + point.x) * 2;
      bytes[k] = Math.min(255, Math.round((shade.brightness / 2) * 255));
      bytes[k + 1] = Math.round(Math.min(1, shade.saturation) * 255);
    }
    lightMap.needsUpdate = true;
    for (const set of Object.values(this.#stonework)) set.shade(shadeOfCell);
    this.#dug.pebbles.shade(shadeOfCell);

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
      if (tile.kind === 'door') object = doorModel(this.#palette, this.#doorFacing(point), {
          wallHeight,
          openingHeight: SHAPE.doorHeight,
          setback: SHAPE.setback,
          inset: SHAPE.doorInset,
          lintelHeight: SHAPE.lintelHeight,
          jamb: SHAPE.doorJamb,
          lintelOverhang: SHAPE.lintelOverhang,
          leafHeight: SHAPE.doorLeafHeight,
        });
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
    return doorRunsNorthSouth(this.#map, point) ? 'northSouth' : 'eastWest';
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

/** A texture of one sample a square, which the level fills with each square's light as it redraws. */
function lightTexture(width: number, height: number): DataTexture {
  const texture = new DataTexture(new Uint8Array(width * height * 2), width, height, RGFormat);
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
