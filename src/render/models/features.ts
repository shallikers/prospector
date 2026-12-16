import { BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, RingGeometry, type BufferGeometry } from 'three';
import type { Palette } from '../../lab/lookSettings';
import { at, box, part, shinyPart, tube } from './parts';

/**
 * Batch 1 dungeon pieces, generated in code after the KayKit Dungeon
 * Remastered references: chunky stone with chamfered edges, two or three
 * tones per piece. Each square is 1 unit across, with the floor's top at y = 0.
 */

/** How deep the level below lies, seen through a chasm. */
export const CHASM_DEPTH = 2.4;

/**
 * A floor slab: square, with its top edges cut at an angle. With gaps on,
 * the slabs are a little smaller than their squares, so the grid shows
 * between them.
 */
export function floorGeometry(gaps: boolean): BufferGeometry {
  const size = gaps ? 0.93 : 1.0;
  // A four-sided cylinder turned by 45 degrees is a square; a smaller top gives the chamfer.
  const half = (size * Math.SQRT2) / 2;
  const geometry = new CylinderGeometry(half * 0.9, half, 0.1, 4, 1);
  geometry.rotateY(Math.PI / 4);
  geometry.translate(0, -0.05, 0);
  return geometry;
}

/** A wall block one unit each way, standing on the floor, its top face in the palette's top colour and its sides in the side colour. Each block is scaled to its place. */
export function wallGeometry(palette: Palette, kind: WallKind): BufferGeometry {
  const geometry = new BoxGeometry(1, 1, 1);
  geometry.translate(0, 0.5, 0);
  paintWall(geometry, palette, kind);
  return geometry;
}

/** Which kind of wall a block belongs to, for its colour. */
export type WallKind = 'room' | 'corridor';

/** Repaint a wall block for a new palette. `sideShade` darkens its sides, where stones are laid over them. */
export function paintWall(geometry: BufferGeometry, palette: Palette, kind: WallKind = 'room', sideShade = 1): void {
  const normals = geometry.getAttribute('normal');
  const top = new Color(palette.wallTop);
  const side = new Color(kind === 'room' ? palette.roomWall : palette.corridorWall).multiplyScalar(sideShade);
  const colours = new Float32Array(normals.count * 3);
  for (let i = 0; i < normals.count; i++) {
    const colour = normals.getY(i) > 0.5 ? top : side;
    colour.toArray(colours, i * 3);
  }
  const existing = geometry.getAttribute('color');
  if (existing && existing.count === normals.count) {
    // Repaint the colours already on the graphics card rather than leave an old buffer behind.
    (existing.array as Float32Array).set(colours);
    existing.needsUpdate = true;
  } else {
    geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  }
}

