import { BufferGeometry, Color, Float32BufferAttribute, Group, TorusGeometry, Vector3, type ColorRepresentation, type Mesh } from 'three';
import { DEFAULT_LOOK, paletteFor, WALL_HEIGHTS, type Palette } from '../../lab/lookSettings';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';

/**
 * The maze and castle kit: dressed-stone building pieces for the Maze
 * (level 19) and the dwarves' Defences (levels 12 to 14). Each piece fits
 * the grid: one square is 1 unit, the floor top is y = 0 and walls stand
 * the default look's full height. A wall piece runs east to west across the
 * middle of its square, half a square thick (the look lab's setback of a
 * quarter on each side), with its show face to the south (+z).
 *
 * Every builder takes a palette, so the stone matches the floor and walls,
 * and falls back to the default look's.
 */

const DEFAULT_PALETTE = paletteFor(DEFAULT_LOOK);

/** The default look's wall height ("tall"). */
const H = WALL_HEIGHTS.tall;
/** A wall's thickness: half a square. */
const T = 0.5;
/** How far a dressed stone stands proud of the wall's core. */
const PROUD = 0.035;
const GAP = 0.024;
const COURSE = 0.22;
const BLOCK = 0.42;
const COPING = 0.08;

const IRON = 0x2c2e33;
const IRON_BRIGHT = 0x5d636b;
const DARK = 0x0b0c0f;
const FLAME = 0xff8a2a;
const FLAME_CORE = 0xffe08a;
const BANNER = 0x8a2a22;
const GOLD = 0xc9a227;

/** A colour from the palette, darkened or lightened by a share. */
function shade(colour: ColorRepresentation, share: number): Color {
  return new Color(colour).multiplyScalar(share);
}

/** A steady pseudo-random number from 0 to 1 for a whole number, so each piece looks the same every time. */
function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** The colours a piece of dressed stonework uses. */
interface Stone {
  readonly core: Color;
  readonly block: Color;
  readonly top: Color;
  readonly trim: Color;
}

function stoneOf(palette: Palette): Stone {
  return {
    core: shade(palette.roomWall, 0.6),
    block: new Color(palette.roomWall).lerp(new Color(palette.wallTop), 0.12),
    top: new Color(palette.wallTop),
    trim: new Color(palette.trim),
  };
}

/** A rectangle on a wall face, in the run's own x (along) and y (up). */
interface Rect {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

/** Cut a span by the rectangles that cross its course, leaving what is left over. */
function cutSpan(a: number, b: number, y0: number, y1: number, clear: readonly Rect[]): [number, number][] {
  let spans: [number, number][] = [[a, b]];
  for (const r of clear) {
    if (r.y1 <= y0 + 0.01 || r.y0 >= y1 - 0.01) continue;
    const next: [number, number][] = [];
    for (const [s, e] of spans) {
      if (r.x1 <= s || r.x0 >= e) {
        next.push([s, e]);
        continue;
      }
      if (r.x0 > s) next.push([s, r.x0]);
      if (r.x1 < e) next.push([r.x1, e]);
    }
    spans = next;
  }
  return spans;
}

/**
 * Courses of dressed blocks laid over one face of a run: staggered, each a
 * little different in length and tone, and left out where `clear` says.
 */
function faceStones(
  group: Group,
  stone: Stone,
  length: number,
  from: number,
  to: number,
  face: number,
  out: 1 | -1,
  clear: readonly Rect[],
  seed: number,
  name: string,
): void {
  const courses = Math.max(1, Math.round((to - from) / COURSE));
  const course = (to - from) / courses;
  for (let c = 0; c < courses; c++) {
    const y0 = from + c * course;
    const y1 = y0 + course;
    let a = -length / 2 - (c % 2) * BLOCK * 0.5 - hash(seed + c) * 0.1;
    let i = 0;
    while (a < length / 2) {
      const b = a + BLOCK * (0.8 + hash(seed * 7 + c * 13 + i) * 0.4);
      for (const [s, e] of cutSpan(Math.max(a, -length / 2), Math.min(b, length / 2), y0, y1, clear)) {
        if (e - s < 0.05) continue;
        const tone = 0.88 + hash(seed * 3 + c * 31 + i * 7) * 0.24;
        const mesh = part(box(e - s - GAP, course - GAP, PROUD), shade(stone.block, tone));
        mesh.name = name;
        group.add(at(mesh, (s + e) / 2, (y0 + y1) / 2, face + (out * PROUD) / 2));
      }
      a = b;
      i++;
    }
  }
}

/** An opening through or into a run of wall. */
interface Hole extends Rect {
  /** How deep it goes in from the front face; a through hole goes all the way. */
  readonly depth: number;
}

interface RunOptions {
  readonly length: number;
  readonly height?: number;
  readonly thickness?: number;
  readonly hole?: Hole;
  /** Places on the faces to leave bare of dressed blocks, for carvings and arches. */
  readonly clear?: readonly Rect[];
  readonly coping?: boolean;
  readonly seed?: number;
}

/**
 * A run of dressed-stone wall along x, centred on the origin: a dark core
 * with blocks laid on both faces and a coping stone along the top.
 */
function wallRun(stone: Stone, options: RunOptions): Group {
  const group = new Group();
  const length = options.length;
  const height = options.height ?? H;
  const thick = options.thickness ?? T;
  const seed = options.seed ?? 1;
  const hole = options.hole;
  const core = (x0: number, x1: number, y0: number, y1: number, depth = thick, z = 0): void => {
    if (x1 - x0 < 0.001 || y1 - y0 < 0.001) return;
    group.add(at(part(box(x1 - x0, y1 - y0, depth), stone.core), (x0 + x1) / 2, (y0 + y1) / 2, z));
  };
  const half = length / 2;
  // The core stops under the coping, so the two never fight over one face.
  const coreTop = options.coping === false ? height : height - COPING;
  if (!hole) {
    core(-half, half, 0, coreTop);
  } else {
    core(-half, hole.x0, 0, coreTop);
    core(hole.x1, half, 0, coreTop);
    core(hole.x0, hole.x1, 0, hole.y0);
    core(hole.x0, hole.x1, hole.y1, coreTop);
    if (hole.depth < thick) core(hole.x0, hole.x1, hole.y0, hole.y1, thick - hole.depth, -hole.depth / 2);
  }
  const top = options.coping === false ? height : height - COPING;
  const clear = [...(options.clear ?? []), ...(hole ? [hole] : [])];
  const backClear = [...(options.clear ?? []), ...(hole && hole.depth >= thick ? [hole] : [])];
  faceStones(group, stone, length, 0, top, thick / 2, 1, clear, seed, 'front');
  faceStones(group, stone, length, 0, top, -thick / 2, -1, backClear, seed + 50, 'back');
  if (options.coping !== false) {
    group.add(at(part(box(length, COPING, thick + 2 * PROUD + 0.02), stone.top), 0, height - COPING / 2, 0));
  }
  return group;
}

/** A square pier of stacked dressed blocks, for wall junctions and ends. */
function pier(stone: Stone, size: number, height: number, seed: number, capHeight = COPING): Group {
  const group = new Group();
  group.add(at(part(box(size, height - capHeight, size), stone.core), 0, (height - capHeight) / 2, 0));
  const courses = Math.max(1, Math.round((height - capHeight) / COURSE));
  const course = (height - capHeight) / courses;
  for (let c = 0; c < courses; c++) {
    const proud = c % 2 === 0 ? PROUD * 2 : PROUD * 1.4;
    const tone = 0.9 + hash(seed + c * 5) * 0.2;
    group.add(at(part(box(size + proud, course - GAP, size + proud), shade(stone.block, tone)), 0, (c + 0.5) * course, 0));
  }
  group.add(at(part(box(size + 0.1, capHeight, size + 0.1), stone.top), 0, height - capHeight / 2, 0));
  return group;
}

/** A short arm of wall from a junction's pier out to the edge of the square, pointing along `turn`. */
function arm(stone: Stone, turn: number, seed: number): Group {
  const run = wallRun(stone, { length: 0.25, seed });
  const holder = new Group();
  run.position.x = 0.375;
  holder.add(run);
  holder.rotation.y = turn;
  return holder;
}

/** Directions for junction arms: east, north, west and south, as turns about y. */
const EAST = 0;
const NORTH = Math.PI / 2;
const WEST = Math.PI;
const SOUTH = -Math.PI / 2;

/**
 * An arch over an opening in a run: a ring of wedge-shaped stones and the
 * fill above it, through the wall's whole thickness. `spring` is where the
 * curve starts and `half` is half the opening's width.
 */
function archOver(group: Group, stone: Stone, half: number, spring: number, thick: number, seed: number): void {
  const fills = 12;
  for (let i = 0; i < fills; i++) {
    const x0 = -half + (i * 2 * half) / fills;
    const x1 = x0 + (2 * half) / fills;
    const inner = Math.min(Math.abs(x0), Math.abs(x1));
    const y = spring + Math.sqrt(Math.max(0, half * half - inner * inner));
    group.add(at(part(box(x1 - x0, spring + half - y + 0.01, thick), stone.core), (x0 + x1) / 2, (y + spring + half) / 2, 0));
  }
  const ring = 9;
  const radial = 0.14;
  for (let k = 0; k < ring; k++) {
    const angle = ((k + 0.5) / ring) * Math.PI;
    const width = ((half + radial / 2) * Math.PI) / ring - 0.02;
    const r = half + radial / 2;
    const tone = k === Math.floor(ring / 2) ? 1.2 : 0.95 + hash(seed + k) * 0.15;
    group.add(
      at(part(box(width, radial, thick + 3 * PROUD), shade(stone.block, tone)), Math.cos(angle) * r, spring + Math.sin(angle) * r, 0, 0, 0, angle - Math.PI / 2),
    );
  }
}

/** A floor of dressed flagstones over a rectangle, laid in rows across x, on a dark bed of mortar. */
function flagstones(group: Group, palette: Palette, x0: number, x1: number, z0: number, z1: number, seed: number, rowDepth = 0.25): void {
  group.add(at(part(box(x1 - x0, 0.03, z1 - z0), shade(palette.floor, 0.35)), (x0 + x1) / 2, -0.005, (z0 + z1) / 2));
  const rows = Math.max(1, Math.round((z1 - z0) / rowDepth));
  const depth = (z1 - z0) / rows;
  for (let r = 0; r < rows; r++) {
    let a = x0 - (r % 2) * 0.17 - hash(seed + r) * 0.1;
    let i = 0;
    while (a < x1) {
      const b = a + 0.32 + hash(seed * 5 + r * 11 + i) * 0.22;
      const s = Math.max(a, x0);
      const e = Math.min(b, x1);
      if (e - s > 0.05) {
        const pick = hash(seed * 9 + r * 17 + i * 3);
        const colour = shade(pick > 0.5 ? palette.floor : palette.floorAlt, 0.92 + pick * 0.16);
        const lift = hash(seed + r * 3 + i * 19) * 0.008;
        group.add(at(part(box(e - s - 0.02, 0.03, depth - 0.02), colour), (s + e) / 2, 0.0 + lift, z0 + (r + 0.5) * depth));
      }
      a = b;
      i++;
    }
  }
}

/** A chain of iron links between two points. */
function chain(group: Group, from: [number, number, number], to: [number, number, number], linkSize = 0.035): void {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const length = Math.hypot(dx, dy, dz);
  const links = Math.max(2, Math.round(length / (linkSize * 1.6)));
  const holder = new Group();
  for (let i = 0; i < links; i++) {
    const link = part(new TorusGeometry(linkSize * 0.6, linkSize * 0.22, 4, 6), IRON);
    link.position.y = (i + 0.5) * (length / links);
    link.rotation.y = i % 2 === 0 ? 0 : Math.PI / 2;
    holder.add(link);
  }
  holder.position.set(...from);
  // Turn the holder so its y axis points along the chain.
  holder.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(dx, dy, dz).normalize());
  group.add(holder);
}

