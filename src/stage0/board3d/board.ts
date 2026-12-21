import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  HemisphereLight,
  InstancedMesh,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  Object3D,
  OctahedronGeometry,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PointLight,
  Raycaster,
  Scene,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
} from 'three';
import board from '../../data/board3d.json';
import feedback from '../../data/feedback.json';
import { haloOf } from '../../play/halos';
import { type Motion, NO_MOTION, along } from '../../play/motion';
import type { Who } from '../../rules/game/events';
import type { Game } from '../../rules/game/game';
import type { Item } from '../../rules/game/items';
import type { Level } from '../../rules/game/level';
import { key, type Point } from '../../rules/grid';
import { TILES, itemColour, monsterColour, remembered, shade } from '../colours';
import { GEAR, gearName } from '../gear';
import { type MapView, type Marks, reducedMotion } from '../mapView';
import { creatureTexture, forgetPictures, gearTexture } from './pictures';

/**
 * The 3D view: the level as a low-poly board seen from the south, above and
 * behind the prospector, like a board game on the table. It draws exactly
 * what the classic view draws, by the same rules: squares in sight in full
 * colour, remembered squares dim and colourless, unknown squares black, and
 * monsters only while seen. Creatures stand on round bases as stand-in
 * figures showing their classic pictures; the real figures come later.
 *
 * Most of the board is drawn by instanced meshes, one per kind of block, so
 * a whole level is a few dozen draw calls. Nothing is drawn between turns
 * unless something moves, which keeps phones cool.
 */

const S = TILES.squares;
const CAM = board.camera;
const H = board.heights;
const FIG = board.figure;
const RAD = Math.PI / 180;

/** Copies each block batch starts with; a batch doubles if a level needs more. */
const MOST = 1024;

/** A colour from the tiles file, which may be written as rgba(), for a material. */
function colourOf(css: string): Color {
  const rgba = /^rgba?\(([^)]+)\)$/.exec(css);
  if (rgba) {
    const [r, g, b] = rgba[1]!.split(',').map((n) => Number(n.trim()));
    return new Color(`rgb(${r},${g},${b})`);
  }
  return new Color(css);
}

/** One kind of block, drawn as many copies by one instanced mesh, refilled each turn. It grows if a level needs more copies. */
class Batch {
  mesh: InstancedMesh;
  #count = 0;
  static readonly #place = new Object3D();
  static readonly #colour = new Color();

  constructor(geometry: BufferGeometry, material: Material, most = MOST) {
    this.mesh = Batch.#make(geometry, material, most);
  }

