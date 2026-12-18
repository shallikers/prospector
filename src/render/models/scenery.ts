import {
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshPhongMaterial,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type ColorRepresentation,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DEFAULT_LOOK, paletteFor, type Palette } from '../../lab/lookSettings';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';

/**
 * Scenery for every biome, generated in code in the spirit of the KayKit
 * dungeon pieces: chunky stone with chamfered edges, two or three tones per
 * piece. Each prop stands on one floor square (1 unit), centred at x = z = 0
 * with the floor's top at y = 0 and its front to the south (+z). Props that
 * belong against a wall put their back to the north wall, at z = -0.5.
 * Stone props take a palette, so they match the walls and floor.
 */

const DEFAULT_PALETTE = paletteFor(DEFAULT_LOOK);

// Shared colours, so variants can swap them.
export const WOOD = 0x8a6036;
export const WOOD_DARK = 0x5a3a20;
export const WOOD_LIGHT = 0xb08850;
export const IRON = 0x4a4d52;
export const STEEL = 0x8a8f96;
export const BRASS = 0xc9a227;
export const GOLD = 0xe0b030;
export const FLAME = 0xff8a2a;
export const FLAME_CORE = 0xffe07a;
export const EMBER = 0xc8401a;
export const ROPE = 0xc8a870;
export const BONE = 0xe0d6c0;
export const SILK = 0xe6e6f0;

type Vec = readonly [number, number, number];
type Maker = (geometry: BufferGeometry, colour: ColorRepresentation) => Mesh;

/** The stone tones of a palette: light tops, mid faces, dark faces and trim. */
function stones(palette: Palette): { light: string; mid: string; dark: string; trim: string } {
  return { light: palette.wallTop, mid: palette.floor, dark: palette.roomWall, trim: palette.trim };
}

/** A colour made lighter or darker. */
function shade(colour: ColorRepresentation, k: number): number {
  return new Color(colour).multiplyScalar(k).getHex();
}

/** A box whose top edges are cut at an angle: the dungeon's chunky stone. */
function chamferBox(w: number, h: number, d: number, cut = 0.035): BufferGeometry {
  const c = Math.min(cut, h / 2, w / 4, d / 4);
  const lower = new BoxGeometry(w, h - c, d);
  lower.translate(0, -c / 2, 0);
  const top = new BoxGeometry(w, c, d);
  const position = top.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 0) {
      position.setX(i, Math.sign(position.getX(i)) * (w / 2 - c));
      position.setZ(i, Math.sign(position.getZ(i)) * (d / 2 - c));
    }
  }
  top.translate(0, h / 2 - c / 2, 0);
  return mergeGeometries([lower, top]);
}

/** Place any object and return it. */
function place<T extends Object3D>(object: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  object.position.set(x, y, z);
  object.rotation.set(rx, ry, rz);
  return object;
}

/** A lump stretched to a shape. */
function blob(radius: number, colour: ColorRepresentation, sx: number, sy: number, sz: number, make: Maker = part): Mesh {
  const mesh = make(lump(radius), colour);
  mesh.scale.set(sx, sy, sz);
  return mesh;
}

/** A see-through part, such as water, silk, steam or glass. */
function clear(geometry: BufferGeometry, colour: ColorRepresentation, opacity: number, glow = 0): Mesh {
  const material = new MeshPhongMaterial({
    color: colour,
    specular: new Color(0xffffff),
    shininess: 100,
    flatShading: true,
    transparent: true,
    opacity,
    depthWrite: false,
    emissive: new Color(colour).multiplyScalar(glow),
  });
  return new Mesh(geometry, material);
}

const silk: Maker = (geometry, colour) => clear(geometry, colour, 0.8, 0.3);
const glowing =
  (glow: number): Maker =>
  (geometry, colour) =>
    shinyPart(geometry, colour, glow);

/** A square rod from one point to another. */
function rod(from: Vec, to: Vec, thick: number, colour: ColorRepresentation, make: Maker = part, round = false): Mesh {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  const length = a.distanceTo(b);
  const mesh = make(round ? tube(thick / 2, thick / 2, length, 6) : box(thick, length, thick), colour);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), b.sub(a).normalize());
  return mesh;
}

function lerp(a: Vec, b: Vec, t: number): Vec {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** A spider web: spokes from a hub to each anchor, and rings of silk across them. */
function web(hub: Vec, anchors: readonly Vec[], rings: readonly number[], closed: boolean): Group {
  const group = new Group();
  for (const anchor of anchors) group.add(rod(hub, anchor, 0.012, SILK, silk));
  for (const t of rings) {
    const points = anchors.map((anchor) => lerp(hub, anchor, t));
    const count = closed ? points.length : points.length - 1;
    for (let i = 0; i < count; i++) {
      const p = points[i];
      const q = points[(i + 1) % points.length];
      if (p && q) group.add(rod(p, q, 0.009, SILK, silk));
    }
  }
  return group;
}

/** A ring, such as a hoop, a chain link or a coil of rope. Lies flat unless turned. */
function ring(radius: number, thick: number, colour: ColorRepresentation, sides = 8): Mesh {
  const mesh = part(new TorusGeometry(radius, thick, 4, sides), colour);
  mesh.rotation.x = Math.PI / 2;
  return mesh;
}

/** Two rails on four sleepers, running north to south across the square. */
function rails(group: Group): void {
  for (const z of [-0.375, -0.125, 0.125, 0.375]) group.add(at(part(box(0.56, 0.04, 0.1), WOOD_DARK), 0, 0.02, z));
  for (const x of [-0.18, 0.18]) {
    group.add(at(part(box(0.035, 0.04, 1.0), IRON), x, 0.06, 0));
    group.add(at(part(box(0.02, 0.01, 1.0), STEEL), x, 0.085, 0));
  }
}

/** A mushroom of a given height, cap size and colours. */
function mushroom(height: number, capRadius: number, cap: number, stem: number, glow = 0): Group {
  const group = new Group();
  const capMaker: Maker = glow > 0 ? glowing(glow) : part;
  const capHeight = capRadius * 0.55;
  group.add(
    at(part(tube(capRadius * 0.28, capRadius * 0.38, height, 6), stem), 0, height / 2, 0),
    at(part(tube(capRadius * 0.85, capRadius * 0.85, 0.02, 8), shade(cap, 0.55)), 0, height - 0.005, 0),
    at(capMaker(tube(capRadius * 0.55, capRadius, capHeight * 0.6, 8), cap), 0, height + capHeight * 0.3, 0),
    at(capMaker(tube(0.01, capRadius * 0.55, capHeight * 0.4, 8), cap), 0, height + capHeight * 0.8, 0),
  );
  return group;
}

/** A small flame: a glowing cone round a bright core. */
function flame(size: number): Group {
  const group = new Group();
  group.add(
    at(shinyPart(cone(size * 0.5, size * 1.6, 5), FLAME, 1.0), 0, size * 0.8, 0),
    at(shinyPart(cone(size * 0.28, size, 5), FLAME_CORE, 1.0), 0, size * 0.6, 0.02),
  );
  return group;
}

// ---------------------------------------------------------------------------
// The hut
// ---------------------------------------------------------------------------

/** The cellar trapdoor: a plank lid with iron bands and a ring, set in a stone frame in the floor. */
export function cellarTrapdoorModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  model.add(
    at(part(chamferBox(0.86, 0.04, 0.1), s.light), 0, 0.02, -0.38),
    at(part(chamferBox(0.86, 0.04, 0.1), s.light), 0, 0.02, 0.38),
    at(part(chamferBox(0.1, 0.04, 0.66), s.light), -0.38, 0.02, 0),
    at(part(chamferBox(0.1, 0.04, 0.66), s.light), 0.38, 0.02, 0),
  );
  for (let i = 0; i < 4; i++) {
    model.add(at(part(box(0.155, 0.04, 0.64), i % 2 ? WOOD : shade(WOOD, 0.88)), -0.248 + i * 0.165, 0.025, 0));
  }
  for (const z of [-0.2, 0.2]) model.add(at(part(box(0.68, 0.015, 0.06), IRON), 0, 0.05, z));
  const handle = ring(0.06, 0.012, STEEL);
  model.add(place(handle, 0, 0.055, 0.06, Math.PI / 2), at(part(box(0.05, 0.02, 0.04), IRON), 0, 0.05, 0.0));
  return model;
}

/** The family table: a plank table holding the open family ledger, a candle and an ink pot. */
export function ledgerTableModel(): Group {
  const model = new Group();
  const page = 0xe8dcc0;
  model.add(at(part(chamferBox(0.74, 0.06, 0.5, 0.02), WOOD), 0, 0.42, 0));
  for (const [x, z] of [[-0.31, -0.19], [0.31, -0.19], [-0.31, 0.19], [0.31, 0.19]] as const) {
    model.add(at(part(box(0.07, 0.39, 0.07), WOOD_DARK), x, 0.195, z));
  }
  model.add(
    at(part(box(0.62, 0.05, 0.04), WOOD_DARK), 0, 0.12, -0.19),
    // The ledger, open, with a red ribbon.
    at(part(box(0.34, 0.025, 0.25), 0x6a2a20), -0.04, 0.462, 0.02),
    at(part(box(0.155, 0.03, 0.22), page), -0.12, 0.48, 0.02, 0, 0, 0.08),
    at(part(box(0.155, 0.03, 0.22), page), 0.04, 0.48, 0.02, 0, 0, -0.08),
    at(part(box(0.02, 0.005, 0.2), 0x9a8a70), -0.08, 0.5, 0.02),
    at(part(box(0.02, 0.005, 0.16), 0x9a8a70), 0.0, 0.5, 0.0),
    at(part(box(0.015, 0.01, 0.12), 0xb03030), -0.04, 0.48, 0.17),
    // A candle on a dish, and an ink pot with a quill.
    at(part(tube(0.06, 0.06, 0.015, 8), BRASS), 0.26, 0.457, -0.12),
    at(part(tube(0.025, 0.025, 0.12, 6), 0xf0e6c8), 0.26, 0.52, -0.12),
    place(flame(0.03), 0.26, 0.58, -0.12),
    at(part(tube(0.035, 0.04, 0.05, 6), 0x2a2a3a), 0.25, 0.475, 0.12),
    at(part(box(0.01, 0.16, 0.03), 0xf0f0f0), 0.27, 0.54, 0.12, 0, 0, -0.4),
  );
  return model;
}

/** The gem cabinet against the north wall: a glass-fronted case of the family's collection. */
export function gemCabinetModel(): Group {
  const model = new Group();
  const frame = WOOD_DARK;
  const z = -0.33;
  model.add(
    at(part(box(0.72, 0.1, 0.32), frame), 0, 0.05, z),
    at(part(box(0.72, 0.9, 0.03), shade(WOOD_DARK, 0.8)), 0, 0.5, z - 0.145),
    at(part(box(0.05, 0.86, 0.32), frame), -0.335, 0.5, z),
    at(part(box(0.05, 0.86, 0.32), frame), 0.335, 0.5, z),
    at(part(chamferBox(0.8, 0.07, 0.38, 0.025), WOOD), 0, 0.94, z + 0.02),
    at(part(box(0.04, 0.82, 0.03), frame), 0, 0.5, z + 0.15),
  );
  const colours = [0xd03050, 0x30a0e0, 0x40c060, 0xe0c030, 0xa050e0, 0xf08030];
  for (let shelf = 0; shelf < 3; shelf++) {
    const y = 0.12 + shelf * 0.26;
    model.add(at(part(box(0.62, 0.025, 0.27), WOOD), 0, y, z));
    for (let i = 0; i < 4; i++) {
      const colour = colours[(shelf * 2 + i) % colours.length] ?? 0xffffff;
      const gem = shinyPart(lump(0.04), colour, 0.35);
      gem.scale.set(1, 1.2, 1);
      model.add(at(gem, -0.22 + i * 0.145, y + 0.055, z + 0.02, 0, i));
    }
  }
  model.add(at(clear(box(0.62, 0.82, 0.01), 0xcfe8ff, 0.25, 0.05), 0, 0.5, z + 0.16));
  model.add(at(part(tube(0.015, 0.015, 0.03, 6), BRASS), 0.04, 0.5, z + 0.18, Math.PI / 2));
  return model;
}