/** A triangular prism: a ramp rising from the south edge (+z) to `rise` at the north edge. */
function wedge(width: number, rise: number, depth: number): BufferGeometry {
  const w = width / 2;
  const d = depth / 2;
  const a = [-w, 0, d];
  const b = [w, 0, d];
  const c = [w, 0, -d];
  const e = [-w, 0, -d];
  const f = [w, rise, -d];
  const g = [-w, rise, -d];
  const faces = [
    [a, b, f], [a, f, g], // sloping top
    [a, c, b], [a, e, c], // underside
    [e, g, f], [e, f, c], // north end
    [a, g, e], // west side
    [b, c, f], // east side
  ];
  const positions: number[] = [];
  for (const face of faces) for (const point of face) positions.push(...(point as [number, number, number]));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// ---------------------------------------------------------------------------
// Maze walls
// ---------------------------------------------------------------------------

/** A straight run of dressed-stone wall, east to west across its square. Look for staggered courses and a pale coping. */
export function straightWallModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  model.add(wallRun(stoneOf(palette), { length: 1, seed: 3 }));
  return model;
}

/** A corner: a pier with arms west and north. Look for the quoin courses at the turn. */
export function cornerWallModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  model.add(pier(stone, T, H, 5), arm(stone, WEST, 6), arm(stone, NORTH, 7));
  return model;
}

/** A T-junction: arms west, east and north from a central pier. */
export function teeWallModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  model.add(pier(stone, T, H, 8), arm(stone, WEST, 9), arm(stone, EAST, 10), arm(stone, NORTH, 11));
  return model;
}

/** A cross-junction: four arms meeting at a pillar that rises above them, with a pointed cap. */
export function crossWallModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  const pillar = pier(stone, 0.56, H + 0.15, 12, 0.12);
  model.add(pillar, arm(stone, WEST, 13), arm(stone, EAST, 14), arm(stone, NORTH, 15), arm(stone, SOUTH, 16));
  model.add(at(part(cone(0.42, 0.22, 4), stone.top), 0, H + 0.26, 0, 0, Math.PI / 4));
  return model;
}

/** An end cap: a wall from the west stopping at a pier in the middle of the square, topped by a stone ball. */
export function endWallModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  model.add(pier(stone, 0.56, H, 17, 0.1), arm(stone, WEST, 18));
  model.add(at(part(tube(0.12, 0.16, 0.06, 6), stone.trim), 0, H + 0.03, 0), at(part(lump(0.13), stone.top), 0, H + 0.16, 0));
  return model;
}