/** A square outline lying on the floor, for grid lines and highlights. */
export function squareOutline(width: number, size = 1): BufferGeometry {
  const outer = (size * Math.SQRT2) / 2;
  const inner = ((size - 2 * width) * Math.SQRT2) / 2;
  const geometry = new RingGeometry(inner, outer, 4, 1, Math.PI / 4);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

/** Which way a door's passage runs: north to south, or east to west. */
export type DoorFacing = 'northSouth' | 'eastWest';

/** The shape of a doorway: the wall around it, and the opening. */
export interface DoorShape {
  /** The wall's height, in squares. */
  readonly wallHeight: number;
  /** The opening's height, in squares. Walls lower than this cut it down. */
  readonly openingHeight: number;
  /** How far the walls stand back from each side of the square, as a share of the square. */
  readonly setback: number;
  /** How much further in than the walls the frame and lintel stand, on each side. */
  readonly inset: number;
  /** The lintel's height, in squares. */
  readonly lintelHeight: number;
  /** The width of each side of the frame, in squares. */
  readonly jamb: number;
  /** How far the lintel stands proud of the frame, front and back together. */
  readonly lintelOverhang: number;
  /** The door leaf's height, as a share of the opening. */
  readonly leafHeight: number;
}

/**
 * A heavy plank door standing open in a stone frame. The frame and its
 * lintel stand in from both faces of the wall. The wall above the lintel is
 * part of the level's walls, not of the door. Built for a north-south passage,
 * and turned for east-west.
 */
export function doorModel(palette: Palette, facing: DoorFacing, shape: DoorShape): Group {
  const model = new Group();
  const wall = Math.max(0.2, shape.wallHeight);
  const lintel = shape.lintelHeight;
  // A wall too low to span the doorway has plain posts and no lintel.
  const spanned = wall >= shape.openingHeight + lintel;
  const opening = spanned ? shape.openingHeight : wall;
  const depth = 1 - 2 * (shape.setback + shape.inset);
  const jamb = shape.jamb;
  model.add(
    at(part(box(jamb, opening, depth), palette.roomWall), -0.5 + jamb / 2, opening / 2, 0),
    at(part(box(jamb, opening, depth), palette.roomWall), 0.5 - jamb / 2, opening / 2, 0),
  );
  if (spanned) model.add(at(part(box(1.0, lintel, depth + shape.lintelOverhang), palette.trim), 0, opening + lintel / 2, 0));
  // The door leaf, swung open into the room against the side of the frame.
  const leaf = new Group();
  const leafHeight = opening * shape.leafHeight;
  const leafWidth = 1 - 2 * jamb;
  leaf.add(
    at(part(box(0.06, leafHeight, leafWidth), palette.door), 0, leafHeight / 2, leafWidth / 2),
    at(part(box(0.075, 0.05, leafWidth + 0.02), palette.trim), 0, leafHeight * 0.25, leafWidth / 2),
    at(part(box(0.075, 0.05, leafWidth + 0.02), palette.trim), 0, leafHeight * 0.75, leafWidth / 2),
  );
  leaf.position.set(-0.5 + jamb + 0.03, 0, depth / 2);
  leaf.rotation.y = -0.25;
  model.add(leaf);
  if (facing === 'eastWest') model.rotation.y = Math.PI / 2;
  return model;
}

/** Stairs down: steps cut into the floor, dropping into the dark. */
export function stairsModel(palette: Palette): Group {
  const model = new Group();
  model.add(
    at(part(box(1, 0.1, 0.12), palette.trim), 0, -0.05, -0.44),
    at(part(box(1, 0.1, 0.12), palette.trim), 0, -0.05, 0.44),
    at(part(box(0.12, 0.1, 0.76), palette.trim), -0.44, -0.05, 0),
    at(part(box(0.12, 0.1, 0.76), palette.trim), 0.44, -0.05, 0),
    at(part(box(0.76, 0.05, 0.76), 0x050404), 0, -0.75, 0),
  );
  for (let i = 0; i < 4; i++) {
    model.add(at(part(box(0.76, 0.12, 0.19), palette.wallTop), 0, -0.12 - i * 0.14, 0.285 - i * 0.19));
  }
  return model;
}

/** A health well: a low round stone rim, about knee height, holding clear water. */
export function wellModel(palette: Palette): Group {
  const model = new Group();
  model.add(
    at(part(tube(0.4, 0.44, 0.24, 8), palette.wallTop), 0, 0.12, 0),
    at(part(tube(0.31, 0.31, 0.02, 8), palette.wallSide), 0, 0.235, 0),
    at(shinyPart(tube(0.3, 0.3, 0.02, 8), 0x3aa8d8, 0.3, 120), 0, 0.2, 0),
  );
  return model;
}

/** The sides of a chasm square that drop away: north, south, east and west. */
export interface ChasmEdges {
  readonly north: boolean;
  readonly south: boolean;
  readonly east: boolean;
  readonly west: boolean;
}

/**
 * One square of a chasm. The level below shows faintly at the bottom.
 * Where the chasm meets the floor, a broken lip and a shaft wall drop down.
 */
export function chasmModel(palette: Palette, edges: ChasmEdges): Group {
  const model = new Group();
  const below = new Color(palette.lowerFloor);
  model.add(at(part(box(0.94, 0.08, 0.94), below), 0, -CHASM_DEPTH, 0));
  const shaft = new Color(palette.wallSide).multiplyScalar(0.55);
  const lip = new Color(palette.floorAlt);
  const sides: [boolean, number, number, number][] = [
    [edges.north, 0, -0.5, 0],
    [edges.south, 0, 0.5, Math.PI],
    [edges.east, 0.5, 0, -Math.PI / 2],
    [edges.west, -0.5, 0, Math.PI / 2],
  ];
  for (const [open, x, z, turn] of sides) {
    if (!open) continue;
    const side = new Group();
    side.add(at(part(box(1, CHASM_DEPTH, 0.06), shaft), 0, -CHASM_DEPTH / 2, 0));
    // A broken lip: three uneven stones jutting over the drop.
    for (const [offset, width, reach] of [[-0.3, 0.32, 0.12], [0.05, 0.26, 0.18], [0.33, 0.28, 0.1]] as const) {
      side.add(at(part(box(width, 0.1, reach), lip), offset, -0.05, reach / 2 + 0.03));
    }
    side.position.set(x, 0, z);
    side.rotation.y = turn;
    model.add(side);
  }
  return model;
}