// ---------------------------------------------------------------------------
// The Old Mine (levels 1–4)
// ---------------------------------------------------------------------------

/** Timber pit props: two posts and a beam holding up the roof, with iron straps at the joints. */
export function pitPropsModel(): Group {
  const model = new Group();
  model.add(
    at(part(tube(0.06, 0.07, 1.08, 6), WOOD), -0.4, 0.54, 0),
    at(part(tube(0.06, 0.07, 1.08, 6), WOOD), 0.4, 0.54, 0),
    at(part(chamferBox(1.0, 0.13, 0.15, 0.02), WOOD_DARK), 0, 1.145, 0),
    rod([-0.4, 0.82, 0], [-0.18, 1.08, 0], 0.05, WOOD_DARK),
    rod([0.4, 0.82, 0], [0.18, 1.08, 0], 0.05, WOOD_DARK),
    at(part(box(0.16, 0.05, 0.17), IRON), -0.4, 1.06, 0),
    at(part(box(0.16, 0.05, 0.17), IRON), 0.4, 1.06, 0),
    at(part(chamferBox(0.18, 0.06, 0.18, 0.02), stones(DEFAULT_PALETTE).trim), -0.4, 0.03, 0),
    at(part(chamferBox(0.18, 0.06, 0.18, 0.02), stones(DEFAULT_PALETTE).trim), 0.4, 0.03, 0),
  );
  return model;
}

/** A straight section of mine rail: two iron rails on wooden sleepers, running north to south. */
export function railSectionModel(): Group {
  const model = new Group();
  rails(model);
  return model;
}

/** The body of a mine cart: a tapered iron tub with a dark rim, standing on its wheels. */
function cartBody(loaded: boolean): Group {
  const body = new Group();
  const tubShape = tube(0.34, 0.27, 0.26, 4);
  tubShape.rotateY(Math.PI / 4);
  tubShape.scale(0.85, 1, 1.15);
  const tub = part(tubShape, 0x6a5a48);
  body.add(
    at(tub, 0, 0.31, 0),
    at(part(box(0.46, 0.04, 0.04), IRON), 0, 0.44, 0.28),
    at(part(box(0.46, 0.04, 0.04), IRON), 0, 0.44, -0.28),
    at(part(box(0.04, 0.04, 0.56), IRON), 0.23, 0.44, 0),
    at(part(box(0.04, 0.04, 0.56), IRON), -0.23, 0.44, 0),
    at(part(box(0.44, 0.04, 0.03), IRON), 0, 0.3, 0.255),
    at(part(box(0.3, 0.06, 0.46), IRON), 0, 0.19, 0),
  );
  for (const x of [-0.19, 0.19]) {
    for (const z of [-0.16, 0.16]) {
      body.add(at(part(tube(0.075, 0.075, 0.04, 8), IRON), x, 0.155, z, 0, 0, Math.PI / 2));
      body.add(at(part(tube(0.025, 0.025, 0.05, 6), STEEL), x, 0.155, z, 0, 0, Math.PI / 2));
    }
  }
  if (loaded) {
    body.add(
      at(blob(0.15, 0x5a5a60, 1.2, 0.6, 1.4), 0, 0.44, 0),
      at(blob(0.07, 0x6a6a72, 1, 1, 1), -0.08, 0.5, 0.1),
      at(shinyPart(lump(0.035), 0xe0c030, 0.4), 0.07, 0.52, -0.05),
      at(shinyPart(lump(0.03), 0xd03050, 0.4), -0.05, 0.5, -0.14),
    );
  }
  return body;
}

/** A mine cart full of ore, on a short piece of rail. Gem glints in the load. */
export function mineCartModel(): Group {
  const model = new Group();
  rails(model);
  model.add(place(cartBody(true), 0, 0.075, 0));
  return model;
}

/** A broken cart: tipped on its side off the rail, a wheel come off and its ore spilled. */
export function brokenCartModel(): Group {
  const model = new Group();
  const body = cartBody(false);
  // Drop one wheel from the body and lay it on the floor.
  const lost = body.children.filter((child) => child.position.x > 0.1 && child.position.z > 0.1 && child.position.y < 0.2);
  for (const child of lost) body.remove(child);
  model.add(
    place(body, -0.05, 0.19, -0.05, 0, 0.3, 1.45),
    at(part(tube(0.075, 0.075, 0.04, 8), IRON), 0.32, 0.02, 0.3),
    at(part(tube(0.025, 0.025, 0.05, 6), STEEL), 0.32, 0.03, 0.3),
    at(blob(0.12, 0x5a5a60, 1.4, 0.45, 1.1), 0.18, 0.04, -0.05),
    at(blob(0.06, 0x6a6a72, 1, 0.8, 1), 0.3, 0.05, 0.05),
    at(blob(0.05, 0x5a5a60, 1, 0.8, 1), 0.12, 0.04, 0.18),
    at(part(box(0.5, 0.04, 0.035), IRON), 0.05, 0.02, 0.4, 0, 0.5),
  );
  return model;
}

/** An ore seam in the north wall: dark rock bulging out, with gold streaks and gem glints. */
export function oreSeamModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  model.add(
    at(blob(0.3, s.dark, 1.5, 1.4, 0.7), 0, 0.38, -0.4),
    at(blob(0.22, s.mid, 1.2, 1.0, 0.8), -0.25, 0.2, -0.32),
    at(blob(0.2, s.trim, 1.1, 0.9, 0.8), 0.25, 0.25, -0.33),
    at(blob(0.16, s.mid, 1, 0.9, 1), 0.08, 0.68, -0.38),
    at(blob(0.1, s.dark, 1, 0.7, 1), 0.2, 0.05, -0.15),
    at(part(box(0.32, 0.03, 0.04), GOLD), -0.05, 0.42, -0.2, 0, 0.15, 0.35),
    at(part(box(0.2, 0.025, 0.04), GOLD), 0.15, 0.3, -0.21, 0, -0.1, -0.5),
  );
  const glints: [number, number, number, number][] = [
    [-0.15, 0.33, -0.18, 0xd03050],
    [0.05, 0.55, -0.22, 0x30a0e0],
    [0.28, 0.2, -0.17, 0x40c060],
    [-0.3, 0.12, -0.13, 0xa050e0],
    [0.12, 0.25, -0.17, 0xd03050],
  ];
  for (const [x, y, z, colour] of glints) {
    model.add(at(shinyPart(cone(0.035, 0.08, 4), colour, 0.6), x, y, z, 1.2, 0.4));
  }
  return model;
}

/** A spoil heap: a pile of broken rock and grit left by the old miners. */
export function spoilHeapModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  const earth = 0x6a5644;
  model.add(
    at(part(tube(0.12, 0.42, 0.3, 7), earth), 0, 0.15, 0),
    at(blob(0.13, s.mid, 1.1, 0.8, 1), -0.05, 0.32, 0.02),
    at(blob(0.11, s.dark, 1, 0.8, 1.1), 0.18, 0.18, 0.15),
    at(blob(0.1, s.light, 1, 0.7, 1), -0.24, 0.13, 0.18),
    at(blob(0.09, s.mid, 1, 0.8, 1), 0.25, 0.12, -0.2),
    at(blob(0.08, s.trim, 1, 0.8, 1), -0.3, 0.08, -0.15),
    at(blob(0.06, s.mid, 1, 0.8, 1), 0.38, 0.04, 0.3),
    at(blob(0.05, s.dark, 1, 0.8, 1), -0.38, 0.04, 0.35),
  );
  return model;
}

/** A lamp on an iron hook, hung from the north wall: a dark frame round a warm glow. */
export function hangingLampModel(): Group {
  const model = new Group();
  model.add(
    at(part(box(0.14, 0.2, 0.03), IRON), 0, 0.95, -0.485),
    rod([0, 1.0, -0.47], [0, 1.0, -0.22], 0.035, IRON),
    rod([0, 0.94, -0.47], [0, 1.0, -0.33], 0.025, IRON),
    rod([0, 1.0, -0.22], [0, 0.94, -0.22], 0.02, IRON),
    rod([0, 0.94, -0.22], [0, 0.84, -0.22], 0.012, STEEL),
  );
  const lamp = new Group();
  lamp.add(
    at(part(cone(0.08, 0.07, 4), IRON), 0, 0.1, 0, 0, Math.PI / 4),
    at(part(box(0.12, 0.02, 0.12), IRON), 0, 0.06, 0),
    at(part(box(0.12, 0.025, 0.12), IRON), 0, -0.08, 0),
    at(shinyPart(box(0.085, 0.12, 0.085), FLAME_CORE, 1.0), 0, -0.01, 0),
    at(part(box(0.015, 0.14, 0.015), IRON), 0.055, -0.01, 0.055),
    at(part(box(0.015, 0.14, 0.015), IRON), -0.055, -0.01, 0.055),
    at(part(box(0.015, 0.14, 0.015), IRON), 0.055, -0.01, -0.055),
    at(part(box(0.015, 0.14, 0.015), IRON), -0.055, -0.01, -0.055),
  );
  model.add(place(lamp, 0, 0.72, -0.22));
  return model;
}

/** A wooden ladder leaning on the north wall. */
export function mineLadderModel(): Group {
  const model = new Group();
  const foot = 0.05;
  const top = 1.25;
  for (const x of [-0.17, 0.17]) model.add(rod([x, 0, foot - 0.2], [x, top, -0.46], 0.05, WOOD));
  for (let i = 1; i <= 6; i++) {
    const [, y, z] = lerp([0, 0, foot - 0.2], [0, top, -0.46], i / 7);
    model.add(at(part(box(0.36, 0.035, 0.04), WOOD_DARK), 0, y, z));
  }
  return model;
}

/** A pick and a shovel leaning against the north wall. */
export function leaningToolsModel(): Group {
  const model = new Group();
  // The pick: haft from the floor to the wall, head across its top.
  model.add(rod([-0.15, 0.0, -0.22], [-0.2, 0.72, -0.44], 0.04, WOOD));
  const head = new Group();
  head.add(
    at(part(box(0.06, 0.06, 0.06), IRON), 0, 0, 0),
    at(part(cone(0.03, 0.2, 4), STEEL), 0.12, -0.02, 0, 0, 0, -Math.PI / 2 - 0.25),
    at(part(cone(0.03, 0.2, 4), STEEL), -0.12, -0.02, 0, 0, 0, Math.PI / 2 + 0.25),
  );
  model.add(place(head, -0.2, 0.7, -0.43, -0.3, 0, 0.1));
  // The shovel: blade on the floor, handle up to the wall.
  model.add(
    rod([0.18, 0.16, -0.27], [0.12, 0.78, -0.45], 0.04, WOOD),
    at(part(box(0.12, 0.03, 0.03), WOOD_DARK), 0.12, 0.8, -0.455),
    at(part(box(0.18, 0.2, 0.025), STEEL), 0.19, 0.1, -0.24, -0.3),
    at(part(box(0.05, 0.06, 0.04), IRON), 0.185, 0.2, -0.27, -0.3),
  );
  return model;
}