/** A wall with a niche: an arched alcove with a stone sill, holding a lit candle stub. */
export function nicheWallModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  const half = 0.2;
  const spring = 0.62;
  model.add(wallRun(stone, { length: 1, seed: 19, hole: { x0: -half, x1: half, y0: 0.32, y1: spring + half, depth: 0.24 } }));
  // The arch over the alcove only goes as deep as the alcove.
  const arch = new Group();
  archOver(arch, stone, half, spring, 0.24, 20);
  arch.position.z = T / 2 - 0.12;
  model.add(arch);
  model.add(
    at(part(box(0.5, 0.06, 0.3), stone.trim), 0, 0.3, 0.14),
    at(part(box(0.4, 0.4, 0.01), shade(palette.roomWall, 0.35)), 0, 0.52, 0.015),
    at(part(tube(0.03, 0.035, 0.1, 6), 0xe8dcc0), 0.05, 0.38, 0.12),
    at(shinyPart(cone(0.02, 0.06, 5), FLAME, 1), 0.05, 0.46, 0.12),
    at(part(tube(0.05, 0.04, 0.09, 6), 0x7a5a3a), -0.08, 0.375, 0.1),
  );
  return model;
}

/** A wall with a dwarf's face carved in a raised panel: heavy brow, dark eyes and a long square beard. */
export function carvedFaceWallModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  const panel = { x0: -0.3, x1: 0.3, y0: 0.22, y1: 1.05 };
  model.add(wallRun(stone, { length: 1, seed: 21, clear: [panel] }));
  const carving = shade(palette.wallTop, 0.75);
  const front = T / 2;
  model.add(
    at(part(box(0.58, 0.82, 0.06), stone.trim), 0, 0.635, front + 0.03),
    at(part(box(0.34, 0.08, 0.07), carving), 0, 0.86, front + 0.08),
    at(part(box(0.08, 0.05, 0.03), DARK), -0.09, 0.79, front + 0.065),
    at(part(box(0.08, 0.05, 0.03), DARK), 0.09, 0.79, front + 0.065),
    at(part(cone(0.05, 0.14, 4), carving), 0, 0.7, front + 0.09, 0, Math.PI / 4),
    at(part(box(0.24, 0.05, 0.05), carving), 0, 0.63, front + 0.08),
    at(part(tube(0.11, 0.16, 0.3, 4), carving), 0, 0.44, front + 0.07, 0, Math.PI / 4),
    at(part(box(0.1, 0.025, 0.03), DARK), 0, 0.58, front + 0.105),
    at(part(box(0.4, 0.07, 0.06), carving), 0, 0.95, front + 0.07),
  );
  return model;
}

/** A wall with a rune cut in a raised panel, its strokes faintly glowing blue. */
export function runeWallModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  const panel = { x0: -0.24, x1: 0.24, y0: 0.32, y1: 0.98 };
  model.add(wallRun(stone, { length: 1, seed: 23, clear: [panel] }));
  const front = T / 2 + 0.05;
  const rune = 0x6fd6ff;
  model.add(
    at(part(box(0.46, 0.64, 0.05), stone.trim), 0, 0.65, T / 2 + 0.025),
    at(shinyPart(box(0.04, 0.46, 0.02), rune, 0.9), 0, 0.65, front),
    at(shinyPart(box(0.035, 0.22, 0.02), rune, 0.9), -0.07, 0.79, front, 0, 0, 0.7),
    at(shinyPart(box(0.035, 0.22, 0.02), rune, 0.9), 0.07, 0.79, front, 0, 0, -0.7),
    at(shinyPart(box(0.035, 0.18, 0.02), rune, 0.9), 0.06, 0.5, front, 0, 0, 0.8),
    at(shinyPart(box(0.16, 0.035, 0.02), rune, 0.9), 0, 0.62, front),
  );
  return model;
}

/** A cracked wall: a crack running down the face, blocks pushed out of line, two fallen out and rubble at its foot. */
export function crackedWallModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  const run = wallRun(stone, { length: 1, height: H - COPING, seed: 25, coping: false });
  // The crack runs from the top right down to the lower left.
  const crackX = (y: number): number => 0.25 - (H - y) * 0.35;
  const doomed: Mesh[] = [];
  run.children.forEach((child, index) => {
    if (child.name !== 'front') return;
    const distance = Math.abs(child.position.x - crackX(child.position.y));
    if (distance < 0.18) {
      if (index % 5 === 0 && child.position.y > 0.4 && child.position.y < 0.9) doomed.push(child as Mesh);
      else {
        child.position.z += 0.012 + hash(index) * 0.02;
        child.rotation.set((hash(index + 1) - 0.5) * 0.12, 0, (hash(index + 2) - 0.5) * 0.15);
      }
    }
  });
  for (const mesh of doomed) run.remove(mesh);
  model.add(run);
  // The crack itself, in dark slivers zigzagging down the face.
  const points = [H, 1.02, 0.84, 0.66, 0.46, 0.25, 0.04];
  for (let i = 0; i < points.length - 1; i++) {
    const y0 = points[i] ?? 0;
    const y1 = points[i + 1] ?? 0;
    const xa = crackX(y0) + (i % 2 ? 0.03 : -0.03);
    const xb = crackX(y1) + (i % 2 ? -0.03 : 0.03);
    const len = Math.hypot(xb - xa, y1 - y0);
    model.add(at(part(box(0.025, len, 0.02), DARK), (xa + xb) / 2, (y0 + y1) / 2, T / 2 + PROUD + 0.005, 0, 0, Math.atan2(xb - xa, y0 - y1)));
  }
  // The coping, broken in two with one half slipped.
  model.add(
    at(part(box(0.68, COPING, T + 0.09), stone.top), -0.16, H - COPING / 2, 0),
    at(part(box(0.3, COPING, T + 0.09), stone.top), 0.36, H - COPING / 2 - 0.03, 0.01, 0, 0.06, -0.1),
  );
  // Fallen blocks and rubble at the foot.
  model.add(
    at(part(box(0.2, 0.12, 0.14), shade(stone.block, 1.05)), -0.12, 0.06, 0.38, 0, 0.5, 0.1),
    at(part(lump(0.06), stone.block), 0.08, 0.04, 0.34),
    at(part(lump(0.04), shade(stone.block, 0.9)), -0.3, 0.03, 0.33),
    at(part(lump(0.035), stone.top), 0.18, 0.03, 0.4),
  );
  return model;
}

// ---------------------------------------------------------------------------
// Larger pieces
// ---------------------------------------------------------------------------

/**
 * A pillar crossroads, three squares by three: flagstones, a dressed pillar
 * on the middle square and wall corners outside the four corners, so the
 * ways out are the middle of each side. Centred on the middle square.
 */