  static #make(geometry: BufferGeometry, material: Material, most: number): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, most);
    mesh.count = 0;
    // Copies move every turn, so their bounds are not kept.
    mesh.frustumCulled = false;
    return mesh;
  }

  start(): void {
    this.#count = 0;
  }

  /** Add a copy at x, y, z, turned about the up axis by turn and tipped about the north axis by tip. */
  add(x: number, y: number, z: number, colour: string, turn = 0, scale: readonly [number, number, number] = [1, 1, 1], tip = 0): void {
    if (this.#count >= this.mesh.instanceMatrix.count) this.#grow();
    const p = Batch.#place;
    p.position.set(x, y, z);
    p.rotation.set(0, turn, tip);
    p.scale.set(scale[0], scale[1], scale[2]);
    p.updateMatrix();
    this.mesh.setMatrixAt(this.#count, p.matrix);
    this.mesh.setColorAt(this.#count, Batch.#colour.set(colour));
    this.#count++;
  }

  finish(): void {
    this.mesh.count = this.#count;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  /** Swap in a mesh twice the size, keeping the copies so far, in the same place in the scene. */
  #grow(): void {
    const old = this.mesh;
    const mesh = Batch.#make(old.geometry, old.material as Material, old.instanceMatrix.count * 2);
    mesh.instanceMatrix.array.set(old.instanceMatrix.array);
    if (old.instanceColor) {
      mesh.setColorAt(0, Batch.#colour.set(0xffffff));
      mesh.instanceColor!.array.set(old.instanceColor.array);
    }
    old.parent?.add(mesh);
    old.removeFromParent();
    old.dispose();
    this.mesh = mesh;
  }
}

/** A creature on the board: a round base with a rim in its colour, its picture standing on it, a halo and a health bar. */
interface Figure {
  readonly group: Group;
  readonly lift: Group;
  readonly rim: Mesh<TorusGeometry, MeshBasicMaterial>;
  readonly base: Mesh<CylinderGeometry, MeshBasicMaterial>;
  readonly standee: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly halo: Mesh<TorusGeometry, MeshBasicMaterial>;
  readonly bar: Group;
  /** An unseen block round the picture, so a tap on the figure picks its square. */
  readonly hit: Mesh<BoxGeometry, MeshBasicMaterial>;
  readonly barFront: Mesh<BoxGeometry, MeshBasicMaterial>;
  readonly barBack: Mesh<BoxGeometry, MeshBasicMaterial>;
  /** The square it stands on once the turn's motion ends. */
  at: Point;
  used: boolean;
}

/** A short movement played on top of where a figure stands: a lunge, or a vanish. */
interface Effect {
  readonly start: number;
  readonly ms: number;
  readonly step: (part: number) => void;
  readonly end: () => void;
}

export class Board3D implements MapView {
  readonly canvas: HTMLCanvasElement;
  pictures = true;
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #camera = new PerspectiveCamera();
  /** The camera as it will stand once a glide ends: pop-ups and words are placed by it. */
  readonly #settledCamera = new PerspectiveCamera();
  readonly #lantern: PointLight;
  readonly #batches: Record<string, Batch>;
  readonly #decals: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  readonly #figures = new Map<Who, Figure>();
  readonly #effects: Effect[] = [];
  readonly #resize: ResizeObserver;
  #tile = 32;
  #aspect = 1;
  #zoom = 1;
  #pan = { x: 0, z: 0 };
  #followed: Point | null = null;
  /** Where the camera looks now, and where it looked when the turn's glide began. */
  #look = new Vector3();
  #lookFrom: Vector3 | null = null;
  #lookTo = new Vector3();
  #motion: Motion = NO_MOTION;
  #motionStart = 0;
  #motionMs = 0;
  #last: { game: Game; marks: Marks } | null = null;
  #frame = 0;
  #depth = -1;

  constructor(host: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'map3d';
    this.canvas.setAttribute('aria-hidden', 'true');
    // Throws where the device has no WebGL; the switch then keeps the classic view. The canvas joins the page only once it works.
    this.#renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'low-power' });
    host.insertBefore(this.canvas, host.firstChild);
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, board.pixelRatio));
    this.#scene.background = new Color(TILES.squares.rock);

    const light = board.light;
    this.#scene.add(new HemisphereLight(0xffffff, new Color(light.skyGround), light.sky * Math.PI));
    const sun = new DirectionalLight(0xffffff, light.sun * Math.PI);
    sun.position.set(light.sunFrom[0]!, light.sunFrom[1]!, light.sunFrom[2]!);
    this.#scene.add(sun);
    this.#lantern = new PointLight(new Color(light.lantern), light.lanternStrength, light.lanternReach, light.lanternFalloff);
    this.#scene.add(this.#lantern);

    const lit = (): MeshLambertMaterial => new MeshLambertMaterial();
    const glow = (): MeshBasicMaterial => new MeshBasicMaterial();
    const floorSize = 1 - H.floorGap;
    this.#batches = {
      floor: new Batch(new BoxGeometry(floorSize, H.floor, floorSize).translate(0, -H.floor / 2, 0), lit()),
      wall: new Batch(new BoxGeometry(1, H.wall, 1).translate(0, H.wall / 2, 0), lit()),
      post: new Batch(new BoxGeometry(0.14, H.wall, 0.14).translate(0, H.wall / 2, 0), lit(), 512),
      lintel: new Batch(new BoxGeometry(1, 0.12, 0.16).translate(0, H.wall - 0.06, 0), lit(), 256),
      arm: new Batch(new BoxGeometry(0.07, 0.4, 0.07).translate(0, 0.2, 0), lit(), 64),
      step: new Batch(new BoxGeometry(0.8, 0.1, 0.26), lit(), 256),
      bar: new Batch(new BoxGeometry(0.06, H.wall, 0.06).translate(0, H.wall / 2, 0), lit(), 512),
      slab: new Batch(new BoxGeometry(0.4, H.obelisk, 0.1).translate(0, H.obelisk / 2, 0), lit(), 64),
      rim: new Batch(new BoxGeometry(0.47, H.obelisk + 0.07, 0.05).translate(0, (H.obelisk + 0.07) / 2, 0), glow(), 64),
      wellRing: new Batch(new CylinderGeometry(0.38, 0.4, 0.2, 12, 1, true).translate(0, 0.1, 0), new MeshLambertMaterial({ side: DoubleSide }), 64),
      water: new Batch(new CylinderGeometry(0.33, 0.33, 0.02, 12).translate(0, 0.12, 0), glow(), 64),
      ring: new Batch(new TorusGeometry(0.32, 0.05, 8, 24).rotateX(Math.PI / 2).translate(0, 0.05, 0), glow(), 64),
      altar: new Batch(new BoxGeometry(0.7, 0.35, 0.4).translate(0, 0.175, 0), lit(), 64),
      scenery: new Batch(new BoxGeometry(0.5, 0.75, 0.5).translate(0, 0.375, 0), lit(), 256),
      line: new Batch(new BoxGeometry(1, 0.02, 0.06), glow(), 1024),
      stone: new Batch(new DodecahedronGeometry(0.12).scale(1, 0.7, 1).translate(0, 0.08, 0), lit(), 512),
      potion: new Batch(new CylinderGeometry(0.13, 0.15, 0.24, 8).translate(0, 0.12, 0), lit(), 256),
      neck: new Batch(new CylinderGeometry(0.05, 0.05, 0.1, 6).translate(0, 0.28, 0), lit(), 256),
      scroll: new Batch(new BoxGeometry(0.4, 0.06, 0.26).translate(0, 0.03, 0), lit(), 256),
      wand: new Batch(new CylinderGeometry(0.03, 0.03, 0.62, 6).rotateZ(Math.PI / 2).translate(0, 0.04, 0), lit(), 256),
      band: new Batch(new TorusGeometry(0.13, 0.04, 6, 14).rotateX(Math.PI / 2).translate(0, 0.04, 0), lit(), 256),
      gem: new Batch(new OctahedronGeometry(0.22).scale(1, 1.3, 1).translate(0, 0.3, 0), new MeshPhongMaterial({ shininess: 90, specular: 0xffffff }), 256),
      lump: new Batch(new DodecahedronGeometry(0.16).scale(1, 0.7, 1).translate(0, 0.1, 0), lit(), 256),
      chain: new Batch(new TorusGeometry(0.15, 0.025, 6, 16).rotateX(Math.PI / 2).translate(0, 0.03, 0), lit(), 32),
    };
    for (const b of Object.values(this.#batches)) this.#scene.add(b.mesh);

    this.#fit();
    this.#resize = new ResizeObserver(() => {
      const last = this.#last;
      if (last) this.draw(last.game, last.marks);
    });
    this.#resize.observe(this.canvas);
  }

  get tileSize(): number {
    return this.#tile;
  }

  squareAt(clientX: number, clientY: number, level: Level): Point | null {
    const box = this.canvas.getBoundingClientRect();
    const pointer = new Vector2(((clientX - box.left) / box.width) * 2 - 1, -(((clientY - box.top) / box.height) * 2 - 1));
    const ray = new Raycaster();
    ray.setFromCamera(pointer, this.#camera);
    // A tap on a figure picks the square it stands on; anywhere else, the square of floor under the tap.
    const shown = [...this.#figures.values()].filter((f) => f.used && f.group.visible);
    const figure = ray.intersectObjects(shown.map((f) => f.hit), false)[0];
    if (figure) {
      const f = shown.find((x) => x.hit === figure.object);
      if (f && level.inside(f.at)) return { ...f.at };
    }
    const hit = ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
    if (!hit) return null;
    const at = { x: Math.round(hit.x), y: Math.round(hit.z) };
    return level.inside(at) ? at : null;
  }

  pageOf(at: Point): { x: number; y: number } {
    const box = this.canvas.getBoundingClientRect();
    // The floor at the square's centre, so a tap there picks the same square.
    const p = new Vector3(at.x, 0, at.y).project(this.#settledCamera);
    return { x: box.left + ((p.x + 1) / 2) * box.width, y: box.top + ((1 - p.y) / 2) * box.height };
  }

  pan(dx: number, dy: number): void {
    this.#pan = { x: this.#pan.x - dx / this.#tile, z: this.#pan.z - dy / this.#tile };
  }

  zoom(by: number): void {
    this.#zoom = Math.max(CAM.leastZoom, Math.min(CAM.mostZoom, this.#zoom * by));
  }

  slide(motion: Motion, ms: number): void {
    this.#motion = motion;
    this.#motionMs = ms;
    this.#motionStart = performance.now();
    this.#lookFrom = this.#look.clone();
  }

  lunge(who: string, from: Point, to: Point, delayMs: number, ms: number): boolean {
    // With reduced motion asked for, a blow shows only its word, as in the classic view.
    if (reducedMotion()) return true;
    const figure = this.#figures.get(who as Who);
    if (!figure?.used) return false;
    const dx = (to.x - from.x) * feedback.lungeShare;
    const dz = (to.y - from.y) * feedback.lungeShare;
    this.#effect(delayMs, ms, (part) => {
      // Out fast to the peak, then back, timed as the classic view's lunge.
      const peak = feedback.lungePeak;
      const out = part < peak ? part / peak : (1 - part) / (1 - peak);
      figure.lift.position.set(dx * out, 0, dz * out);
    }, () => figure.lift.position.set(0, 0, 0));
    return true;
  }

  vanish(at: Point, kind: string, letter: string, ms: number): boolean {
    const ghost = this.#makeFigure();
    this.#dress(ghost, kind, letter, monsterColour(kind), TILES.marks.badge);
    ghost.group.position.set(at.x, 0, at.y);
    this.#scene.add(ghost.group);
    const still = reducedMotion();
    this.#effect(0, ms, (part) => {
      if (still) {
        // With reduced motion asked for, the figure fades where it stood.
        ghost.group.traverse((o) => {
          if (!(o instanceof Mesh)) return;
          const m = o.material as Material;
          m.transparent = true;
          m.opacity = 1 - part;
        });
        return;
      }
      const s = Math.max(0.001, 1 - part);
      ghost.group.scale.set(s, s, s);
      ghost.group.rotation.y = part * Math.PI;
    }, () => {
      this.#scene.remove(ghost.group);
      this.#disposeFigure(ghost);
    });
    return true;
  }

  dispose(): void {
    cancelAnimationFrame(this.#frame);
    this.#resize.disconnect();
    this.#scene.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: Material) => m.dispose());
      }
    });
    for (const b of Object.values(this.#batches)) b.mesh.dispose();
    forgetPictures();
    this.#renderer.dispose();
    this.#renderer.forceContextLoss();
    this.canvas.remove();
  }

  draw(game: Game, marks: Marks = {}): void {
    // A new level starts clean: no lunge or kill from the old one plays on it.
    if (game.depth !== this.#depth) {
      this.#depth = game.depth;
      for (const e of this.#effects.splice(0)) e.end();
    }
    this.#last = { game, marks };
    this.#fit();
    this.#build(game, marks);
    this.#cast(game);
    this.#placeCamera(game, marks);
    this.#frameDraw();
  }

  // ---- The board ----

  /** Lay out every square the player knows, and what lies on it, from the game as it stands. */
  #build(game: Game, marks: Marks): void {
    const b = this.#batches;
    for (const batch of Object.values(b)) batch.start();
    for (const d of this.#decals) d.visible = false;
    let decals = 0;
    const level = game.level;
    const pos = game.prospector.pos;
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const at = { x, y };
        const k = key(at);
        const inSight = game.visible.has(k);
        const known = level.seen.has(k);
        if (level.detectedStones.has(k) && !(inSight && level.itemsAt(at).length > 0)) b.stone!.add(x, 0, y, remembered(TILES.marks.detectedStone));
        if (!known && !inSight) continue;
        const colour = (hex: string): string => (inSight ? hex : remembered(hex));
        this.#square(game, at, colour);
        const isProspector = x === pos.x && y === pos.y;
        const trap = level.traps.get(k);
        if ((trap?.found || (level.digs.get(k) ?? 0) > 0) && !isProspector) {
          b.line!.add(x, 0.01, y, colour(S.trap), Math.PI / 4, [0.6, 1, 1.4]);
          b.line!.add(x, 0.01, y, colour(S.trap), -Math.PI / 4, [0.6, 1, 1.4]);
        }
        if (inSight && level.webs.has(k)) for (let i = 0; i < 4; i++) b.line!.add(x, 0.02, y, colour(S.web), (i * Math.PI) / 4, [0.85, 1, 0.5]);
        if (inSight && !isProspector) {
          const items = level.itemsAt(at);
          const top = items[items.length - 1];
          if (top) decals = this.#item(at, top, itemColour(top, game), decals);
        }
      }
    }
    if (marks.hover) this.#outline(marks.hover, TILES.marks.hover);
    if (marks.target) this.#outline(marks.target, TILES.marks.target);
    for (const batch of Object.values(b)) batch.finish();
  }

  #square(game: Game, at: Point, colour: (hex: string) => string): void {
    const b = this.#batches;
    const level = game.level;
    const { x, y } = at;
    const square = level.square(at);
    const floor = level.room(at) >= 0 && level.lit(at) ? S.litFloor : square === 'corridor' ? S.passage : S.darkFloor;
    // A door or gate runs along the wall it stands in.
    const acrossX = (): boolean => {
      const wallish = (p: Point): boolean => ['wall', 'secretDoor', 'lever'].includes(level.inside(p) ? level.square(p) : 'rock');
      return wallish({ x: x - 1, y }) || wallish({ x: x + 1, y });
    };
    switch (square) {
      case 'rock':
        return;
      case 'wall':
      case 'secretDoor':
        b.wall!.add(x, 0, y, colour(S.wall));
        return;
      case 'lever':
        b.wall!.add(x, 0, y, colour(S.wall));
        b.arm!.add(x, H.wall * 0.3, y + 0.53, colour(S.lever), 0, [1, 1, 1], -0.5);
        return;
      case 'floor':
      case 'corridor':
        b.floor!.add(x, 0, y, colour(floor));
        return;
      case 'door':
      case 'ironDoor': {
        const frame = square === 'ironDoor' ? S.portcullis : S.doorEdge;
        b.floor!.add(x, 0, y, colour(square === 'ironDoor' ? shade(S.portcullis, -0.5) : S.door));
        const turn = acrossX() ? 0 : Math.PI / 2;
        const [ox, oz] = turn === 0 ? [0.43, 0] : [0, 0.43];
        b.post!.add(x - ox, 0, y - oz, colour(frame));
        b.post!.add(x + ox, 0, y + oz, colour(frame));
        b.lintel!.add(x, 0, y, colour(frame), turn);
        return;
      }
      case 'stairsUp':
      case 'stairsDown': {
        b.floor!.add(x, 0, y, colour(S.stairs));
        if (square === 'stairsUp') {
          for (let i = 0; i < 3; i++) b.step!.add(x, 0.05 + i * 0.1, y + 0.27 - i * 0.27, colour(S.stairs), 0, [1, 1 + i * 2, 1]);
        } else {
          b.step!.add(x, 0.005, y, colour(S.stairsMark), 0, [0.95, 0.1, 2.6]);
          for (let i = 0; i < 2; i++) b.step!.add(x, 0.012, y - 0.1 + i * 0.25, colour(shade(S.stairs, -0.35)), 0, [0.85, 0.1, 0.25]);
        }
        return;
      }
      case 'chasm':
        b.floor!.add(x, -H.chasmDrop, y, S.chasm);
        this.#outline(at, colour(S.chasmRim), 0.84);
        return;
      case 'portcullis': {
        b.floor!.add(x, 0, y, colour(floor));
        const open = level.gates.get(key(at))?.open ?? false;
        const turn = acrossX() ? 0 : Math.PI / 2;
        for (let i = -1.5; i <= 1.5; i++) {
          const along = i * 0.2;
          b.bar!.add(x + (turn === 0 ? along : 0), open ? H.wall * 0.75 : 0, y + (turn === 0 ? 0 : along), colour(S.portcullis), 0, [1, open ? 0.3 : 1, 1]);
        }
        return;
      }
      case 'obelisk': {
        b.floor!.add(x, 0, y, colour(floor));
        const read = level.obelisks.get(key(at))?.read ?? false;
        b.slab!.add(x, 0, y, colour(S.obelisk));
        b.rim!.add(x, 0, y - 0.03, colour(read ? S.obeliskRead : S.obeliskRim));
        return;
      }
      case 'well': {
        b.floor!.add(x, 0, y, colour(floor));
        const dry = (level.wells.get(key(at))?.drinks ?? 0) <= 0;
        b.wellRing!.add(x, 0, y, colour(shade(S.wall, 0.2)));
        b.water!.add(x, 0, y, colour(dry ? S.dryWell : S.well));
        return;
      }
      case 'portal':
        b.floor!.add(x, 0, y, colour(floor));
        b.ring!.add(x, 0, y, colour(game.amuletTaken ? S.portal : shade(S.portal, -0.5)));
        return;
      case 'altar':
        b.floor!.add(x, 0, y, colour(floor));
        b.altar!.add(x, 0, y, colour(S.altar));
        return;
      case 'scenery':
        b.floor!.add(x, 0, y, colour(floor));
        b.scenery!.add(x, 0, y, colour(S.scenery));
        return;
    }
  }

  /** The top item on a square. Gear lies as its picture; everything else is a small model. Returns how many pictures are in use. */
  #item(at: Point, item: Item, colour: string, decals: number): number {
    const b = this.#batches;
    const { x, y } = at;
    switch (item.kind) {
      case 'potion':
        b.potion!.add(x, 0, y, colour);
        b.neck!.add(x, 0, y, colour);
        return decals;
      case 'scroll':
        b.scroll!.add(x, 0, y, colour, 0.3);
        return decals;
      case 'wand':
        b.wand!.add(x, 0, y, colour, 0.8);
        return decals;
      case 'ring':
        b.band!.add(x, 0, y, colour);
        return decals;
      case 'gem':
      case 'glass':
        b.gem!.add(x, 0, y, colour, 0.4);
        return decals;
      case 'rock':
      case 'touchstone':
        b.lump!.add(x, 0, y, colour);
        return decals;
      case 'amulet':
        b.chain!.add(x, 0, y, colour);
        b.gem!.add(x, -0.15, y + 0.12, colour, 0, [0.5, 0.4, 0.5]);
        return decals;
      default: {
        const name = gearName(item.kind, item.type);
        const parts = name ? GEAR[name] : undefined;
        if (!name || !parts) {
          b.lump!.add(x, 0, y, colour);
          return decals;
        }
        const decal = this.#decals[decals] ?? this.#makeDecal();
        const map = gearTexture(name, parts, colour);
        if (decal.material.map !== map) {
          // A material is rebuilt only when it gains a picture for the first time; a new picture just swaps in.
          if (!decal.material.map) decal.material.needsUpdate = true;
          decal.material.map = map;
        }
        decal.position.set(x, 0.015, y);
        decal.visible = true;
        return decals + 1;
      }
    }
  }

  #makeDecal(): Mesh<PlaneGeometry, MeshBasicMaterial> {
    const decal = new Mesh(new PlaneGeometry(0.8, 0.8).rotateX(-Math.PI / 2), new MeshBasicMaterial({ transparent: true, alphaTest: 0.2 }));
    this.#decals.push(decal);
    this.#scene.add(decal);
    return decal;
  }

  /** A thin frame round a square on the floor. */
  #outline(at: Point, css: string, size = 1): void {
    const line = this.#batches.line!;
    const c = `#${colourOf(css).getHexString()}`;
    const h = size / 2;
    line.add(at.x, 0.02, at.y - h, c, 0, [size, 1, 1]);
    line.add(at.x, 0.02, at.y + h, c, 0, [size, 1, 1]);
    line.add(at.x - h, 0.02, at.y, c, Math.PI / 2, [size, 1, 1]);
    line.add(at.x + h, 0.02, at.y, c, Math.PI / 2, [size, 1, 1]);
  }

  // ---- The figures ----

  /** Stand up the prospector and every monster the classic view would show, by the same rules. */
  #cast(game: Game): void {
    for (const f of this.#figures.values()) f.used = false;
    const level = game.level;
    const seeingThings = game.prospector.conditions.hallucinating > 0;
    const moving = (who: Who): boolean => this.#motion.ways.has(who) || this.#motion.fades.has(who);
    const stand = (who: Who, kind: string, letter: string, colour: string, badge: string, at: Point): Figure => {
      let f = this.#figures.get(who);
      if (!f) {
        f = this.#makeFigure();
        this.#figures.set(who, f);
        this.#scene.add(f.group);
      }
      this.#dress(f, kind, letter, colour, badge);
      f.at = { ...at };
      f.used = true;
      return f;
    };
    const p = stand('prospector', 'prospector', '@', TILES.prospector, TILES.marks.prospectorBadge, game.prospector.pos);
    p.halo.visible = false;
    p.bar.visible = false;
    for (const m of level.monsters) {
      if (!m.alive) continue;
      const k = key(m.pos);
      const shown = (game.visible.has(k) || game.monstersDetected) && game.sees(m);
      if (!shown && !moving(m.id)) continue;
      const f = stand(m.id, m.kind, m.def.letter, monsterColour(m.kind), TILES.marks.badge, m.pos);
      // Seeing things, the prospector cannot trust a halo either.
      const halo = seeingThings ? null : haloOf(m);
      f.halo.visible = halo !== null;
      if (halo) f.halo.material.color.set(halo.colour);
      // Monster Lore has told the prospector its health, so a bar shows it.
      f.bar.visible = Boolean(m.lore);
      if (m.lore) {
        const share = Math.max(0, Math.min(1, m.health / m.maxHealth));
        f.barFront.scale.x = Math.max(0.001, share);
        f.barFront.position.x = -(1 - share) * 0.35;
        f.barFront.material.color.set(share < feedback.lowHealth ? feedback.colours.healthBarLow : feedback.colours.healthBar);
      }
    }
    for (const [who, f] of this.#figures) {
      f.group.visible = f.used;
      if (!f.used && who !== 'prospector') {
        this.#scene.remove(f.group);
        this.#disposeFigure(f);
        this.#figures.delete(who);
      }
    }
  }

  #makeFigure(): Figure {
    const group = new Group();
    const lift = new Group();
    group.add(lift);
    const base = new Mesh(new CylinderGeometry(FIG.baseRadius, FIG.baseRadius, FIG.baseHeight, 20).translate(0, FIG.baseHeight / 2, 0), new MeshBasicMaterial());
    const rim = new Mesh(new TorusGeometry(FIG.baseRadius, 0.035, 6, 24).rotateX(Math.PI / 2).translate(0, FIG.baseHeight, 0), new MeshBasicMaterial());
    const standee = new Mesh(
      new PlaneGeometry(FIG.size, FIG.size).translate(0, FIG.size / 2, 0),
      new MeshBasicMaterial({ transparent: true, alphaTest: 0.15 }),
    );
    standee.position.y = FIG.baseHeight;
    standee.rotation.x = -FIG.lean * RAD;
    const halo = new Mesh(new TorusGeometry(FIG.baseRadius + 0.08, 0.05, 6, 28).rotateX(Math.PI / 2).translate(0, 0.03, 0), new MeshBasicMaterial());
    const bar = new Group();
    const barBack = new Mesh(new BoxGeometry(0.72, 0.07, 0.02), new MeshBasicMaterial({ color: new Color(feedback.colours.healthBarBack) }));
    const barFront = new Mesh(new BoxGeometry(0.7, 0.05, 0.03), new MeshBasicMaterial());
    bar.add(barBack, barFront);
    bar.position.set(0, FIG.baseHeight + FIG.size * Math.cos(FIG.lean * RAD) + 0.08, -Math.sin(FIG.lean * RAD) * FIG.size);
    bar.rotation.x = -FIG.lean * RAD;
    const hit = new Mesh(new BoxGeometry(0.7, FIG.size * 0.85, 0.3).translate(0, (FIG.size * 0.85) / 2, 0), new MeshBasicMaterial({ visible: false }));
    hit.rotation.x = -FIG.lean * RAD;
    lift.add(base, rim, standee, bar, hit);
    group.add(halo);
    return { group, lift, base, rim, standee, halo, bar, hit, barFront, barBack, at: { x: 0, y: 0 }, used: false };
  }

  /** Give a figure its picture and colours. */
  #dress(f: Figure, kind: string, letter: string, colour: string, badge: string): void {
    const map: CanvasTexture = creatureTexture(kind, letter, colour, this.pictures);
    if (f.standee.material.map !== map) {
      f.standee.material.map = map;
      f.standee.material.needsUpdate = true;
    }
    f.rim.material.color.set(colour);
    f.base.material.color.set(badge);
  }

  #disposeFigure(f: Figure): void {
    f.group.traverse((o) => {
      if (o instanceof Mesh) {
        o.geometry.dispose();
        (o.material as Material).dispose();
      }
    });
  }

  // ---- The camera and drawing ----

  /** Decide where the camera should end up: on the prospector, or on the look cursor, plus any pan. */
  #placeCamera(game: Game, marks: Marks): void {
    const pos = game.prospector.pos;
    if (!this.#followed || this.#followed.x !== pos.x || this.#followed.y !== pos.y) this.#pan = { x: 0, z: 0 };
    this.#followed = { ...pos };
    const level = game.level;
    let x = pos.x + this.#pan.x;
    let z = pos.y + this.#pan.z;
    if (marks.focus) {
      // The look cursor moves the view only as far as it takes to keep the cursor in view.
      const reach = (CAM.squaresTall / this.#zoom) * CAM.cursorReach;
      if (Math.abs(marks.focus.x - x) > reach * this.#aspect) x = marks.focus.x - Math.sign(marks.focus.x - x) * reach * this.#aspect;
      if (Math.abs(marks.focus.y - z) > reach) z = marks.focus.y - Math.sign(marks.focus.y - z) * reach;
      this.#pan = { x: x - pos.x, z: z - pos.y };
    }
    // A pan may not take the level wholly out of view.
    x = Math.max(0, Math.min(level.width - 1, x));
    z = Math.max(0, Math.min(level.height - 1, z));
    this.#lookTo.set(x, 0, z);
    if (!this.#lookFrom || this.#motion === NO_MOTION || this.#motion.viewJumps) this.#lookFrom = this.#lookTo.clone();
    this.#aim(this.#settledCamera, this.#lookTo);
    // How big a square looks near the middle of the view, for words and pans.
    const a = this.pageOf({ x: Math.round(x), y: Math.round(z) });
    const c = this.pageOf({ x: Math.round(x) + 1, y: Math.round(z) });
    this.#tile = Math.max(8, Math.hypot(c.x - a.x, c.y - a.y));
  }

  #aim(camera: PerspectiveCamera, look: Vector3): void {
    const tilt = Math.min(CAM.tilt, 89.9) * RAD;
    const half = CAM.squaresTall / this.#zoom / 2;
    const distance = half / Math.tan((CAM.fov / 2) * RAD);
    camera.fov = CAM.fov;
    camera.aspect = this.#aspect;
    camera.near = 0.1;
    camera.far = distance * 4;
    camera.position.set(look.x, Math.sin(tilt) * distance, look.z + Math.cos(tilt) * distance);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
  }

  #part(): number {
    if (this.#motion === NO_MOTION || this.#motionMs <= 0) return 1;
    const raw = Math.min(1, (performance.now() - this.#motionStart) / this.#motionMs);
    return 1 - (1 - raw) * (1 - raw);
  }

  /** Draw one frame: figures along their ways, the camera gliding, any lunges and vanishes. Keeps going while anything moves. */
  #frameDraw(): void {
    cancelAnimationFrame(this.#frame);
    const part = this.#part();
    const motion = this.#motion;
    for (const [who, f] of this.#figures) {
      if (!f.used) continue;
      let at = f.at;
      let fade = 1;
      const way = motion.ways.get(who);
      const jump = motion.fades.get(who);
      if (way) {
        at = along(way, part);
        if (motion.leaving.has(who)) fade = 1 - part;
      } else if (jump) {
        if (part < 0.5) {
          at = jump.from;
          fade = 1 - part * 2;
        } else {
          at = jump.to;
          fade = motion.leaving.has(who) ? 0 : part * 2 - 1;
        }
      }
      f.group.position.set(at.x, 0, at.y);
      // A figure faded right out is not drawn at all, so nothing of it, not even its tap box, gives away where it went.
      f.group.visible = fade > 0;
      // Only a fading figure is drawn see-through; the picture always is, for its soft edge.
      for (const m of [f.base.material, f.rim.material, f.halo.material, f.barBack.material, f.barFront.material]) {
        const see = fade < 1;
        if (m.transparent !== see) {
          m.transparent = see;
          m.needsUpdate = true;
        }
        m.opacity = fade;
      }
      f.standee.material.opacity = fade;
    }
    if (this.#lookFrom) this.#look.lerpVectors(this.#lookFrom, this.#lookTo, part);
    this.#aim(this.#camera, this.#look);
    const p = this.#figures.get('prospector');
    if (p) this.#lantern.position.set(p.group.position.x, board.light.lanternHeight, p.group.position.z);
    const now = performance.now();
    for (let i = this.#effects.length - 1; i >= 0; i--) {
      const e = this.#effects[i]!;
      const t = (now - e.start) / e.ms;
      if (t >= 1) {
        e.end();
        this.#effects.splice(i, 1);
      } else if (t >= 0) e.step(t);
    }
    this.#render();
    if (part >= 1) this.#motion = NO_MOTION;
    if (part < 1 || this.#effects.length > 0) this.#frame = requestAnimationFrame(() => this.#frameDraw());
  }

  #effect(delayMs: number, ms: number, step: (part: number) => void, end: () => void): void {
    this.#effects.push({ start: performance.now() + delayMs, ms: Math.max(1, ms), step, end });
    this.#frameDraw();
  }

  #render(): void {
    this.#renderer.render(this.#scene, this.#camera);
  }

  #fit(): void {
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    const size = this.#renderer.getSize(new Vector2());
    if (size.x !== width || size.y !== height) this.#renderer.setSize(width, height, false);
    this.#aspect = width / height;
  }
}

/** Make the 3D view inside the map's box. */
export function makeBoard(host: HTMLElement): MapView {
  return new Board3D(host);
}