/** A barrel: bulging staves held by two iron hoops. */
export function barrelModel(): Group {
  const model = new Group();
  model.add(
    at(part(tube(0.2, 0.17, 0.24, 8), WOOD), 0, 0.12, 0),
    at(part(tube(0.17, 0.2, 0.24, 8), WOOD), 0, 0.36, 0),
    at(part(tube(0.165, 0.165, 0.01, 8), WOOD_DARK), 0, 0.485, 0),
    at(part(tube(0.205, 0.195, 0.04, 8), IRON), 0, 0.2, 0),
    at(part(tube(0.195, 0.205, 0.04, 8), IRON), 0, 0.29, 0),
    at(part(tube(0.18, 0.178, 0.035, 8), IRON), 0, 0.46, 0),
    at(part(tube(0.178, 0.18, 0.035, 8), IRON), 0, 0.03, 0),
  );
  return model;
}

/** A crate: light planks in a dark frame, with a brace across the front. */
export function crateModel(): Group {
  const model = new Group();
  const size = 0.46;
  const h = size / 2;
  model.add(at(part(box(size - 0.02, size - 0.02, size - 0.02), WOOD_LIGHT), 0, h, 0));
  const e = 0.05;
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      model.add(at(part(box(e, size, e), WOOD_DARK), a * (h - e / 2), h, b * (h - e / 2)));
      model.add(at(part(box(size, e, e), WOOD_DARK), 0, h + a * (h - e / 2), b * (h - e / 2)));
      model.add(at(part(box(e, e, size), WOOD_DARK), a * (h - e / 2), h + b * (h - e / 2), 0));
    }
  }
  model.add(at(part(box(0.5, 0.045, 0.02), WOOD_DARK), 0, h, h, 0, 0, Math.PI / 4));
  model.add(at(part(box(0.5, 0.045, 0.02), WOOD_DARK), h, h, 0, 0, Math.PI / 2, -Math.PI / 4));
  return model;
}

// ---------------------------------------------------------------------------
// The Mine Town (level 5)
// ---------------------------------------------------------------------------

/** A market stall: a plank counter of goods under a striped awning on four posts. */
export function marketStallModel(): Group {
  const model = new Group();
  const red = 0xb03a2e;
  const cream = 0xe8dcb8;
  model.add(
    at(part(box(0.84, 0.34, 0.34), WOOD), 0, 0.17, 0.1),
    at(part(chamferBox(0.9, 0.05, 0.4, 0.015), WOOD_DARK), 0, 0.365, 0.1),
  );
  for (const [x, z, h] of [[-0.42, 0.3, 0.85], [0.42, 0.3, 0.85], [-0.42, -0.3, 1.0], [0.42, -0.3, 1.0]] as const) {
    model.add(at(part(box(0.05, h, 0.05), WOOD_DARK), x, h / 2, z));
  }
  // The awning: stripes laid on a slope from back to front.
  const awning = new Group();
  for (let i = 0; i < 6; i++) awning.add(at(part(box(0.165, 0.03, 0.72), i % 2 ? cream : red), -0.4125 + i * 0.165, 0, 0));
  for (let i = 0; i < 6; i++) awning.add(at(part(cone(0.085, 0.08, 3), i % 2 ? cream : red), -0.4125 + i * 0.165, -0.04, 0.37, Math.PI, 0, 0));
  model.add(place(awning, 0, 0.94, 0.0, 0.22));
  // Goods: mushrooms, a basket of roots and a gem or two.
  model.add(
    at(part(tube(0.1, 0.08, 0.07, 8), WOOD_LIGHT), -0.25, 0.425, 0.12),
    at(blob(0.04, 0xc87a40, 1, 0.8, 1), -0.27, 0.47, 0.11),
    at(blob(0.04, 0xa85a30, 1, 0.8, 1), -0.22, 0.47, 0.14),
    place(mushroom(0.05, 0.06, 0xc04a3a, 0xe8dcc0), 0.0, 0.39, 0.15),
    place(mushroom(0.04, 0.05, 0xd08a3a, 0xe8dcc0), 0.08, 0.39, 0.07),
    at(shinyPart(lump(0.035), 0x30a0e0, 0.4), 0.26, 0.43, 0.14),
    at(shinyPart(lump(0.03), 0x40c060, 0.4), 0.32, 0.42, 0.06),
  );
  return model;
}

/** A shop counter with brass scales, a pile of coins and a little bell. */
export function shopCounterModel(): Group {
  const model = new Group();
  model.add(
    at(part(box(0.86, 0.38, 0.3), WOOD), 0, 0.19, -0.05),
    at(part(box(0.78, 0.04, 0.02), WOOD_DARK), 0, 0.12, 0.105),
    at(part(box(0.78, 0.04, 0.02), WOOD_DARK), 0, 0.27, 0.105),
    at(part(chamferBox(0.94, 0.05, 0.38, 0.015), WOOD_DARK), 0, 0.405, -0.05),
  );
  // The scales.
  const scales = new Group();
  scales.add(
    at(part(tube(0.05, 0.06, 0.02, 6), BRASS), 0, 0.01, 0),
    at(part(box(0.02, 0.24, 0.02), BRASS), 0, 0.13, 0),
    at(part(box(0.32, 0.02, 0.02), BRASS), 0, 0.25, 0),
    at(part(cone(0.02, 0.04, 4), BRASS), 0, 0.27, 0),
  );
  for (const x of [-0.15, 0.15]) {
    scales.add(rod([x, 0.25, 0], [x, 0.13, 0], 0.006, IRON));
    scales.add(at(shinyPart(tube(0.07, 0.04, 0.03, 8), BRASS, 0.1), x, 0.12, 0));
  }
  scales.add(at(shinyPart(lump(0.03), 0xd03050, 0.4), -0.15, 0.15, 0));
  model.add(place(scales, -0.15, 0.43, -0.05));
  // Coins and a bell.
  for (let i = 0; i < 4; i++) model.add(at(shinyPart(tube(0.035, 0.035, 0.012, 8), GOLD, 0.15), 0.2, 0.436 + i * 0.013, 0.0));
  model.add(
    at(shinyPart(tube(0.035, 0.035, 0.012, 8), GOLD, 0.15), 0.27, 0.436, 0.05),
    at(part(tube(0.01, 0.045, 0.05, 6), BRASS), 0.34, 0.455, -0.12),
    at(part(lump(0.012), BRASS), 0.34, 0.49, -0.12),
  );
  return model;
}

/** A gnome-sized bunk bed against the north wall, with two made-up bunks and a ladder at the end. */
export function bunkBedModel(): Group {
  const model = new Group();
  const z = -0.28;
  for (const x of [-0.42, 0.42]) {
    for (const dz of [-0.16, 0.16]) model.add(at(part(box(0.05, 0.9, 0.05), WOOD_DARK), x, 0.45, z + dz));
  }
  const blankets = [0x3f6f8f, 0x9a3a30];
  for (const [i, y] of [0.18, 0.58].entries()) {
    model.add(
      at(part(box(0.86, 0.05, 0.36), WOOD), 0, y, z),
      at(part(box(0.78, 0.06, 0.3), 0xe8dcc0), 0, y + 0.055, z),
      at(part(box(0.52, 0.07, 0.31), blankets[i] ?? 0x3f6f8f), 0.12, y + 0.065, z),
      at(part(box(0.16, 0.06, 0.22), 0xf4ecd8), -0.29, y + 0.11, z),
    );
  }
  model.add(at(part(box(0.84, 0.06, 0.03), WOOD_DARK), 0, 0.72, z + 0.17));
  for (let i = 0; i < 3; i++) model.add(at(part(box(0.03, 0.03, 0.2), WOOD_DARK), 0.45, 0.25 + i * 0.16, z + 0.05));
  return model;
}

/** A round table with three stools and two mugs: gnomes' tavern furniture. */
export function tableStoolsModel(): Group {
  const model = new Group();
  model.add(
    at(part(tube(0.25, 0.25, 0.05, 8), WOOD), 0, 0.37, 0),
    at(part(tube(0.04, 0.05, 0.34, 6), WOOD_DARK), 0, 0.17, 0),
    at(part(tube(0.14, 0.16, 0.04, 6), WOOD_DARK), 0, 0.02, 0),
    at(part(tube(0.04, 0.035, 0.08, 6), 0x9a7a50), 0.08, 0.435, 0.05),
    at(part(tube(0.04, 0.035, 0.08, 6), 0x9a7a50), -0.1, 0.435, -0.02),
    at(part(tube(0.035, 0.035, 0.01, 6), 0xe8dcc0), 0.08, 0.475, 0.05),
  );
  for (const angle of [0.3, 2.4, 4.3]) {
    const x = Math.sin(angle) * 0.36;
    const z = Math.cos(angle) * 0.36;
    model.add(
      at(part(tube(0.09, 0.09, 0.04, 6), WOOD_LIGHT), x, 0.22, z),
      at(part(tube(0.04, 0.06, 0.2, 6), WOOD_DARK), x, 0.1, z),
    );
  }
  return model;
}

/** A notice board on two posts under a little roof, pinned with papers. */
export function noticeBoardModel(): Group {
  const model = new Group();
  model.add(
    at(part(box(0.06, 0.95, 0.06), WOOD_DARK), -0.32, 0.475, 0),
    at(part(box(0.06, 0.95, 0.06), WOOD_DARK), 0.32, 0.475, 0),
    at(part(box(0.62, 0.42, 0.04), WOOD_LIGHT), 0, 0.65, 0.0),
    at(part(box(0.66, 0.04, 0.06), WOOD_DARK), 0, 0.42, 0.0),
    at(part(box(0.76, 0.03, 0.18), 0x7a3a2a), 0, 0.96, -0.06, 0.6),
    at(part(box(0.76, 0.03, 0.18), 0x7a3a2a), 0, 0.96, 0.06, -0.6),
  );
  const notes: [number, number, number, number][] = [
    [-0.18, 0.72, 0.1, 0xf0e8d0],
    [0.02, 0.76, -0.08, 0xe8dcb8],
    [0.2, 0.68, 0.05, 0xf0e8d0],
    [-0.08, 0.55, -0.05, 0xd8e0e8],
    [0.15, 0.52, 0.12, 0xe8dcb8],
  ];
  for (const [x, y, r, colour] of notes) {
    model.add(at(part(box(0.13, 0.15, 0.01), colour), x, y, 0.025, 0, 0, r));
    model.add(at(part(lump(0.012), 0xb03030), x, y + 0.055, 0.035));
  }
  return model;
}