export function pillarCrossroadsModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  flagstones(model, palette, -1.5, 1.5, -1.5, 1.5, 27, 0.375);
  // The pillar: a plinth, a dressed shaft and a wide capital.
  model.add(
    at(part(box(0.62, 0.14, 0.62), stone.trim), 0, 0.07, 0),
    at(part(box(0.54, 0.06, 0.54), stone.top), 0, 0.17, 0),
  );
  const shaft = pier(stone, 0.42, H - 0.2, 28, 0.001);
  shaft.position.y = 0.14;
  model.add(shaft, at(part(box(0.6, 0.1, 0.6), stone.trim), 0, H - 0.1, 0), at(part(box(0.66, 0.06, 0.66), stone.top), 0, H - 0.02, 0));
  // Wall corners outside the 3 by 3: an L at each, a square long on each side.
  const corners: [number, number][] = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  corners.forEach(([sx, sz], i) => {
    const alongX = wallRun(stone, { length: 1.25, thickness: 0.25, seed: 30 + i });
    alongX.position.set(sx * 1.125, 0, sz * 1.625);
    const alongZ = wallRun(stone, { length: 1.0, thickness: 0.25, seed: 40 + i });
    alongZ.rotation.y = Math.PI / 2;
    alongZ.position.set(sx * 1.625, 0, sz * 1.0);
    model.add(alongX, alongZ);
  });
  return model;
}

/**
 * A double-wide corridor, two squares across and one long, running north
 * to south: walls down both sides, flagstones in lines, and a drain channel
 * with iron grilles down the middle. Centred between its two squares.
 */
export function doubleCorridorModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  // Flagstones run in lines along the corridor.
  for (const side of [-1, 1]) {
    const lane = new Group();
    flagstones(lane, palette, -0.5, 0.5, -0.43, 0.43, 50 + side, 0.215);
    lane.rotation.y = Math.PI / 2;
    lane.position.x = side * 0.53;
    model.add(lane);
  }
  // The drain: kerbs either side of a dark channel, with grilles.
  model.add(
    at(part(box(0.06, 0.05, 1), stone.trim), -0.08, 0.01, 0),
    at(part(box(0.06, 0.05, 1), stone.trim), 0.08, 0.01, 0),
    at(part(box(0.1, 0.02, 1), DARK), 0, -0.005, 0),
  );
  for (const z of [-0.3, 0.2]) {
    for (let i = 0; i < 4; i++) model.add(at(part(box(0.1, 0.02, 0.018), IRON), 0, 0.02, z + i * 0.04));
  }
  for (const side of [-1, 1]) {
    const wall = wallRun(stone, { length: 1, seed: 52 + side });
    wall.rotation.y = Math.PI / 2;
    wall.position.x = side * 1.25;
    model.add(wall);
  }
  return model;
}

// ---------------------------------------------------------------------------
// Gates
// ---------------------------------------------------------------------------

/** An iron portcullis grid with spikes along its foot, its spike tips at `bottom`, hidden in the wall above `top`. */
function portcullisGrid(bottom: number, top: number, width: number): Group {
  const grid = new Group();
  const spike = 0.09;
  const foot = bottom + spike;
  const bars = 5;
  for (let i = 0; i < bars; i++) {
    const x = -width / 2 + 0.05 + (i * (width - 0.1)) / (bars - 1);
    grid.add(at(part(box(0.035, top - foot, 0.035), IRON), x, (foot + top) / 2, 0));
    grid.add(at(shinyPart(cone(0.025, spike, 4), IRON_BRIGHT, 0, 40), x, bottom + spike / 2, 0, Math.PI));
  }
  for (let y = foot + 0.06; y < top - 0.02; y += 0.24) {
    grid.add(at(part(box(width, 0.035, 0.045), IRON), 0, y, 0));
  }
  return grid;
}

/** A gateway: a run of wall with an arched opening through it, the opening `half` wide each side and its arch springing at `spring`. */
function gateway(stone: Stone, half: number, spring: number, seed: number, length = 1): Group {
  const group = new Group();
  group.add(wallRun(stone, { length, seed, hole: { x0: -half, x1: half, y0: 0, y1: spring + half, depth: T } }));
  archOver(group, stone, half, spring, T, seed + 1);
  return group;
}

/**
 * A portcullis in a stone gateway, with a winch on the wall top: a drum on
 * two posts, a crank wheel and the chain down into the slot. `raised`
 * shows it open, with only its spikes showing under the arch.
 */
function portcullisModel(palette: Palette, raised: boolean): Group {
  const stone = stoneOf(palette);
  const model = gateway(stone, 0.3, 0.55, 60);
  // The slot the grid runs in, across the wall top.
  model.add(at(part(box(0.7, 0.012, 0.06), DARK), 0, H + 0.001, 0));
  model.add(portcullisGrid(raised ? 0.6 : 0, H - 0.02, 0.66));
  // The winch.
  const wood = palette.door;
  model.add(
    at(part(box(0.06, 0.22, 0.06), stone.trim), -0.34, H + 0.11, -0.12),
    at(part(box(0.06, 0.22, 0.06), stone.trim), 0.34, H + 0.11, -0.12),
    at(part(tube(0.07, 0.07, 0.62, 8), wood), 0, H + 0.17, -0.12, 0, 0, Math.PI / 2),
    at(part(tube(0.075, 0.075, 0.04, 8), IRON), -0.2, H + 0.17, -0.12, 0, 0, Math.PI / 2),
    at(part(tube(0.075, 0.075, 0.04, 8), IRON), 0.2, H + 0.17, -0.12, 0, 0, Math.PI / 2),
    at(part(new TorusGeometry(0.12, 0.015, 4, 10), IRON), 0.4, H + 0.17, -0.12, 0, Math.PI / 2, 0),
    at(part(box(0.02, 0.22, 0.02), IRON), 0.4, H + 0.17, -0.12),
    at(part(box(0.02, 0.02, 0.22), IRON), 0.4, H + 0.17, -0.12),
    at(part(box(0.1, 0.03, 0.03), wood), 0.45, H + 0.29, -0.12),
  );
  chain(model, [0, H + 0.1, -0.06], [0, H + 0.005, 0]);
  return model;
}

/** A portcullis raised: the gate stands open, only its spikes showing under the arch. */
export const portcullisOpenModel = (palette: Palette = DEFAULT_PALETTE): Group => portcullisModel(palette, true);
/** A portcullis let down: the iron grid fills the arch, its spikes on the floor. */
export const portcullisClosedModel = (palette: Palette = DEFAULT_PALETTE): Group => portcullisModel(palette, false);

/** A lever on a wall: an iron plate with a pivot and a wooden handle, thrown up or down. */
function leverModel(palette: Palette, up: boolean): Group {
  const model = straightWallModel(palette);
  const front = T / 2 + PROUD;
  const y = 0.6;
  model.add(
    at(part(box(0.16, 0.26, 0.03), IRON), 0, y, front + 0.015),
    at(part(box(0.04, 0.16, 0.02), DARK), 0, y, front + 0.03),
    at(part(tube(0.035, 0.035, 0.06, 6), IRON_BRIGHT), 0, y, front + 0.05, Math.PI / 2),
  );
  const handle = new Group();
  handle.add(
    at(part(box(0.03, 0.24, 0.03), IRON), 0, 0.12, 0),
    at(part(tube(0.03, 0.03, 0.09, 6), palette.door), 0, 0.27, 0),
  );
  handle.position.set(0, y, front + 0.06);
  handle.rotation.x = up ? 0.35 : Math.PI - 0.35;
  model.add(handle);
  return model;
}

/** A wall lever thrown up. */
export const leverUpModel = (palette: Palette = DEFAULT_PALETTE): Group => leverModel(palette, true);
/** A wall lever thrown down. */
export const leverDownModel = (palette: Palette = DEFAULT_PALETTE): Group => leverModel(palette, false);

/** A pressure plate: a square of paler stone set a hair proud of the flagstones, with a dark gap round it. */
export function pressurePlateModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  flagstones(model, palette, -0.5, 0.5, -0.5, 0.5, 61);
  model.add(
    at(part(box(0.52, 0.04, 0.52), DARK), 0, 0.005, 0),
    at(part(box(0.46, 0.05, 0.46), shade(palette.wallTop, 0.85)), 0, 0.02, 0),
    at(part(box(0.3, 0.052, 0.04), stone.trim), 0, 0.022, 0),
    at(part(box(0.04, 0.052, 0.3), stone.trim), 0, 0.022, 0),
  );
  return model;
}

/** A gate winch standing free: two timber frames holding a chain drum, turned by a big spoked wheel. */
export function gateWinchModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  const wood = palette.door;
  const darkWood = shade(palette.door, 0.7);
  model.add(at(part(box(0.8, 0.08, 0.5), stone.trim), 0, 0.04, 0));
  for (const x of [-0.3, 0.2]) {
    model.add(
      at(part(box(0.07, 0.5, 0.07), wood), x, 0.31, 0.1, -0.25),
      at(part(box(0.07, 0.5, 0.07), wood), x, 0.31, -0.1, 0.25),
      at(part(box(0.08, 0.06, 0.4), darkWood), x, 0.11, 0),
    );
  }
  const axle = 0.52;
  model.add(
    at(part(tube(0.1, 0.1, 0.46, 8), darkWood), -0.05, axle, 0, 0, 0, Math.PI / 2),
    at(part(tube(0.025, 0.025, 0.78, 6), IRON), 0.02, axle, 0, 0, 0, Math.PI / 2),
  );
  // Chain wrapped round the drum, then off to a slot in the floor behind.
  for (let i = 0; i < 5; i++) model.add(at(part(new TorusGeometry(0.105, 0.016, 4, 10), IRON), -0.22 + i * 0.07, axle, 0, 0, Math.PI / 2, 0));
  chain(model, [-0.05, axle - 0.02, -0.1], [-0.05, 0.02, -0.42]);
  model.add(at(part(box(0.12, 0.01, 0.08), DARK), -0.05, 0.005, -0.42));
  // The wheel, with eight spokes and handles round its rim.
  const wheel = new Group();
  wheel.add(at(part(new TorusGeometry(0.26, 0.03, 4, 12), wood), 0, 0, 0), at(part(tube(0.05, 0.05, 0.06, 6), IRON), 0, 0, 0, Math.PI / 2));
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    wheel.add(at(part(box(0.03, 0.26, 0.03), wood), Math.cos(angle) * 0.13, Math.sin(angle) * 0.13, 0, 0, 0, angle - Math.PI / 2));
    wheel.add(at(part(box(0.025, 0.09, 0.025), darkWood), Math.cos(angle) * 0.32, Math.sin(angle) * 0.32, 0, 0, 0, angle - Math.PI / 2));
  }
  wheel.position.set(0.36, axle, 0);
  wheel.rotation.y = Math.PI / 2;
  model.add(wheel);
  // The pawl that holds the wheel.
  model.add(at(part(box(0.03, 0.14, 0.03), IRON), 0.24, axle - 0.12, 0.05, 0, 0, 0.5));
  return model;
}

// ---------------------------------------------------------------------------
// Defences
// ---------------------------------------------------------------------------

/** An arrow slit: a tall narrow slot crossed by a short one, framed in pale dressed stone. */
export function arrowSlitWallModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  const frame = { x0: -0.13, x1: 0.13, y0: 0.2, y1: 1.08 };
  model.add(wallRun(stone, { length: 1, seed: 63, clear: [frame], hole: { x0: -0.035, x1: 0.035, y0: 0.3, y1: 0.98, depth: T } }));
  const front = T / 2;
  for (const side of [-1, 1]) {
    model.add(at(part(box(0.09, 0.78, 0.07), stone.top), side * 0.08, 0.64, front + 0.015));
  }
  model.add(
    at(part(box(0.26, 0.08, 0.08), stone.top), 0, 0.24, front + 0.015),
    at(part(box(0.26, 0.08, 0.08), stone.top), 0, 1.03, front + 0.015),
    at(part(box(0.24, 0.05, 0.02), DARK), 0, 0.7, front + 0.05),
    at(part(box(0.07, 0.68, 0.02), DARK), 0, 0.64, -front + 0.01),
  );
  return model;
}

/**
 * A murder hole: a passage square roofed by a heavy slab at the wall top,
 * with a square hole in it over the middle of the floor. Thin walls hold the
 * slab up on the east and west. A dark stain marks the floor below.
 */
export function murderHoleModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  for (const side of [-1, 1]) {
    const wall = wallRun(stone, { length: 1, thickness: 0.2, height: H - 0.14, seed: 64 + side, coping: false });
    wall.rotation.y = Math.PI / 2;
    wall.position.x = side * 0.4;
    model.add(wall);
  }
  const slab = 0.14;
  const y = H - slab / 2;
  const hole = 0.15;
  const top = stone.top;
  model.add(
    at(part(box(1.04, slab, 0.5 - hole + 0.02), top), 0, y, -(hole + 0.5) / 2 - 0.01),
    at(part(box(1.04, slab, 0.5 - hole + 0.02), top), 0, y, (hole + 0.5) / 2 + 0.01),
    at(part(box(0.5 - hole + 0.02, slab, hole * 2), top), -(hole + 0.5) / 2 - 0.01, y, 0),
    at(part(box(0.5 - hole + 0.02, slab, hole * 2), top), (hole + 0.5) / 2 + 0.01, y, 0),
    // A rim of darker stone round the hole, and its soot-black sides.
    at(part(box(hole * 2 + 0.1, 0.02, 0.05), stone.trim), 0, H + 0.01, -hole - 0.025),
    at(part(box(hole * 2 + 0.1, 0.02, 0.05), stone.trim), 0, H + 0.01, hole + 0.025),
    at(part(box(0.05, 0.02, hole * 2), stone.trim), -hole - 0.025, H + 0.01, 0),
    at(part(box(0.05, 0.02, hole * 2), stone.trim), hole + 0.025, H + 0.01, 0),
    at(part(box(hole * 2, slab - 0.01, 0.01), DARK), 0, y, -hole + 0.006),
    at(part(box(hole * 2, slab - 0.01, 0.01), DARK), 0, y, hole - 0.006),
    // The stain where things have been poured through.
    at(part(tube(0.2, 0.2, 0.006, 8), shade(palette.floor, 0.45)), 0, 0.004, 0),
    at(part(tube(0.1, 0.1, 0.008, 7), shade(palette.floor, 0.3)), 0.04, 0.006, 0.03),
  );
  return model;
}