/** A well-head with a winch: a round stone rim, two posts, a roped drum with a crank and a bucket. */
export function wellWinchModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  model.add(
    at(part(tube(0.36, 0.4, 0.3, 8), s.light), 0, 0.15, 0),
    at(part(tube(0.28, 0.28, 0.02, 8), s.dark), 0, 0.305, 0),
    at(part(tube(0.27, 0.27, 0.02, 8), 0x102028), 0, 0.29, 0),
    at(part(box(0.06, 0.6, 0.06), WOOD_DARK), -0.34, 0.55, 0),
    at(part(box(0.06, 0.6, 0.06), WOOD_DARK), 0.34, 0.55, 0),
    at(part(tube(0.06, 0.06, 0.62, 6), WOOD), 0, 0.72, 0, 0, 0, Math.PI / 2),
    at(part(tube(0.07, 0.07, 0.3, 6), ROPE), 0, 0.72, 0, 0, 0, Math.PI / 2),
    at(part(box(0.03, 0.03, 0.14), IRON), 0.4, 0.72, 0.06),
    at(part(box(0.03, 0.03, 0.12), IRON), 0.42, 0.72, 0.12, Math.PI / 2),
    rod([0.05, 0.66, 0.06], [0.05, 0.47, 0.06], 0.015, ROPE),
    at(part(tube(0.07, 0.055, 0.1, 6), WOOD), 0.05, 0.42, 0.06),
    at(part(tube(0.072, 0.072, 0.02, 6), IRON), 0.05, 0.45, 0.06),
    at(part(chamferBox(0.84, 0.05, 0.14, 0.015), 0x7a3a2a), 0, 0.88, 0),
  );
  return model;
}

/** A gnome's house front against the north wall: stone footing, timber frame, a round door and a glowing window. */
export function gnomeHouseModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  const plaster = 0xd8c8a8;
  const roof = 0x7a3a2a;
  const z = -0.38;
  model.add(
    at(part(chamferBox(0.94, 0.14, 0.26, 0.02), s.light), 0, 0.07, z + 0.01),
    at(part(box(0.9, 0.62, 0.22), plaster), 0, 0.45, z),
    at(part(box(0.06, 0.62, 0.24), WOOD_DARK), -0.42, 0.45, z),
    at(part(box(0.06, 0.62, 0.24), WOOD_DARK), 0.42, 0.45, z),
    at(part(box(0.9, 0.05, 0.24), WOOD_DARK), 0, 0.76, z),
    rod([0.15, 0.16, z + 0.115], [0.39, 0.74, z + 0.115], 0.04, WOOD_DARK),
    // The round door, with a brass knob and a stone step.
    at(part(tube(0.19, 0.19, 0.04, 10), WOOD), -0.15, 0.34, z + 0.12, Math.PI / 2),
    at(part(box(0.38, 0.2, 0.04), WOOD), -0.15, 0.24, z + 0.12),
    at(part(box(0.02, 0.5, 0.045), WOOD_DARK), -0.15, 0.3, z + 0.125),
    at(part(lump(0.02), BRASS), -0.04, 0.3, z + 0.15),
    at(part(chamferBox(0.36, 0.05, 0.12, 0.015), s.mid), -0.15, 0.025, z + 0.2),
    // The window.
    at(part(tube(0.09, 0.09, 0.03, 8), WOOD_DARK), 0.2, 0.5, z + 0.11, Math.PI / 2),
    at(shinyPart(tube(0.07, 0.07, 0.035, 8), FLAME_CORE, 0.8), 0.2, 0.5, z + 0.115, Math.PI / 2),
    at(part(box(0.14, 0.015, 0.04), WOOD_DARK), 0.2, 0.5, z + 0.13),
    // The roof, sloping forward, and a chimney.
    at(part(chamferBox(1.0, 0.06, 0.4, 0.02), roof), 0, 0.86, z + 0.06, 0.45),
    at(part(chamferBox(0.12, 0.26, 0.12, 0.02), s.mid), 0.3, 1.02, z - 0.02),
  );
  return model;
}

// ---------------------------------------------------------------------------
// The Wild Deep (levels 6–9)
// ---------------------------------------------------------------------------

/** A cluster of stalagmites rising from rocky lumps: one tall, three short. */
export function stalagmitesModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  const spikes: [number, number, number, number, string][] = [
    [0, -0.05, 0.17, 0.95, s.mid],
    [0.22, 0.15, 0.12, 0.58, s.light],
    [-0.22, 0.12, 0.11, 0.48, s.light],
    [0.1, -0.28, 0.09, 0.38, s.trim],
    [-0.25, -0.22, 0.08, 0.3, s.mid],
  ];
  for (const [x, z, r, h, colour] of spikes) {
    model.add(at(part(cone(r, h, 6), colour), x, h / 2, z, 0, x * 3));
    model.add(at(blob(r * 1.1, shade(colour, 0.85), 1.2, 0.5, 1.2), x, 0.02, z));
  }
  return model;
}

/** A stalactite hanging from a rocky overhang on the north wall, with a drip of water. */
export function stalactiteModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  model.add(
    at(part(chamferBox(0.9, 0.16, 0.5, 0.04), s.dark), 0, 1.17, -0.25, Math.PI),
    at(blob(0.2, s.mid, 2, 0.5, 1.1), 0, 1.07, -0.15),
    at(part(cone(0.15, 0.6, 6), s.mid), 0.0, 0.8, -0.1, Math.PI),
    at(part(cone(0.09, 0.38, 6), s.light), 0.22, 0.88, -0.2, Math.PI),
    at(part(cone(0.07, 0.3, 6), s.light), -0.24, 0.92, -0.25, Math.PI),
    at(shinyPart(lump(0.025), 0x8fd0f0, 0.4), 0, 0.46, -0.1),
    at(clear(tube(0.08, 0.08, 0.01, 8), 0x8fd0f0, 0.6, 0.2), 0, 0.005, -0.1),
  );
  return model;
}

/** A crystal cluster: glowing six-sided prisms growing out of a rock. */
export function crystalClusterModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  const violet = 0x9a6ae0;
  const pale = 0xc8b0ff;
  model.add(at(blob(0.22, s.dark, 1.4, 0.5, 1.2), 0, 0.05, 0));
  const crystals: [number, number, number, number, number, number][] = [
    [0, 0, 0.08, 0.6, 0, 0],
    [0.12, 0.05, 0.06, 0.4, 0.1, -0.5],
    [-0.12, 0.04, 0.06, 0.45, 0.15, 0.45],
    [0.04, 0.14, 0.05, 0.3, 0.6, -0.2],
    [-0.04, -0.12, 0.055, 0.35, -0.55, 0.1],
  ];
  for (const [i, [x, z, r, h, rx, rz]] of crystals.entries()) {
    const crystal = new Group();
    const colour = i % 2 ? pale : violet;
    crystal.add(
      at(shinyPart(tube(r, r, h, 6), colour, 0.45), 0, h / 2, 0),
      at(shinyPart(cone(r, r * 2, 6), colour, 0.6), 0, h + r, 0),
    );
    model.add(place(crystal, x, 0.05, z, rx, 0, rz));
  }
  return model;
}

/** A great papery hive on the cave floor: grey-brown tiers round a dark doorway. */
export function caveBeehiveModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  const paper = 0xc8b890;
  const band = 0x9a8a68;
  const tiers: [number, number, number][] = [
    [0.08, 0.28, 0.3],
    [0.24, 0.34, 0.32],
    [0.42, 0.33, 0.3],
    [0.6, 0.27, 0.24],
    [0.76, 0.18, 0.14],
  ];
  for (const [i, [y, r]] of tiers.entries()) {
    model.add(at(part(tube(r * 0.9, r, 0.16, 8), i % 2 ? band : paper), 0, y, 0));
  }
  model.add(
    at(part(cone(0.16, 0.14, 8), paper), 0, 0.9, 0),
    at(part(tube(0.07, 0.07, 0.06, 6), 0x1a1410), 0, 0.2, 0.3, Math.PI / 2),
    at(blob(0.15, s.dark, 1.6, 0.5, 1.2), -0.25, 0.03, -0.2),
    at(blob(0.03, 0xe0b020, 1.2, 0.8, 1), 0.04, 0.27, 0.32),
    at(blob(0.03, 0xe0b020, 1.2, 0.8, 1), 0.2, 0.55, 0.22),
  );
  return model;
}

/** An ant mound: a low earth cone with a hole at the top and a few big ants about it. */
export function antMoundModel(): Group {
  const model = new Group();
  const earth = 0x8a6a48;
  const dark = 0x5a4430;
  model.add(
    at(part(tube(0.08, 0.42, 0.36, 8), earth), 0, 0.18, 0),
    at(part(tube(0.42, 0.45, 0.04, 8), dark), 0, 0.02, 0),
    at(part(tube(0.05, 0.05, 0.02, 6), 0x1a1410), 0, 0.365, 0),
    at(blob(0.05, dark, 1, 0.6, 1), 0.22, 0.13, 0.2),
    at(blob(0.04, dark, 1, 0.6, 1), -0.25, 0.1, 0.12),
  );
  for (const [x, z, turn] of [[0.12, 0.3, 0.5], [-0.18, 0.28, -0.8], [0.32, -0.1, 2.0]] as const) {
    const ant = new Group();
    ant.add(
      at(part(lump(0.025), 0x2a1a14), 0, 0.03, 0.035),
      at(part(lump(0.02), 0x2a1a14), 0, 0.03, 0),
      at(part(lump(0.032), 0x2a1a14), 0, 0.035, -0.045),
    );
    model.add(place(ant, x, 0.0, z, 0, turn));
  }
  return model;
}

/** Old bones: a skull, long bones and a rib or two. */
export function bonePileModel(): Group {
  const model = new Group();
  const old = 0xb8ab90;
  const bone = (length: number, x: number, z: number, turn: number, colour: number): Group => {
    const g = new Group();
    g.add(
      at(part(tube(0.018, 0.018, length, 5), colour), 0, 0, 0, 0, 0, Math.PI / 2),
      at(part(lump(0.03), colour), length / 2, 0, 0.012),
      at(part(lump(0.03), colour), length / 2, 0, -0.012),
      at(part(lump(0.03), colour), -length / 2, 0, 0.012),
      at(part(lump(0.03), colour), -length / 2, 0, -0.012),
    );
    return place(g, x, 0.03, z, 0, turn);
  };
  const skull = new Group();
  skull.add(
    at(blob(0.08, BONE, 1, 0.9, 1.1), 0, 0.075, 0),
    at(part(box(0.09, 0.05, 0.06), BONE), 0, 0.03, 0.05),
    at(part(lump(0.022), 0x2a2018), -0.03, 0.08, 0.075),
    at(part(lump(0.022), 0x2a2018), 0.03, 0.08, 0.075),
    at(part(cone(0.012, 0.02, 3), 0x2a2018), 0, 0.05, 0.09, Math.PI),
  );
  model.add(
    place(skull, -0.08, 0, 0.08, 0, 0.3),
    bone(0.34, 0.12, -0.05, 0.6, BONE),
    bone(0.28, -0.1, -0.18, -0.3, old),
    bone(0.22, 0.2, 0.2, 1.8, old),
    place(bone(0.3, 0.05, -0.08, 0.1, BONE), 0.05, 0.07, -0.08, 0.1, -0.9, 0.12),
  );
  for (let i = 0; i < 3; i++) model.add(at(part(tube(0.07, 0.07, 0.012, 6, ), old), -0.25 + i * 0.04, 0.02, 0.22, 0.3, 0, 1.2));
  return model;
}

// ---------------------------------------------------------------------------
// The River Argand (level 10)
// ---------------------------------------------------------------------------

/** One square of dwarven stone bridge, running north to south over the chasm: paved deck, parapets with capstones, and the arch's rib below. */
export function stoneBridgeModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  for (let i = 0; i < 4; i++) {
    model.add(at(part(chamferBox(0.66, 0.12, 0.24, 0.015), i % 2 ? s.mid : palette.floorAlt), 0, -0.06, -0.375 + i * 0.25));
  }
  for (const x of [-0.41, 0.41]) {
    model.add(
      at(part(box(0.16, 0.5, 1.0), s.dark), x, -0.13, 0),
      at(part(chamferBox(0.13, 0.22, 0.98, 0.02), s.dark), x, 0.11, 0),
      at(part(chamferBox(0.17, 0.06, 0.98, 0.025), s.light), x, 0.25, 0),
    );
  }
  // Under the deck: the arch's rib, deepest at the middle of a span.
  model.add(
    at(part(box(0.98, 0.3, 1.0), s.trim), 0, -0.32, 0),
    at(part(chamferBox(0.2, 0.18, 0.12, 0.02), s.light), 0.5, -0.3, 0, 0, 0, Math.PI / 2),
  );
  return model;
}

/** The river's water for one square: a translucent blue slab at y = -0.25 with a lighter rim and ripples. */
export function riverWaterModel(): Group {
  const model = new Group();
  const water = 0x2f7fb8;
  const foam = 0x9fd8f0;
  model.add(at(clear(box(1, 0.05, 1), water, 0.78, 0.15), 0, -0.25, 0));
  for (const [x, z, w, d] of [[0, -0.47, 1, 0.06], [0, 0.47, 1, 0.06], [-0.47, 0, 0.06, 0.88], [0.47, 0, 0.06, 0.88]] as const) {
    model.add(at(clear(box(w, 0.055, d), foam, 0.85, 0.25), x, -0.245, z));
  }
  for (const [x, z, w] of [[-0.15, -0.15, 0.3], [0.18, 0.12, 0.24], [-0.05, 0.28, 0.18]] as const) {
    model.add(at(clear(box(w, 0.01, 0.025), foam, 0.9, 0.3), x, -0.22, z));
  }
  return model;
}

/** A clump of reeds from the river's edge: tall green blades and brown seed heads. */
export function reedsModel(): Group {
  const model = new Group();
  const greens = [0x5a8a3a, 0x6f9e48, 0x4a7a30];
  model.add(at(blob(0.16, 0x4a3a28, 1.4, 0.3, 1.2), 0, 0.01, 0));
  const blades: [number, number, number, number, number][] = [
    [0, 0, 0.75, 0.05, 0.1],
    [0.08, 0.04, 0.62, -0.15, -0.2],
    [-0.07, 0.05, 0.68, 0.1, 0.25],
    [0.03, -0.08, 0.55, -0.3, 0.05],
    [-0.1, -0.04, 0.5, -0.1, 0.4],
    [0.12, -0.05, 0.45, 0.2, -0.45],
    [-0.02, 0.1, 0.5, 0.35, 0.0],
  ];
  for (const [i, [x, z, h, rx, rz]] of blades.entries()) {
    const blade = new Group();
    blade.add(at(part(box(0.035, h, 0.012), greens[i % greens.length] ?? 0x5a8a3a), 0, h / 2, 0));
    if (i < 3) {
      blade.add(at(part(tube(0.025, 0.025, 0.12, 6), 0x6a4426), 0, h + 0.04, 0));
      blade.add(at(part(box(0.01, 0.06, 0.01), 0x4a7a30), 0, h + 0.13, 0));
    }
    model.add(place(blade, x, 0, z, rx, i, rz));
  }
  return model;
}

/** A mooring post: a stout timber on a stone footing, with iron bands and a coil of rope. */
export function mooringPostModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  model.add(
    at(part(chamferBox(0.34, 0.1, 0.34, 0.03), s.light), 0, 0.05, 0),
    at(part(tube(0.09, 0.1, 0.55, 6), WOOD), 0, 0.37, 0),
    at(part(tube(0.07, 0.09, 0.06, 6), WOOD_DARK), 0, 0.67, 0),
    at(part(tube(0.105, 0.105, 0.03, 6), IRON), 0, 0.2, 0),
    at(part(tube(0.1, 0.1, 0.03, 6), IRON), 0, 0.56, 0),
    place(ring(0.11, 0.025, ROPE), 0, 0.4, 0),
    place(ring(0.11, 0.025, ROPE), 0, 0.45, 0),
    rod([0.08, 0.4, 0.06], [0.2, 0.12, 0.2], 0.03, ROPE, part, true),
    rod([0.2, 0.12, 0.2], [0.35, 0.02, 0.32], 0.03, ROPE, part, true),
  );
  return model;
}

// ---------------------------------------------------------------------------
// The Mushroom Forest (level 11)
// ---------------------------------------------------------------------------

/** A giant mushroom, 1.2 tall: a pale stem, a wide red-purple cap with cream spots. */
export function giantMushroomModel(): Group {
  return giantMushroom({ height: 1, cap: 1, capColour: 0x9a3a5a, gillColour: 0x5a2a3a });
}

/** A tall, thin giant mushroom with a narrow tawny cap, for the Mushroom Forest's hedges. */
export function tallMushroomModel(): Group {
  return giantMushroom({ height: 1.45, cap: 0.75, capColour: 0xb0652a, gillColour: 0x5e3416 });
}

/** A squat, fat giant mushroom with a wide violet cap, for the Mushroom Forest's hedges. */
export function squatMushroomModel(): Group {
  return giantMushroom({ height: 0.7, cap: 1.3, capColour: 0x6a3a8a, gillColour: 0x3a2050 });
}

/**
 * A giant mushroom: a pale stem, a ring, gills and a spotted cap. `height` and `cap` scale the stem's height and
 * the cap's width from the plain one, about 1.2 tall and nearly a square across.
 */
function giantMushroom(shape: { height: number; cap: number; capColour: number; gillColour: number }): Group {
  const model = new Group();
  const { height: h, cap: c, capColour: cap, gillColour } = shape;
  const stem = 0xe0d4b8;
  model.add(
    at(part(tube(0.12 * Math.min(1, c), 0.18 * Math.min(1.1, c), 0.9 * h, 7), stem), 0, 0.45 * h, 0),
    at(part(tube(0.2 * c, 0.22 * c, 0.06, 7), shade(stem, 0.85)), 0, 0.6 * h, 0),
    at(blob(0.18, shade(stem, 0.9), 1.4, 0.4, 1.4), 0, 0.03, 0),
    at(part(tube(0.42 * c, 0.44 * c, 0.03, 10), gillColour), 0, 0.9 * h, 0),
    at(part(tube(0.3 * c, 0.48 * c, 0.16, 10), cap), 0, 0.9 * h + 0.1, 0),
    at(part(tube(0.04, 0.3 * c, 0.14, 10), cap), 0, 0.9 * h + 0.25, 0),
  );
  for (const [x, y, z] of [[0.2, 0.22, 0.22], [-0.25, 0.2, 0.15], [0.05, 0.3, -0.12], [-0.1, 0.25, 0.27], [0.3, 0.18, -0.15], [-0.22, 0.2, -0.22]] as const) {
    model.add(at(blob(0.045, 0xf0e6c8, 1, 0.5, 1), x * c, 0.9 * h + y, z * c));
  }
  return model;
}

/** A cluster of medium mushrooms in two colours, the tallest about half a square. */
export function mushroomClusterModel(): Group {
  const model = new Group();
  const stem = 0xe0d4b8;
  model.add(
    place(mushroom(0.45, 0.2, 0xc06a2a, stem), -0.08, 0, -0.08),
    place(mushroom(0.32, 0.15, 0x9a3a5a, stem), 0.2, 0, 0.05, 0.1, 0, -0.15),
    place(mushroom(0.22, 0.12, 0xc06a2a, stem), -0.22, 0, 0.18, 0, 0, 0.2),
    place(mushroom(0.15, 0.08, 0x9a3a5a, stem), 0.06, 0, 0.25),
  );
  return model;
}

/** Glowing mushrooms: a small cluster of blue-green caps that light the dark. */
export function glowingMushroomsModel(): Group {
  const model = new Group();
  const stem = 0xd8e8e0;
  const glow = 0x40e0c0;
  model.add(
    place(mushroom(0.26, 0.11, glow, stem, 0.85), 0, 0, -0.05),
    place(mushroom(0.18, 0.08, glow, stem, 0.85), 0.14, 0, 0.08, 0, 0, -0.2),
    place(mushroom(0.12, 0.07, 0x80f0ff, stem, 0.9), -0.13, 0, 0.1, 0, 0, 0.25),
    place(mushroom(0.08, 0.05, glow, stem, 0.85), 0.02, 0, 0.18),
    place(mushroom(0.1, 0.05, 0x80f0ff, stem, 0.9), -0.1, 0, -0.17, -0.2),
  );
  return model;
}

/** A spore puff: a fat puffball bursting, with a cloud of pale spores rising off it. */
export function sporePuffModel(): Group {
  const model = new Group();
  const skin = 0xd8c8a0;
  model.add(
    at(blob(0.2, skin, 1.1, 0.8, 1.1), 0, 0.15, 0),
    at(part(tube(0.07, 0.07, 0.02, 6), 0x6a5a3a), 0, 0.31, 0),
    at(blob(0.07, skin, 1, 0.8, 1), 0.22, 0.05, 0.12),
    at(clear(lump(0.12), 0xe8f0c0, 0.5, 0.3), 0, 0.42, 0),
    at(clear(lump(0.1), 0xe8f0c0, 0.4, 0.3), 0.08, 0.56, 0.03),
    at(clear(lump(0.08), 0xe8f0c0, 0.35, 0.3), -0.06, 0.68, -0.02),
  );
  return model;
}

// ---------------------------------------------------------------------------
// The Defences (levels 12–14)
// ---------------------------------------------------------------------------

/** A weapon rack against the north wall: spears, an axe and a sword standing in a wooden frame. */
export function weaponRackModel(): Group {
  const model = new Group();
  const z = -0.38;
  model.add(
    at(part(box(0.06, 0.8, 0.08), WOOD_DARK), -0.4, 0.4, z),
    at(part(box(0.06, 0.8, 0.08), WOOD_DARK), 0.4, 0.4, z),
    at(part(box(0.86, 0.05, 0.12), WOOD), 0, 0.12, z),
    at(part(box(0.86, 0.05, 0.08), WOOD), 0, 0.62, z),
  );
  for (const x of [-0.27, -0.12, 0.03]) {
    model.add(
      at(part(box(0.025, 0.92, 0.025), WOOD), x, 0.5, z + 0.05),
      at(part(cone(0.035, 0.14, 4), STEEL), x, 1.03, z + 0.05),
    );
  }
  // An axe and a sword.
  model.add(
    at(part(box(0.03, 0.7, 0.03), WOOD), 0.17, 0.4, z + 0.05),
    at(part(box(0.06, 0.16, 0.02), STEEL), 0.21, 0.68, z + 0.05),
    at(part(box(0.04, 0.55, 0.015), STEEL), 0.31, 0.38, z + 0.05),
    at(part(box(0.14, 0.025, 0.03), BRASS), 0.31, 0.66, z + 0.05),
    at(part(box(0.025, 0.1, 0.025), WOOD_DARK), 0.31, 0.72, z + 0.05),
  );
  return model;
}