/** A crenellated battlement: a wall with a walkway along its back and merlons along its front, each with a dark slit. */
export function battlementModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  const walk = 0.95;
  model.add(wallRun(stone, { length: 1, height: walk, seed: 66 }));
  const merlon = H - walk;
  for (const x of [-0.25, 0.25]) {
    model.add(
      at(part(box(0.3, merlon, 0.2), shade(stone.block, 1.02)), x, walk + merlon / 2, 0.15),
      at(part(box(0.34, 0.05, 0.24), stone.top), x, H - 0.025 + 0.02, 0.15),
      at(part(box(0.04, 0.16, 0.01), DARK), x, walk + 0.13, 0.255),
    );
  }
  return model;
}

/** A gatehouse arch, two squares wide: a wide arch between two buttress towers, with a portcullis slot and crenellations. Centred between its two squares. */
export function gatehouseArchModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = gateway(stone, 0.45, 0.5, 67, 2);
  for (const side of [-1, 1]) {
    const tower = pier(stone, 0.5, H + 0.25, 68 + side, 0.1);
    tower.scale.set(1, 1, 1.3);
    tower.position.set(side * 0.75, 0, 0.12);
    model.add(tower);
    for (const dx of [-0.16, 0.16]) {
      model.add(at(part(box(0.14, 0.16, 0.14), shade(stone.block, 1.05)), side * 0.75 + dx, H + 0.33, 0.12 + 0.2));
      model.add(at(part(box(0.14, 0.16, 0.14), shade(stone.block, 1.05)), side * 0.75 + dx, H + 0.33, 0.12 - 0.2));
    }
  }
  // Merlons along the top between the towers.
  for (const x of [-0.25, 0.25]) model.add(at(part(box(0.22, 0.18, 0.22), shade(stone.block, 1.02)), x, H + 0.09, 0.12));
  model.add(at(part(box(0.98, 0.012, 0.06), DARK), 0, H + 0.001, -0.06));
  model.add(portcullisGrid(0.88, H - 0.05, 0.96).translateZ(-0.06));
  return model;
}

/** A drawbridge section: a plank deck with iron bands, lowered on chains from two stone posts at its far end. */
export function drawbridgeModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  const wood = palette.door;
  // Dark water either side of the deck.
  model.add(at(part(box(1, 0.02, 1), shade(0x1f3a48, 1)), 0, 0.0, 0));
  for (let i = 0; i < 6; i++) {
    const tone = 0.85 + hash(70 + i) * 0.25;
    model.add(at(part(box(0.125, 0.06, 1.0), shade(wood, tone)), -0.33 + i * 0.132, 0.04, 0));
  }
  for (const z of [-0.3, 0.3]) model.add(at(part(box(0.82, 0.02, 0.06), IRON), 0, 0.08, z));
  for (const x of [-0.33, 0.33]) for (const z of [-0.3, 0.3]) model.add(at(part(box(0.03, 0.01, 0.03), IRON_BRIGHT), x, 0.095, z));
  // A hinge bar at the far end, and the posts the chains run to.
  model.add(at(part(tube(0.04, 0.04, 0.86, 6), IRON), 0, 0.06, -0.47, 0, 0, Math.PI / 2));
  for (const side of [-1, 1]) {
    const post = pier(stone, 0.16, 0.95, 72 + side, 0.06);
    post.position.set(side * 0.44, 0, -0.42);
    model.add(post);
    chain(model, [side * 0.38, 0.09, 0.44], [side * 0.42, 0.9, -0.36], 0.04);
  }
  return model;
}

// ---------------------------------------------------------------------------
// Doors
// ---------------------------------------------------------------------------

/** The doorway in a run of wall, matching the game's door: 0.8 tall with a lintel, jambs 0.14 wide. */
function doorway(stone: Stone, seed: number): Group {
  const group = new Group();
  const half = 0.36;
  const opening = 0.8;
  group.add(wallRun(stone, { length: 1, seed, hole: { x0: -half, x1: half, y0: 0, y1: opening, depth: T }, clear: [{ x0: -0.48, x1: 0.48, y0: 0.7, y1: 0.95 }] }));
  group.add(at(part(box(0.96, 0.12, T + 0.08), stone.trim), 0, opening + 0.06, 0));
  return group;
}

/** A plank door leaf with iron bands, studs and a ring handle, hinged on its left edge at the origin. */
function ironBoundLeaf(palette: Palette): Group {
  const leaf = new Group();
  const width = 0.72;
  const height = 0.8;
  for (let i = 0; i < 4; i++) {
    const tone = 0.9 + hash(80 + i) * 0.2;
    leaf.add(at(part(box(width / 4 - 0.01, height - 0.01, 0.06), shade(palette.door, tone)), (i + 0.5) * (width / 4), height / 2, 0));
  }
  for (const y of [0.15, 0.4, 0.65]) {
    leaf.add(at(part(box(width + 0.01, 0.05, 0.075), IRON), width / 2, y, 0));
    for (let i = 0; i < 4; i++) leaf.add(at(part(box(0.025, 0.025, 0.09), IRON_BRIGHT), 0.09 + i * 0.18, y, 0));
  }
  leaf.add(
    at(part(new TorusGeometry(0.05, 0.012, 4, 8), IRON_BRIGHT), width - 0.12, 0.42, 0.05),
    at(part(box(0.05, 0.05, 0.08), IRON), width - 0.12, 0.47, 0.01),
  );
  return leaf;
}

/** An iron-bound door in a dressed-stone doorway, shut or swung open to the south. */
function ironDoorModel(palette: Palette, open: boolean): Group {
  const stone = stoneOf(palette);
  const model = doorway(stone, 82);
  const leaf = ironBoundLeaf(palette);
  leaf.position.set(-0.36, 0, 0.05);
  if (open) leaf.rotation.y = -1.35;
  model.add(leaf);
  return model;
}

/** An iron-bound door, shut. */
export const ironDoorClosedModel = (palette: Palette = DEFAULT_PALETTE): Group => ironDoorModel(palette, false);
/** An iron-bound door, standing open towards the viewer. */
export const ironDoorOpenModel = (palette: Palette = DEFAULT_PALETTE): Group => ironDoorModel(palette, true);

/** A barred cell door: an iron grille in the doorway, with strap hinges and a heavy lock box. */
export function cellDoorModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = doorway(stone, 84);
  const width = 0.72;
  const z = 0.05;
  for (let i = 0; i < 6; i++) model.add(at(part(box(0.035, 0.8, 0.035), IRON), -width / 2 + 0.05 + i * 0.124, 0.4, z));
  for (const y of [0.06, 0.4, 0.74]) model.add(at(part(box(width, 0.045, 0.05), IRON), 0, y, z));
  model.add(
    at(part(box(0.12, 0.14, 0.07), IRON), 0.24, 0.42, z + 0.02),
    at(part(box(0.02, 0.05, 0.01), DARK), 0.24, 0.42, z + 0.06),
    at(shinyPart(box(0.1, 0.03, 0.06), IRON_BRIGHT, 0, 40), -0.31, 0.2, z + 0.02),
    at(shinyPart(box(0.1, 0.03, 0.06), IRON_BRIGHT, 0, 40), -0.31, 0.62, z + 0.02),
  );
  return model;
}

/** A secret door: a plain wall with a faint seam in the shape of a door, and one stone pushed in a little. */
export function secretDoorModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = straightWallModel(palette);
  const seam = shade(palette.roomWall, 0.6);
  const z = T / 2 + PROUD + 0.002;
  model.add(
    at(part(box(0.012, 0.86, 0.006), seam), -0.33, 0.43, z),
    at(part(box(0.012, 0.86, 0.006), seam), 0.33, 0.43, z),
    at(part(box(0.672, 0.012, 0.006), seam), 0, 0.86, z),
    at(part(box(0.12, 0.09, 0.03), shade(stone.block, 0.8)), 0.4, 0.55, T / 2 + 0.01),
  );
  return model;
}

// ---------------------------------------------------------------------------
// Wall fittings. Each is built against the front face of a wall on its square.
// ---------------------------------------------------------------------------

/** Where a fitting's back touches the wall: the front face of the dressed blocks. */
const FACE = T / 2 + PROUD;

/** A torch sconce: an iron bracket and cup holding a burning torch, with soot on the wall above. The flame glows. */
export function torchSconceFitting(): Group {
  const fitting = new Group();
  fitting.add(
    at(part(box(0.08, 0.14, 0.02), IRON), 0, 0.68, FACE + 0.01),
    at(part(box(0.03, 0.03, 0.12), IRON), 0, 0.66, FACE + 0.07),
    at(part(tube(0.05, 0.03, 0.07, 6), IRON), 0, 0.7, FACE + 0.13),
  );
  const torch = new Group();
  torch.add(
    at(part(tube(0.025, 0.02, 0.24, 6), 0x6a4426), 0, 0.08, 0),
    at(part(tube(0.04, 0.03, 0.05, 6), 0x2a2018), 0, 0.2, 0),
    at(shinyPart(cone(0.055, 0.16, 5), FLAME, 1), 0, 0.3, 0),
    at(shinyPart(cone(0.03, 0.09, 5), FLAME_CORE, 1), 0, 0.27, 0.01),
  );
  torch.position.set(0, 0.62, FACE + 0.13);
  torch.rotation.x = 0.25;
  fitting.add(torch, at(part(box(0.16, 0.2, 0.004), shade(DEFAULT_PALETTE.roomWall, 0.55)), 0, 1.08, FACE + 0.003));
  return fitting;
}

/** An iron ring on a wall plate, with a chain hanging from it to the floor. */
export function wallRingFitting(): Group {
  const fitting = new Group();
  fitting.add(
    at(part(box(0.1, 0.1, 0.02), IRON), 0, 0.72, FACE + 0.01),
    at(part(box(0.03, 0.03, 0.04), IRON), 0, 0.72, FACE + 0.03),
    at(shinyPart(new TorusGeometry(0.07, 0.014, 4, 10), IRON_BRIGHT, 0, 40), 0, 0.65, FACE + 0.05),
  );
  chain(fitting, [0, 0.58, FACE + 0.05], [0.04, 0.03, FACE + 0.1], 0.04);
  chain(fitting, [0.04, 0.03, FACE + 0.1], [0.22, 0.02, FACE + 0.2], 0.04);
  return fitting;
}

/** A banner hung from an iron rod: deep red cloth with a gold sun-wheel and a pointed foot. */
export function bannerFitting(): Group {
  const fitting = new Group();
  const z = FACE + 0.03;
  fitting.add(
    at(part(tube(0.012, 0.012, 0.56, 5), IRON), 0, 1.06, z + 0.01, 0, 0, Math.PI / 2),
    at(part(lump(0.025), GOLD), -0.29, 1.06, z + 0.01),
    at(part(lump(0.025), GOLD), 0.29, 1.06, z + 0.01),
    at(part(box(0.42, 0.55, 0.02), BANNER), 0, 0.77, z),
    at(part(box(0.3, 0.3, 0.02), BANNER), 0, 0.5, z, 0, 0, Math.PI / 4),
    at(part(box(0.42, 0.03, 0.025), GOLD), 0, 1.02, z + 0.003),
    at(part(tube(0.09, 0.09, 0.02, 8), GOLD), 0, 0.72, z + 0.01, Math.PI / 2),
    at(part(tube(0.05, 0.05, 0.025, 8), BANNER), 0, 0.72, z + 0.015, Math.PI / 2),
  );
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    fitting.add(at(part(box(0.025, 0.06, 0.02), GOLD), Math.cos(angle) * 0.13, 0.72 + Math.sin(angle) * 0.13, z + 0.01, 0, 0, angle - Math.PI / 2));
  }
  return fitting;
}

/** A fitting shown on a straight wall, as it would be in the dungeon. */
export function onWall(fitting: () => Group, palette: Palette = DEFAULT_PALETTE): Group {
  const model = straightWallModel(palette);
  model.add(fitting());
  return model;
}

// ---------------------------------------------------------------------------
// Stairs
// ---------------------------------------------------------------------------

/** Castle stairs up: dressed steps climbing north between two walls, into a dark arch under a lintel. */
export function castleStairsUpModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  const steps = 6;
  const rise = 0.15;
  const tread = 1 / steps;
  for (let i = 0; i < steps; i++) {
    const top = (i + 1) * rise;
    const z = 0.5 - (i + 0.5) * tread;
    model.add(
      at(part(box(0.76, top, tread), shade(stone.block, 1.0 + (i % 2) * 0.08)), 0, top / 2, z),
      at(part(box(0.76, 0.025, tread + 0.01), stone.top), 0, top - 0.012, z + 0.005),
    );
  }
  for (const side of [-1, 1]) {
    const wall = wallRun(stone, { length: 1, thickness: 0.12, seed: 90 + side });
    wall.rotation.y = Math.PI / 2;
    wall.position.x = side * 0.44;
    model.add(wall);
  }
  model.add(
    at(part(box(0.76, H - steps * rise, 0.04), DARK), 0, (H + steps * rise) / 2, -0.48),
    at(part(box(1.0, 0.14, 0.2), stone.trim), 0, H - 0.07, -0.4),
  );
  return model;
}

/**
 * Castle stairs down: a dressed kerb round a stairwell, low parapets on
 * three sides, and steps dropping north below the floor into the dark.
 * The steps lie under the floor's top, so the gallery's own floor square
 * hides most of them; in the dungeon the floor is open there.
 */
export function castleStairsDownModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  const steps = 5;
  for (let i = 0; i < steps; i++) {
    const top = -i * 0.15;
    model.add(at(part(box(0.72, 0.15, 0.17), shade(stone.top, 0.95 - i * 0.1)), 0, top - 0.075, 0.38 - i * 0.17));
  }
  model.add(at(part(box(0.72, 0.05, 0.3), DARK), 0, -0.8, -0.3));
  // The kerb, its front step flush with the floor so the way in reads.
  model.add(
    at(part(box(0.12, 0.06, 1), stone.trim), -0.44, 0.03, 0),
    at(part(box(0.12, 0.06, 1), stone.trim), 0.44, 0.03, 0),
    at(part(box(0.76, 0.06, 0.12), stone.trim), 0, 0.03, -0.44),
  );
  for (const side of [-1, 1]) {
    const wall = wallRun(stone, { length: 0.9, height: 0.36, thickness: 0.1, seed: 92 + side });
    wall.rotation.y = Math.PI / 2;
    wall.position.set(side * 0.44, 0.06, -0.04);
    model.add(wall);
  }
  const back = wallRun(stone, { length: 0.98, height: 0.36, thickness: 0.1, seed: 94 });
  back.position.set(0, 0.06, -0.44);
  model.add(back);
  // Newel posts at the mouth, so the way down reads from above.
  for (const side of [-1, 1]) {
    model.add(at(part(box(0.14, 0.5, 0.14), stone.trim), side * 0.44, 0.25, 0.43), at(part(lump(0.07), stone.top), side * 0.44, 0.54, 0.43));
  }
  return model;
}