/** A barricade: sharpened stakes crossed through a log, across the square from east to west. */
export function barricadeModel(): Group {
  const model = new Group();
  model.add(at(part(tube(0.07, 0.07, 1.0, 6), WOOD_DARK), 0, 0.3, 0, 0, 0, Math.PI / 2));
  for (const [i, x] of [-0.36, -0.12, 0.12, 0.36].entries()) {
    const lean = i % 2 ? 0.75 : -0.75;
    const stake = new Group();
    stake.add(
      at(part(tube(0.035, 0.035, 0.6, 5), WOOD), 0, 0, 0),
      at(part(cone(0.035, 0.12, 5), WOOD_LIGHT), 0, 0.36, 0),
      at(part(cone(0.035, 0.12, 5), WOOD_LIGHT), 0, -0.36, 0, Math.PI),
    );
    model.add(place(stake, x, 0.3, 0, lean));
  }
  model.add(at(part(box(0.06, 0.04, 0.06), IRON), 0, 0.37, 0));
  return model;
}

/** A brazier: an iron bowl on three legs, heaped with glowing coals and flames. Takes a metal colour. */
export function brazierModel(metal: number = IRON): Group {
  const model = new Group();
  for (const angle of [0, 2.1, 4.2]) {
    const x = Math.sin(angle) * 0.17;
    const z = Math.cos(angle) * 0.17;
    model.add(rod([x * 1.4, 0, z * 1.4], [x * 0.7, 0.5, z * 0.7], 0.04, metal));
  }
  model.add(
    at(part(tube(0.24, 0.13, 0.16, 8), metal), 0, 0.55, 0),
    at(part(tube(0.25, 0.25, 0.03, 8), shade(metal, 1.3)), 0, 0.63, 0),
    at(part(tube(0.08, 0.08, 0.04, 6), metal), 0, 0.3, 0),
    at(shinyPart(lump(0.07), EMBER, 0.8), -0.08, 0.63, 0.04),
    at(shinyPart(lump(0.07), EMBER, 0.8), 0.08, 0.63, -0.04),
    at(shinyPart(lump(0.06), EMBER, 0.8), 0.02, 0.64, 0.1),
    place(flame(0.12), 0, 0.62, 0),
    place(flame(0.07), 0.1, 0.63, 0.05),
    place(flame(0.07), -0.1, 0.63, -0.04),
  );
  return model;
}

/** A banner on a pole: dwarven red cloth with a gold hammer, on a stone footing. */
export function bannerPoleModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  const cloth = 0x8a2a2a;
  model.add(
    at(part(chamferBox(0.3, 0.12, 0.3, 0.03), s.light), 0, 0.06, 0),
    at(part(tube(0.025, 0.03, 1.25, 6), WOOD_DARK), 0, 0.68, 0),
    at(part(cone(0.04, 0.1, 4), BRASS), 0, 1.35, 0),
    at(part(box(0.5, 0.03, 0.03), WOOD_DARK), 0, 1.2, 0.035),
    at(part(box(0.44, 0.5, 0.02), cloth), 0, 0.94, 0.04),
    at(part(cone(0.22, 0.14, 3), cloth), 0, 0.62, 0.04, Math.PI, 0, 0),
    at(part(box(0.44, 0.03, 0.022), GOLD), 0, 1.16, 0.045),
    // The emblem: a hammer.
    at(part(box(0.03, 0.22, 0.01), GOLD), 0, 0.9, 0.055),
    at(part(box(0.14, 0.07, 0.01), GOLD), 0, 1.02, 0.055),
  );
  return model;
}

/** A statue of a dwarf king: stern and bearded, crowned, hands on a great hammer, on a chamfered plinth. A chip is broken off. */
export function dwarfKingStatueModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  const carved = s.light;
  const darker = shade(s.light, 0.82);
  model.add(
    at(part(chamferBox(0.64, 0.14, 0.64, 0.04), s.dark), 0, 0.07, 0),
    at(part(chamferBox(0.54, 0.14, 0.54, 0.04), s.trim), 0, 0.21, 0),
    // The figure.
    at(part(box(0.12, 0.16, 0.14), darker), -0.09, 0.36, 0),
    at(part(box(0.12, 0.16, 0.14), darker), 0.09, 0.36, 0),
    at(part(tube(0.17, 0.22, 0.36, 6), carved), 0, 0.6, 0),
    at(part(tube(0.12, 0.12, 0.12, 6), carved), 0, 0.84, 0),
    at(part(lump(0.13), carved), 0, 0.92, 0.0),
    at(part(cone(0.12, 0.34, 5), darker), 0, 0.74, 0.1, Math.PI + 0.2),
    at(part(tube(0.11, 0.12, 0.08, 6), darker), 0, 1.04, 0),
    at(part(cone(0.03, 0.07, 4), darker), 0.07, 1.11, 0.05),
    at(part(cone(0.03, 0.07, 4), darker), -0.07, 1.11, 0.05),
    at(part(cone(0.03, 0.07, 4), darker), 0, 1.11, -0.08),
    at(part(cone(0.03, 0.07, 4), darker), 0, 1.11, 0.09),
    // Hands resting on the hammer, its head on the plinth.
    at(part(box(0.07, 0.5, 0.07), darker), 0, 0.53, 0.25),
    at(part(chamferBox(0.26, 0.14, 0.15, 0.02), darker), 0, 0.35, 0.25),
    at(part(lump(0.06), carved), -0.05, 0.74, 0.24),
    at(part(lump(0.06), carved), 0.05, 0.74, 0.24),
    // The broken chip, fallen on the floor.
    at(part(lump(0.06), s.trim), 0.36, 0.04, 0.32),
  );
  return model;
}

/** A wall torch on the north wall: an iron bracket holding a burning wooden torch. */
export function wallTorchModel(): Group {
  const model = new Group();
  model.add(
    at(part(chamferBox(0.16, 0.26, 0.04, 0.012), IRON), 0, 0.75, -0.48),
    rod([0, 0.7, -0.47], [0, 0.76, -0.32], 0.045, IRON),
    at(part(tube(0.075, 0.05, 0.09, 6), IRON), 0, 0.78, -0.31, -0.35),
    rod([0, 0.62, -0.36], [0, 0.98, -0.24], 0.06, WOOD),
    at(part(tube(0.06, 0.05, 0.08, 6), 0x3a2a1e), 0, 0.99, -0.235, -0.35),
    place(flame(0.14), 0, 1.0, -0.22),
  );
  return model;
}

/** An anvil on a stone block, a smith's hammer lying across it. */
export function anvilModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  model.add(
    at(part(chamferBox(0.36, 0.24, 0.3, 0.03), s.mid), 0, 0.12, 0),
    at(part(box(0.26, 0.06, 0.18), IRON), 0, 0.27, 0),
    at(part(box(0.14, 0.1, 0.1), IRON), 0, 0.35, 0),
    at(part(chamferBox(0.36, 0.08, 0.16, 0.015), IRON), 0.02, 0.44, 0),
    at(part(cone(0.06, 0.2, 4), IRON), -0.25, 0.44, 0, 0, Math.PI / 4, Math.PI / 2),
    at(part(box(0.32, 0.005, 0.14), STEEL), 0.04, 0.483, 0),
    at(part(box(0.035, 0.035, 0.3), WOOD), 0.08, 0.5, 0.02, 0, 0.5),
    at(part(box(0.07, 0.06, 0.06), STEEL), 0.15, 0.51, -0.11, 0, 0.5),
  );
  return model;
}

/** A mushroom-growing tray: a trough of dark soil on legs, packed with pale mushrooms. The garrison's addiction. */
export function mushroomTrayModel(): Group {
  const model = new Group();
  for (const [x, z] of [[-0.36, -0.16], [0.36, -0.16], [-0.36, 0.16], [0.36, 0.16]] as const) {
    model.add(at(part(box(0.05, 0.3, 0.05), WOOD_DARK), x, 0.15, z));
  }
  model.add(
    at(part(box(0.84, 0.14, 0.42), WOOD), 0, 0.35, 0),
    at(part(box(0.76, 0.02, 0.34), 0x3a2a1e), 0, 0.42, 0),
  );
  const stem = 0xe8dcc0;
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 2; j++) {
      const h = 0.06 + ((i + j) % 3) * 0.025;
      const cap = (i + j) % 2 ? 0xd8c8a0 : 0xb8a07a;
      model.add(place(mushroom(h, 0.045, cap, stem), -0.3 + i * 0.12, 0.43, -0.08 + j * 0.16));
    }
  }
  return model;
}

// ---------------------------------------------------------------------------
// The Darkness (levels 15–16)
// ---------------------------------------------------------------------------

/** A web across a square, from east to west, wall to wall and floor to roof. Faintly pale in the dark. */
export function webSquareModel(): Group {
  const model = new Group();
  const hub: Vec = [0.02, 0.62, 0];
  const anchors: Vec[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 + 0.2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const scale = Math.min(0.5 / Math.max(Math.abs(dx), 1e-3), 0.62 / Math.max(Math.abs(dy), 1e-3));
    anchors.push([hub[0] + dx * scale, hub[1] + dy * scale, 0]);
  }
  model.add(web(hub, anchors, [0.22, 0.42, 0.62, 0.8], true));
  return model;
}

/** A web in the north-west corner, slung between the two walls. */
export function webCornerModel(): Group {
  const model = new Group();
  const hub: Vec = [-0.3, 0.82, -0.3];
  const anchors: Vec[] = [
    [-0.5, 0.25, 0.1],
    [-0.5, 0.7, 0.2],
    [-0.5, 1.2, 0.1],
    [-0.5, 1.25, -0.5],
    [0.1, 1.2, -0.5],
    [0.2, 0.7, -0.5],
    [0.1, 0.25, -0.5],
  ];
  model.add(web(hub, anchors, [0.3, 0.55, 0.8], false));
  model.add(rod([-0.5, 0.25, 0.1], [-0.5, 0.25, -0.5], 0.01, SILK, silk), rod([0.1, 0.25, -0.5], [-0.5, 0.25, -0.5], 0.01, SILK, silk));
  return model;
}

/** A cluster of spider egg sacs: pale, glistening, bound to the floor with silk. */
export function eggSacsModel(): Group {
  const model = new Group();
  const egg = 0xe8e0c8;
  const sheen = 0xd0d8a8;
  const sacs: [number, number, number, number][] = [
    [0, 0, 0.16, 0],
    [0.2, 0.1, 0.12, 1],
    [-0.18, 0.12, 0.11, 1],
    [0.06, -0.2, 0.12, 0],
    [-0.12, -0.12, 0.09, 1],
    [0.1, 0.2, 0.08, 0],
  ];
  for (const [x, z, r, kind] of sacs) {
    model.add(at(blob(r, kind ? sheen : egg, 1, 1.25, 1, glowing(0.12)), x, r * 1.1, z));
  }
  model.add(
    rod([0, 0.35, 0], [-0.35, 0, 0.1], 0.008, SILK, silk),
    rod([0, 0.35, 0], [0.38, 0, -0.1], 0.008, SILK, silk),
    rod([0, 0.35, 0], [0.1, 0, 0.4], 0.008, SILK, silk),
    rod([0, 0.35, 0], [-0.05, 0, -0.42], 0.008, SILK, silk),
  );
  return model;
}