/** A spiral stair turret on one square: a round dressed-stone tower, open at the top, with a doorway to the south and steps winding round a central post. */
export function spiralStairTurretModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  const segments = 12;
  const radius = 0.42;
  const thick = 0.1;
  const width = ((2 * Math.PI * (radius + thick / 2)) / segments) * 1.04;
  const courses = 5;
  const course = H / courses;
  for (let s = 0; s < segments; s++) {
    const angle = (s / segments) * Math.PI * 2;
    const doorway = s === 0 || s === segments - 1;
    const x = Math.sin(angle + Math.PI / segments) * (radius + thick / 2);
    const z = Math.cos(angle + Math.PI / segments) * (radius + thick / 2);
    const turn = angle + Math.PI / segments;
    for (let c = 0; c < courses; c++) {
      if (doorway && c < 4) continue;
      const tone = 0.88 + hash(s * 7 + c * 3 + 100) * 0.24;
      model.add(at(part(box(width - GAP, course - GAP, thick), shade(stone.block, tone)), x, (c + 0.5) * course, z, 0, turn));
    }
    model.add(at(part(box(width, 0.06, thick + 0.04), stone.top), x, H + 0.03, z, 0, turn));
    if (s % 2 === 1 && !doorway) {
      model.add(at(part(box(width * 0.9, 0.16, thick + 0.02), shade(stone.block, 1.05)), x, H + 0.14, z, 0, turn));
    }
  }
  // The lintel over the doorway.
  model.add(at(part(box(0.3, 0.06, thick + 0.06), stone.trim), 0, 4 * course + 0.03, radius + thick / 2));
  // The central post and the winding steps.
  model.add(at(part(tube(0.06, 0.06, H, 6), stone.trim), 0, H / 2, 0));
  const steps = 11;
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 1.8 + 0.3;
    const y = 0.1 + i * 0.105;
    model.add(at(part(box(0.38, 0.05, 0.13), shade(stone.top, 0.9 + (i % 2) * 0.1)), Math.sin(angle) * 0.24, y, Math.cos(angle) * 0.24, 0, angle + Math.PI / 2));
  }
  return model;
}

// ---------------------------------------------------------------------------
// Floors
// ---------------------------------------------------------------------------

/** Worn flagstones: odd-sized slabs, some sunk or chipped, with a few stones of grit in the joints. */
export function wornFlagstonesModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  flagstones(model, palette, -0.5, 0.5, -0.5, 0.5, 110, 0.33);
  model.add(
    at(part(box(0.12, 0.012, 0.09), shade(palette.floor, 0.4)), 0.22, 0.012, -0.08, 0, 0.4),
    at(part(lump(0.02), palette.floorAlt), -0.31, 0.015, 0.17),
    at(part(lump(0.015), palette.wallTop), 0.05, 0.015, 0.33),
    at(part(lump(0.018), palette.floorAlt), 0.38, 0.015, 0.24),
  );
  return model;
}

/** A drain grate: a round iron grille in a dressed surround, over a dark sump. */
export function drainGrateModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  flagstones(model, palette, -0.5, 0.5, -0.5, 0.5, 112);
  model.add(
    at(part(tube(0.3, 0.3, 0.05, 8), stone.trim), 0, 0.02, 0),
    at(part(tube(0.24, 0.24, 0.052, 8), DARK), 0, 0.021, 0),
  );
  for (let i = -2; i <= 2; i++) {
    const length = 2 * Math.sqrt(0.24 * 0.24 - (i * 0.09) ** 2);
    model.add(at(part(box(0.03, 0.03, length), IRON), i * 0.09, 0.045, 0));
  }
  model.add(at(part(box(0.44, 0.03, 0.03), IRON), 0, 0.05, 0));
  return model;
}

/** A mosaic of small tiles: a compass rose in a ring, its north point in red, on pale ground with a dark border. */
export function compassMosaicModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const pale = 0xd8cfb8;
  const slate = shade(palette.floor, 0.55);
  const red = palette.door;
  model.add(at(part(box(1, 0.03, 1), slate), 0, 0.0, 0), at(part(box(0.88, 0.032, 0.88), pale), 0, 0.001, 0));
  // The border of little dark tiles.
  for (let i = 0; i < 9; i++) {
    const p = -0.4 + i * 0.1;
    for (const [x, z] of [[p, -0.4], [p, 0.4], [-0.4, p], [0.4, p]] as const) {
      model.add(at(part(box(0.06, 0.036, 0.06), (i % 2 === 0) ? slate : palette.floorAlt), x, 0.002, z));
    }
  }
  model.add(at(part(new TorusGeometry(0.3, 0.02, 3, 16), slate), 0, 0.017, 0, Math.PI / 2));
  // The rose: four long points and four short.
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const long = i % 2 === 0;
    const length = long ? 0.36 : 0.2;
    const colour = i === 0 ? red : long ? slate : GOLD;
    const point = part(cone(0.05, length, 4), colour);
    point.scale.set(1, 1, 0.3);
    const holder = new Group();
    point.position.y = length / 2;
    holder.add(point);
    holder.rotation.set(-Math.PI / 2, 0, 0);
    const turn = new Group();
    turn.add(holder);
    turn.rotation.y = -angle + Math.PI;
    turn.position.y = 0.02;
    model.add(turn);
  }
  model.add(at(part(tube(0.05, 0.05, 0.03, 8), GOLD), 0, 0.025, 0));
  return model;
}

/** A sloping ramp: one square of flagged stone rising 0.5 to the north, with kerbs along both sides and ribs for grip. */
export function rampModel(palette: Palette = DEFAULT_PALETTE): Group {
  const stone = stoneOf(palette);
  const model = new Group();
  const rise = 0.5;
  model.add(part(wedge(1, rise, 1), palette.floor));
  const slope = Math.atan2(rise, 1);
  const length = Math.hypot(1, rise);
  // Ribs across the slope.
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    model.add(at(part(box(0.8, 0.02, 0.04), shade(palette.floor, 0.6)), 0, t * rise + 0.008, 0.5 - t, slope));
  }
  for (const side of [-1, 1]) {
    model.add(at(part(box(0.1, 0.05, length), stone.trim), side * 0.45, rise / 2 + 0.02, 0, slope));
  }
  return model;
}

/** A straight wall with the prospector standing in front of it, to check the kit's scale. */
export function scaleCheckModel(prospector: () => Group, palette: Palette = DEFAULT_PALETTE): Group {
  const model = straightWallModel(palette);
  const figure = prospector();
  figure.position.set(0.15, 0, 0.6);
  model.add(figure);
  return model;
}