/** A cocooned victim lying on the floor: a long silk bundle bound with strands, one boot poking out. */
export function cocoonModel(): Group {
  const model = new Group();
  const wrap = 0xd8d4c8;
  const body = new Group();
  body.add(
    at(blob(0.2, wrap, 0.7, 0.6, 2.0), 0, 0, 0),
    at(blob(0.12, wrap, 1, 0.9, 1), 0, 0.02, -0.4),
  );
  for (const z of [-0.28, -0.1, 0.08, 0.24]) body.add(place(ring(0.13, 0.012, 0xf0f0f4), 0, 0, z, 0));
  body.add(at(part(box(0.08, 0.1, 0.12), 0x3a2a1e), 0.02, -0.02, 0.43));
  model.add(place(body, 0, 0.12, 0, 0, 0.5));
  model.add(rod([-0.2, 0.15, 0.1], [-0.42, 0, 0.3], 0.008, SILK, silk), rod([0.15, 0.15, -0.2], [0.4, 0, -0.3], 0.008, SILK, silk));
  return model;
}

/** A rock with glowing mushrooms sprouting from it: a little light in the Darkness. */
export function glowcapRockModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  const glow = 0x40e0c0;
  model.add(
    at(blob(0.24, s.dark, 1.3, 0.8, 1.1), 0, 0.15, 0),
    at(blob(0.14, s.trim, 1.2, 0.8, 1), 0.22, 0.08, 0.15),
    place(mushroom(0.14, 0.08, glow, 0xd8e8e0, 0.9), -0.05, 0.3, 0.02),
    place(mushroom(0.1, 0.06, 0x80f0ff, 0xd8e8e0, 0.9), 0.1, 0.26, 0.08, 0, 0, -0.3),
    place(mushroom(0.08, 0.05, glow, 0xd8e8e0, 0.9), -0.18, 0.22, 0.1, 0.2, 0, 0.4),
    place(mushroom(0.07, 0.04, 0x80f0ff, 0xd8e8e0, 0.9), 0.25, 0.14, 0.2, 0, 0, -0.4),
  );
  return model;
}

// ---------------------------------------------------------------------------
// The Fire Deep (levels 17–18)
// ---------------------------------------------------------------------------

/** A lava pool filling the square: glowing orange melt with plates of dark crust and a rocky rim. */
export function lavaPoolModel(): Group {
  const model = new Group();
  const crust = 0x2a2220;
  const rim = 0x3a302c;
  model.add(at(shinyPart(box(0.96, 0.04, 0.96), 0xff6a1a, 0.95), 0, 0.0, 0));
  const plates: [number, number, number, number, number][] = [
    [-0.2, -0.15, 0.22, 0.16, 0.3],
    [0.22, 0.1, 0.18, 0.2, -0.4],
    [-0.05, 0.28, 0.14, 0.1, 0.8],
  ];
  for (const [x, z, w, d, turn] of plates) model.add(at(part(chamferBox(w, 0.04, d, 0.012), crust), x, 0.03, z, 0, turn));
  for (const [x, z] of [[0.05, -0.05], [-0.28, 0.2], [0.3, -0.28]] as const) {
    model.add(at(blob(0.045, FLAME_CORE, 1.2, 0.5, 1.2, glowing(1.0)), x, 0.025, z));
  }
  for (const [x, z, w, d] of [[0, -0.47, 1, 0.07], [0, 0.47, 1, 0.07], [-0.47, 0, 0.07, 0.86], [0.47, 0, 0.07, 0.86]] as const) {
    model.add(at(part(chamferBox(w, 0.06, d, 0.015), rim), x, 0.03, z));
  }
  return model;
}

/** A forge against the north wall: a stone hearth of glowing coals, a hood and chimney, and leather bellows. */
export function forgeModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  const z = -0.25;
  model.add(
    at(part(chamferBox(0.72, 0.44, 0.48, 0.04), s.mid), 0, 0.22, z),
    at(part(box(0.5, 0.04, 0.3), 0x1a1410), 0, 0.43, z + 0.02),
    at(shinyPart(lump(0.07), EMBER, 0.9), -0.12, 0.45, z + 0.02),
    at(shinyPart(lump(0.08), FLAME, 0.9), 0.02, 0.46, z + 0.04),
    at(shinyPart(lump(0.07), EMBER, 0.9), 0.14, 0.45, z),
    place(flame(0.07), 0.02, 0.47, z + 0.04),
    at(part(chamferBox(0.78, 0.06, 0.52, 0.02), s.light), 0, 0.47, z, 0, 0, 0),
    at(part(tube(0.12, 0.3, 0.35, 4), s.dark), 0, 0.98, z - 0.06, 0, Math.PI / 4),
    at(part(box(0.18, 0.4, 0.18), s.dark), 0, 1.3, z - 0.06),
    at(part(box(0.06, 0.32, 0.06), s.dark), -0.31, 0.65, z - 0.15),
    at(part(box(0.06, 0.32, 0.06), s.dark), 0.31, 0.65, z - 0.15),
  );
  // The bellows, at the east side, pointing into the hearth.
  const bellows = new Group();
  bellows.add(
    at(part(box(0.16, 0.02, 0.3), WOOD), 0, 0.06, 0, 0.12),
    at(part(box(0.16, 0.02, 0.3), WOOD), 0, -0.04, 0, -0.06),
    at(part(box(0.14, 0.08, 0.24), 0x7a4a2a), 0, 0.01, 0.02),
    at(part(cone(0.03, 0.12, 5), BRASS), 0, 0.01, -0.2, -Math.PI / 2),
    at(part(box(0.03, 0.02, 0.14), WOOD_DARK), 0, 0.08, 0.2, 0.12),
  );
  model.add(place(bellows, 0.44, 0.35, z + 0.02, 0, -0.2));
  return model;
}

/** A steam vent: a cracked rock mound with a hot red throat, steam pouring up. */
export function steamVentModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  model.add(
    at(part(tube(0.12, 0.34, 0.22, 7), s.dark), 0, 0.11, 0),
    at(blob(0.1, s.trim, 1.3, 0.6, 1), 0.25, 0.05, 0.15),
    at(blob(0.08, s.trim, 1.3, 0.6, 1), -0.22, 0.05, -0.18),
    at(shinyPart(tube(0.08, 0.08, 0.02, 7), EMBER, 0.9), 0, 0.215, 0),
    at(part(box(0.25, 0.01, 0.025), 0x1a1410), 0.12, 0.2, 0.1, 0, 0.6, -0.4),
    at(clear(lump(0.1), 0xf0f0f0, 0.6, 0.2), 0, 0.32, 0),
    at(clear(lump(0.13), 0xf0f0f0, 0.45, 0.2), 0.03, 0.5, 0.02),
    at(clear(lump(0.16), 0xf0f0f0, 0.3, 0.2), -0.02, 0.72, 0.0),
  );
  return model;
}

/** Obsidian shards: tall glassy black blades jutting from dark rock, with a violet sheen. */
export function obsidianShardModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  const glass = 0x1c1626;
  const sheen = 0x3a2a50;
  model.add(at(blob(0.22, s.dark, 1.4, 0.4, 1.2), 0, 0.04, 0));
  const shards: [number, number, number, number, number, number, number][] = [
    [0, 0, 0.1, 0.75, 0.05, 0.05, glass],
    [0.15, 0.08, 0.07, 0.45, 0.2, -0.45, sheen],
    [-0.16, 0.06, 0.07, 0.5, -0.1, 0.4, glass],
    [0.02, -0.14, 0.06, 0.38, -0.5, 0.1, sheen],
    [-0.06, 0.16, 0.05, 0.28, 0.5, 0.2, glass],
  ];
  for (const [x, z, r, h, rx, rz, colour] of shards) {
    model.add(at(shinyPart(cone(r, h, 4), colour, 0.05, 140), x, h / 2 + 0.02, z, rx, x * 4, rz));
  }
  return model;
}

/** A chain hung from an iron bracket high on the north wall, ending in a hook over the lava. */
export function hangingChainModel(): Group {
  const model = new Group();
  model.add(
    at(part(box(0.14, 0.16, 0.03), IRON), 0, 1.15, -0.485),
    rod([0, 1.2, -0.47], [0, 1.2, -0.12], 0.04, IRON),
    at(part(box(0.06, 0.06, 0.06), IRON), 0, 1.18, -0.12),
  );
  const links = 11;
  for (let i = 0; i < links; i++) {
    const link = part(new TorusGeometry(0.035, 0.011, 4, 6), STEEL);
    link.scale.set(1, 1.5, 1);
    model.add(at(link, 0, 1.12 - i * 0.075, -0.12, 0, (i % 2) * (Math.PI / 2)));
  }
  const hookY = 1.12 - links * 0.075;
  model.add(
    at(part(box(0.02, 0.1, 0.02), IRON), 0, hookY - 0.02, -0.12),
    at(part(new TorusGeometry(0.05, 0.014, 4, 8, Math.PI * 1.3), IRON), 0, hookY - 0.1, -0.12, 0, 0, Math.PI * 0.85),
  );
  return model;
}

// ---------------------------------------------------------------------------
// The Temple of Yoblled (level 20)
// ---------------------------------------------------------------------------

/** An altar: a stepped stone block with a gold band, a purple runner, candles and a gold bowl. */
export function altarModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  const runner = 0x5a2a7a;
  model.add(
    at(part(chamferBox(0.92, 0.1, 0.62, 0.03), s.dark), 0, 0.05, 0),
    at(part(chamferBox(0.8, 0.42, 0.48, 0.03), s.light), 0, 0.31, 0),
    at(part(box(0.82, 0.04, 0.5), GOLD), 0, 0.44, 0),
    at(part(box(0.24, 0.02, 0.52), runner), 0, 0.53, 0),
    at(part(box(0.24, 0.22, 0.02), runner), 0, 0.42, 0.25),
    at(part(cone(0.12, 0.06, 3), GOLD), 0, 0.31, 0.255, Math.PI / 2, 0, Math.PI),
    at(shinyPart(tube(0.09, 0.05, 0.06, 8), GOLD, 0.15), 0, 0.57, 0),
  );
  for (const x of [-0.3, 0.3]) {
    model.add(
      at(part(tube(0.025, 0.025, 0.14, 6), 0xf0e6c8), x, 0.6, 0.05),
      at(part(tube(0.05, 0.05, 0.015, 6), GOLD), x, 0.53, 0.05),
      place(flame(0.03), x, 0.67, 0.05),
    );
  }
  return model;
}

/** A great temple pillar: a square base, a fluted shaft with carved bands and a face, and a broad capital. */
export function carvedPillarModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  model.add(
    at(part(chamferBox(0.64, 0.12, 0.64, 0.035), s.dark), 0, 0.06, 0),
    at(part(chamferBox(0.52, 0.1, 0.52, 0.03), s.trim), 0, 0.17, 0),
    at(part(tube(0.2, 0.22, 0.86, 8), s.light), 0, 0.65, 0),
    at(part(tube(0.225, 0.225, 0.05, 8), GOLD), 0, 0.34, 0),
    at(part(tube(0.215, 0.215, 0.05, 8), GOLD), 0, 0.98, 0),
    at(part(tube(0.3, 0.21, 0.1, 8), s.trim), 0, 1.13, 0),
    at(part(chamferBox(0.6, 0.08, 0.6, 0.03), s.dark), 0, 1.22, 0),
  );
  // A carved face on the shaft's front.
  model.add(
    at(part(box(0.18, 0.2, 0.04), shade(s.light, 0.85)), 0, 0.68, 0.2),
    at(part(box(0.05, 0.03, 0.02), s.dark), -0.045, 0.72, 0.225),
    at(part(box(0.05, 0.03, 0.02), s.dark), 0.045, 0.72, 0.225),
    at(part(box(0.08, 0.02, 0.02), s.dark), 0, 0.63, 0.225),
  );
  return model;
}

/** The temple's brazier: the same tripod in gold, raised on a stone step. */
export function templeBrazierModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  model.add(at(part(chamferBox(0.6, 0.1, 0.6, 0.03), stones(palette).light), 0, 0.05, 0), place(brazierModel(GOLD), 0, 0.1, 0));
  return model;
}

/** The collection box for the Oracle's temple fund: a brass-cornered chest with a coin slot, on a stone pedestal. */
export function collectionBoxModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  model.add(
    at(part(chamferBox(0.36, 0.08, 0.36, 0.025), s.dark), 0, 0.04, 0),
    at(part(chamferBox(0.26, 0.4, 0.26, 0.02), s.light), 0, 0.28, 0),
    at(part(box(0.34, 0.24, 0.26), WOOD), 0, 0.6, 0),
    at(part(chamferBox(0.36, 0.05, 0.28, 0.015), WOOD_DARK), 0, 0.745, 0),
    at(part(box(0.12, 0.01, 0.025), 0x101010), 0, 0.775, 0),
    at(shinyPart(box(0.16, 0.08, 0.01), BRASS, 0.15), 0, 0.6, 0.135),
    at(part(box(0.1, 0.012, 0.005), 0x3a2a1e), 0, 0.61, 0.142),
    at(part(box(0.06, 0.012, 0.005), 0x3a2a1e), 0, 0.59, 0.142),
  );
  for (const x of [-0.16, 0.16]) for (const z of [-0.12, 0.12]) model.add(at(part(box(0.04, 0.29, 0.04), BRASS), x, 0.62, z));
  model.add(at(shinyPart(tube(0.03, 0.03, 0.01, 8), GOLD, 0.15), 0.06, 0.79, 0.02, 0.2));
  return model;
}

/** A golden statue: a robed figure on a plinth holding up the Amulet, which glows. */
export function goldenStatueModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  const gold = (geometry: BufferGeometry): Mesh => shinyPart(geometry, GOLD, 0.15, 100);
  model.add(
    at(part(chamferBox(0.56, 0.2, 0.56, 0.04), s.dark), 0, 0.1, 0),
    at(part(box(0.58, 0.03, 0.58), GOLD), 0, 0.215, 0),
    at(gold(tube(0.12, 0.24, 0.6, 8)), 0, 0.53, 0),
    at(gold(tube(0.1, 0.13, 0.12, 8)), 0, 0.88, 0),
    at(shinyPart(lump(0.09), 0xf0d070, 0.15, 100), 0, 0.98, 0.01),
    at(gold(tube(0.11, 0.13, 0.14, 8)), 0, 1.0, -0.04),
    at(gold(cone(0.11, 0.1, 8)), 0, 1.11, -0.04),
    at(part(tube(0.245, 0.245, 0.04, 8), 0xa07818), 0, 0.25, 0),
    at(part(tube(0.135, 0.135, 0.04, 8), 0xa07818), 0, 0.84, 0),
    rod([0.12, 0.84, 0], [0.2, 1.02, 0.1], 0.06, 0xf0d070, (g, c) => shinyPart(g, c, 0.15, 100)),
    rod([0.2, 1.02, 0.1], [0.1, 1.2, 0.12], 0.055, 0xf0d070, (g, c) => shinyPart(g, c, 0.15, 100)),
    rod([-0.12, 0.84, 0], [-0.2, 1.02, 0.1], 0.06, 0xf0d070, (g, c) => shinyPart(g, c, 0.15, 100)),
    rod([-0.2, 1.02, 0.1], [-0.1, 1.2, 0.12], 0.055, 0xf0d070, (g, c) => shinyPart(g, c, 0.15, 100)),
    at(shinyPart(lump(0.08), 0x50e0ff, 0.9), 0, 1.25, 0.12),
    at(part(new TorusGeometry(0.09, 0.012, 4, 8), GOLD), 0, 1.25, 0.11),
  );
  return model;
}

/** A temple doorway: two chamfered stone posts and a lintel with a peaked gold-set keystone, spanning the square east to west. */
export function templeArchModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const s = stones(palette);
  for (const x of [-0.38, 0.38]) {
    model.add(
      at(part(chamferBox(0.26, 0.12, 0.34, 0.03), s.dark), x, 0.06, 0),
      at(part(chamferBox(0.2, 0.92, 0.26, 0.03), s.light), x, 0.58, 0),
      at(part(box(0.21, 0.04, 0.27), GOLD), x, 0.9, 0),
    );
  }
  model.add(
    at(part(chamferBox(1.0, 0.16, 0.32, 0.035), s.trim), 0, 1.12, 0),
    at(part(cone(0.16, 0.16, 4), s.light), 0, 1.28, 0, 0, Math.PI / 4),
    at(shinyPart(lump(0.04), 0x50e0ff, 0.7), 0, 1.12, 0.17),
    at(part(box(0.5, 0.03, 0.02), GOLD), 0, 1.07, 0.165),
  );
  return model;
}

// ---------------------------------------------------------------------------
// The Oracle's sanctuary
// ---------------------------------------------------------------------------

const PALE_STONE = 0xe0d8c8;
const PALE_STONE_DARK = 0xb8ae9c;
const SILVER = 0xc8d0d8;

/** A graceful fountain: an eight-sided pale basin, a slender column and a high bowl spilling water. */
export function fountainModel(): Group {
  const model = new Group();
  const water = 0x5ab8e0;
  model.add(
    at(part(tube(0.44, 0.46, 0.2, 8), PALE_STONE), 0, 0.1, 0),
    place(ring(0.42, 0.045, PALE_STONE_DARK), 0, 0.22, 0, Math.PI / 2, 0, Math.PI / 8),
    at(clear(tube(0.41, 0.41, 0.02, 8), water, 0.85, 0.35), 0, 0.21, 0),
    at(part(tube(0.05, 0.08, 0.5, 6), PALE_STONE), 0, 0.42, 0),
    at(part(tube(0.18, 0.06, 0.08, 8), PALE_STONE), 0, 0.7, 0),
    at(clear(tube(0.16, 0.16, 0.015, 8), water, 0.8, 0.3), 0, 0.735, 0),
    at(part(tube(0.02, 0.04, 0.15, 6), PALE_STONE_DARK), 0, 0.8, 0),
    at(part(lump(0.035), SILVER), 0, 0.9, 0),
  );
  // Thin falls of water from the high bowl's rim into the basin.
  for (const angle of [0.4, 2.0, 3.6, 5.2]) {
    const x = Math.sin(angle);
    const z = Math.cos(angle);
    model.add(rod([x * 0.17, 0.72, z * 0.17], [x * 0.3, 0.19, z * 0.3], 0.025, water, (g, c) => clear(g, c, 0.6, 0.35)));
  }
  return model;
}

/** A lantern tree: a slender silver-barked tree with gold-green leaves and small glowing lanterns hung from its boughs. */
export function lanternTreeModel(): Group {
  const model = new Group();
  const bark = 0xb8c0c8;
  const leaf = 0x8ab04a;
  const leafLight = 0xc0c860;
  model.add(
    at(part(tube(0.05, 0.09, 0.9, 6), bark), 0, 0.45, 0),
    at(blob(0.1, bark, 1.6, 0.4, 1.6), 0, 0.03, 0),
    rod([0, 0.6, 0], [0.32, 0.92, 0.05], 0.04, bark),
    rod([0, 0.7, 0], [-0.3, 0.98, -0.08], 0.04, bark),
    rod([0, 0.8, 0], [0.05, 1.05, 0.28], 0.035, bark),
    at(blob(0.2, leaf, 1.3, 0.7, 1.2), 0, 1.08, 0),
    at(blob(0.15, leafLight, 1.3, 0.7, 1.2), 0.3, 0.98, 0.05),
    at(blob(0.15, leaf, 1.3, 0.7, 1.2), -0.28, 1.04, -0.08),
    at(blob(0.12, leafLight, 1.2, 0.7, 1.2), 0.06, 1.1, 0.26),
  );
  for (const [x, z, drop] of [[0.32, 0.05, 0.22], [-0.3, -0.08, 0.28], [0.05, 0.28, 0.2]] as const) {
    const top = 0.9 - (x < 0 ? -0.06 : 0);
    model.add(
      rod([x, top, z], [x, top - drop, z], 0.008, SILVER),
      at(shinyPart(box(0.06, 0.08, 0.06), FLAME_CORE, 1.0), x, top - drop - 0.04, z),
      at(part(cone(0.05, 0.04, 4), SILVER), x, top - drop + 0.01, z, 0, Math.PI / 4),
    );
  }
  return model;
}

/** A carved bench of pale wood, with scrolled ends and a leaf-carved back. */
export function carvedBenchModel(): Group {
  const model = new Group();
  const wood = 0xc8a878;
  const darker = 0x9a7a50;
  model.add(
    at(part(chamferBox(0.84, 0.06, 0.28, 0.02), wood), 0, 0.3, 0.02),
    at(part(box(0.8, 0.2, 0.04), wood), 0, 0.52, -0.14, -0.15),
    at(part(box(0.82, 0.04, 0.06), darker), 0, 0.64, -0.16, -0.15),
  );
  for (const x of [-0.37, 0.37]) {
    model.add(
      at(part(box(0.06, 0.28, 0.24), darker), x, 0.14, 0.02),
      at(part(tube(0.07, 0.07, 0.07, 8), darker), x, 0.35, 0.12, 0, 0, Math.PI / 2),
      at(part(box(0.05, 0.42, 0.05), darker), x, 0.45, -0.15, -0.15),
    );
  }
  for (const x of [-0.2, 0, 0.2]) {
    const sprig = part(cone(0.045, 0.12, 4), 0x8ab04a);
    model.add(at(sprig, x, 0.52, -0.115, Math.PI / 2 - 0.15, 0, 0));
  }
  return model;
}

/** The Oracle's tripod: three bronze legs holding a bowl from which sweet vapour curls. */
export function oracleTripodModel(): Group {
  const model = new Group();
  const bronze = 0xb07a3a;
  for (const angle of [0.5, 2.6, 4.7]) {
    const x = Math.sin(angle);
    const z = Math.cos(angle);
    model.add(
      rod([x * 0.28, 0, z * 0.28], [x * 0.12, 0.62, z * 0.12], 0.035, bronze),
      at(part(box(0.06, 0.03, 0.06), shade(bronze, 0.7)), x * 0.28, 0.015, z * 0.28),
    );
  }
  model.add(
    at(part(tube(0.18, 0.1, 0.12, 8), bronze), 0, 0.68, 0),
    at(part(tube(0.19, 0.19, 0.025, 8), shade(bronze, 0.7)), 0, 0.745, 0),
    at(shinyPart(tube(0.15, 0.15, 0.01, 8), 0xc890ff, 0.6), 0, 0.745, 0),
    at(clear(lump(0.11), 0xd8c0ff, 0.5, 0.35), 0, 0.84, 0),
    at(clear(lump(0.1), 0xd8c0ff, 0.4, 0.35), 0.05, 0.98, 0.02),
    at(clear(lump(0.08), 0xd8c0ff, 0.3, 0.35), -0.02, 1.11, -0.02),
  );
  return model;
}
