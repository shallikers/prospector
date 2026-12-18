import { Group, TorusGeometry, Vector3, type ColorRepresentation, type Mesh } from 'three';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';
import { BONE, IRON, ROPE, STEEL, WOOD, WOOD_DARK, WOOD_LIGHT, brazierModel } from './scenery';

/**
 * The dungeons of the Defences: the prison block and the torture chamber.
 * Low-poly and flat shaded, in the style of the scenery: each prop stands on
 * one square, centred at x = z = 0, floor at y = 0, front to the south (+z).
 * Props that stand against a wall put their back to the north. Wall fittings
 * (the barred window, the chains and the key rack) stand on a wall square
 * and hang on its south face. They bring no wall of their own: the level's
 * wall is drawn round them, in the biome's own stone.
 *
 * Grim but not gory: the devices are empty, and there is no blood.
 */

type Vec = readonly [number, number, number];

const IRON_DARK = 0x2c2e33;
const IRON_RUST = 0x5a4434;
const STRAW = 0xc8a85a;
const STRAW_DARK = 0x9c7f3c;
const DARK = 0x0b0c0f;
const OLD_BONE = 0xb8ab90;
/** Chains on a dark wall: a lighter iron, so they read. */
const CHAIN = 0x7d828a;
/**
 * The south face of the wall a fitting hangs on. The level's walls stand back a quarter of a square from the open
 * square, so their face is a quarter of a square south of the wall square's middle.
 */
const FACE = 0.255;

/** A bar from one point to another. */
function rod(from: Vec, to: Vec, thick: number, colour: ColorRepresentation, round = false): Mesh {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  const mesh = part(round ? tube(thick / 2, thick / 2, a.distanceTo(b), 5) : box(thick, a.distanceTo(b), thick), colour);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), b.sub(a).normalize());
  return mesh;
}

/** A chain of flat links from one point to another. */
function chain(group: Group, from: Vec, to: Vec, link = 0.035, colour: ColorRepresentation = IRON): void {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  const count = Math.max(2, Math.round(a.distanceTo(b) / (link * 1.6)));
  const up = new Vector3(0, 1, 0);
  const along = b.clone().sub(a).normalize();
  for (let i = 0; i < count; i++) {
    const p = a.clone().lerp(b, (i + 0.5) / count);
    const mesh = part(new TorusGeometry(link * 0.55, link * 0.16, 3, 6), colour);
    mesh.position.copy(p);
    mesh.quaternion.setFromUnitVectors(up, along);
    mesh.rotateY(i % 2 === 0 ? 0 : Math.PI / 2);
    mesh.rotateX(Math.PI / 2);
    group.add(mesh);
  }
}

/** An iron cuff: a short thick ring. */
function cuff(x: number, y: number, z: number, turn = 0): Mesh {
  return at(part(new TorusGeometry(0.045, 0.015, 4, 8), IRON_DARK), x, y, z, Math.PI / 2, turn, 0);
}

// ---------------------------------------------------------------------------
// The torture chamber
// ---------------------------------------------------------------------------

/** The rack: a long timber bed on four legs, a roller at each end with spokes, and slack ropes. Runs east to west. */
export function tortureRackModel(): Group {
  const model = new Group();
  const legs: Vec[] = [
    [-0.42, 0, -0.2],
    [0.42, 0, -0.2],
    [-0.42, 0, 0.2],
    [0.42, 0, 0.2],
  ];
  for (const [x, , z] of legs) model.add(at(part(box(0.07, 0.42, 0.07), WOOD_DARK), x, 0.21, z));
  model.add(
    at(part(box(0.92, 0.06, 0.08), WOOD_DARK), 0, 0.38, -0.2),
    at(part(box(0.92, 0.06, 0.08), WOOD_DARK), 0, 0.38, 0.2),
    at(part(box(0.7, 0.04, 0.34), WOOD), 0, 0.42, 0),
    at(part(box(0.06, 0.04, 0.4), WOOD_DARK), -0.12, 0.1, 0),
    at(part(box(0.06, 0.04, 0.4), WOOD_DARK), 0.12, 0.1, 0),
  );
  for (const side of [-1, 1]) {
    const x = side * 0.42;
    model.add(at(part(tube(0.045, 0.045, 0.46, 6), WOOD_LIGHT), x, 0.47, 0, Math.PI / 2, 0, 0));
    // Spokes through the roller, to wind it.
    for (const tilt of [0, Math.PI / 2]) model.add(at(part(box(0.025, 0.3, 0.025), WOOD_DARK), x, 0.47, side * 0.26, tilt, 0, 0));
    // Ropes from the roller to an empty cuff on the bed.
    for (const z of [-0.08, 0.08]) {
      model.add(rod([x, 0.5, z], [side * 0.22, 0.45, z], 0.018, ROPE, true));
      model.add(cuff(side * 0.2, 0.45, z, Math.PI / 2));
    }
  }
  return model;
}

/** The stocks: two posts with a split board holding three holes, for head and hands, and a low step. */
export function stocksModel(): Group {
  const model = new Group();
  model.add(
    at(part(box(0.9, 0.08, 0.4), WOOD_DARK), 0, 0.04, 0),
    at(part(box(0.08, 1.0, 0.1), WOOD_DARK), -0.38, 0.54, 0),
    at(part(box(0.08, 1.0, 0.1), WOOD_DARK), 0.38, 0.54, 0),
    at(part(box(0.84, 0.1, 0.1), WOOD), 0, 0.82, 0),
    at(part(box(0.84, 0.1, 0.1), WOOD), 0, 0.71, 0),
    at(part(box(0.9, 0.06, 0.14), WOOD_DARK), 0, 1.07, 0),
    // The hinge and the hasp.
    at(part(box(0.06, 0.22, 0.02), IRON), -0.33, 0.76, 0.06),
    at(part(box(0.06, 0.22, 0.02), IRON), 0.33, 0.76, 0.06),
    at(part(box(0.05, 0.06, 0.03), IRON_DARK), 0.33, 0.76, 0.08),
  );
  // Holes for the hands and the head, each half in each board.
  for (const [x, r] of [
    [-0.22, 0.035],
    [0, 0.06],
    [0.22, 0.035],
  ] as const) {
    model.add(at(part(tube(r, r, 0.105, 8), DARK), x, 0.765, 0, Math.PI / 2, 0, 0));
  }
  return model;
}

/** A hanging cage on a gibbet: a post on a stone foot, an arm, a chain and an empty cage of iron bars, its door ajar. */
export function hangingCageModel(): Group {
  const model = new Group();
  model.add(
    at(part(box(0.3, 0.1, 0.3), 0x6a6760), -0.32, 0.05, -0.3),
    at(part(box(0.1, 1.6, 0.1), WOOD_DARK), -0.32, 0.85, -0.3),
    at(part(box(0.62, 0.09, 0.09), WOOD_DARK), -0.04, 1.6, -0.3),
    rod([-0.32, 1.32, -0.3], [-0.1, 1.58, -0.3], 0.06, WOOD_DARK),
  );
  const top = 1.55;
  const cageTop = 1.15;
  const cageBottom = 0.35;
  chain(model, [0.2, top, -0.3], [0.2, cageTop + 0.12, -0.05], 0.05, IRON);
  const cx = 0.2;
  const cz = -0.05;
  const r = 0.2;
  model.add(
    at(part(new TorusGeometry(r, 0.016, 4, 10), IRON_DARK), cx, cageTop, cz, Math.PI / 2, 0, 0),
    at(part(new TorusGeometry(r, 0.016, 4, 10), IRON_DARK), cx, cageBottom, cz, Math.PI / 2, 0, 0),
    at(part(new TorusGeometry(r, 0.012, 4, 10), IRON_DARK), cx, (cageTop + cageBottom) / 2, cz, Math.PI / 2, 0, 0),
    at(part(cone(r + 0.02, 0.12, 8), IRON_DARK), cx, cageTop + 0.06, cz),
    at(part(tube(r, r, 0.03, 8), IRON_DARK), cx, cageBottom - 0.01, cz),
    at(part(new TorusGeometry(0.035, 0.01, 4, 8), IRON), cx, cageTop + 0.15, cz),
  );
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    // One bar swung out: the door, left open.
    const out = i === 1 ? 0.05 : 0;
    model.add(at(part(box(0.018, cageTop - cageBottom, 0.018), IRON_DARK), cx + Math.sin(angle) * (r + out), (cageTop + cageBottom) / 2, cz + Math.cos(angle) * (r + out)));
  }
  return model;
}

/** A cold iron chair: a heavy seat and high back of iron straps, studded, with open cuffs on the arms and legs. */
export function ironChairModel(): Group {
  const model = new Group();
  const seat = 0.42;
  for (const [x, z] of [
    [-0.2, -0.18],
    [0.2, -0.18],
    [-0.2, 0.18],
    [0.2, 0.18],
  ] as const) {
    model.add(at(part(box(0.05, seat, 0.05), IRON_DARK), x, seat / 2, z));
  }
  model.add(
    at(part(box(0.48, 0.05, 0.44), IRON), 0, seat, 0),
    at(part(box(0.5, 0.06, 0.5), IRON_DARK), 0, 0.03, 0),
    // The high back, in straps.
    at(part(box(0.05, 0.62, 0.05), IRON_DARK), -0.22, seat + 0.31, -0.2),
    at(part(box(0.05, 0.62, 0.05), IRON_DARK), 0.22, seat + 0.31, -0.2),
    at(part(box(0.48, 0.06, 0.05), IRON_DARK), 0, seat + 0.62, -0.2),
    at(part(cone(0.05, 0.08, 4), IRON_DARK), -0.22, seat + 0.68, -0.2),
    at(part(cone(0.05, 0.08, 4), IRON_DARK), 0.22, seat + 0.68, -0.2),
    // Arms.
    at(part(box(0.05, 0.04, 0.44), IRON_DARK), -0.24, seat + 0.2, 0),
    at(part(box(0.05, 0.04, 0.44), IRON_DARK), 0.24, seat + 0.2, 0),
    at(part(box(0.04, 0.2, 0.04), IRON_DARK), -0.24, seat + 0.1, 0.2),
    at(part(box(0.04, 0.2, 0.04), IRON_DARK), 0.24, seat + 0.1, 0.2),
  );
  for (let i = 0; i < 4; i++) model.add(at(part(box(0.42, 0.04, 0.03), IRON), 0, seat + 0.12 + i * 0.13, -0.2));
  // Studs on the seat and back: blunt rivet heads.
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) model.add(at(part(lump(0.018), STEEL), -0.13 + i * 0.13, seat + 0.03, -0.12 + j * 0.12));
  }
  model.add(cuff(-0.24, seat + 0.24, 0.08, Math.PI / 2), cuff(0.24, seat + 0.24, 0.08, Math.PI / 2), cuff(-0.2, 0.12, 0.22), cuff(0.2, 0.12, 0.22));
  return model;
}

/** A table of tools: a rough bench with tongs, pincers, a hammer, a saw, a coil of rope and a pail of irons beneath. */
export function toolTableModel(): Group {
  const model = new Group();
  const top = 0.55;
  for (const [x, z] of [
    [-0.38, -0.2],
    [0.38, -0.2],
    [-0.38, 0.2],
    [0.38, 0.2],
  ] as const) {
    model.add(at(part(box(0.06, top, 0.06), WOOD_DARK), x, top / 2, z));
  }
  model.add(
    at(part(box(0.9, 0.05, 0.5), WOOD), 0, top, 0),
    at(part(box(0.8, 0.04, 0.4), WOOD_DARK), 0, 0.14, 0),
    // Tongs.
    at(part(box(0.32, 0.02, 0.025), IRON_DARK), -0.24, top + 0.035, 0.08, 0, 0.12, 0),
    at(part(box(0.32, 0.02, 0.025), IRON_DARK), -0.24, top + 0.035, 0.12, 0, -0.08, 0),
    // Pincers.
    at(part(box(0.2, 0.02, 0.022), STEEL), 0.02, top + 0.035, -0.1, 0, 0.3, 0),
    at(part(box(0.2, 0.02, 0.022), STEEL), 0.02, top + 0.035, -0.06, 0, -0.2, 0),
    // A hammer.
    at(part(box(0.26, 0.025, 0.03), WOOD_LIGHT), 0.24, top + 0.04, 0.1, 0, 0.5, 0),
    at(part(box(0.06, 0.06, 0.1), IRON), 0.34, top + 0.05, 0.03, 0, 0.5, 0),
    // A saw.
    at(part(box(0.34, 0.008, 0.09), STEEL), 0.15, top + 0.03, -0.16, 0, -0.1, 0),
    at(part(box(0.08, 0.03, 0.06), WOOD_DARK), 0.36, top + 0.04, -0.18, 0, -0.1, 0),
    // A coil of rope.
    at(part(new TorusGeometry(0.07, 0.025, 4, 8), ROPE), -0.3, top + 0.04, -0.14, Math.PI / 2, 0, 0),
    // A pail of irons under the table.
    at(part(tube(0.11, 0.09, 0.18, 7), IRON_RUST), 0.2, 0.25, 0.02),
  );
  for (const [dx, dz] of [
    [0, 0],
    [0.04, 0.03],
    [-0.03, 0.04],
  ] as const) {
    model.add(rod([0.2 + dx, 0.22, 0.02 + dz], [0.2 + dx * 3, 0.5, 0.02 + dz * 3], 0.018, IRON_DARK));
  }
  return model;
}

/** A brazier of hot coals with irons thrust into it, their handles out over the rim. Glows. */
export function brazierIronsModel(): Group {
  const model = brazierModel();
  for (const [angle, lean] of [
    [0.3, 0.5],
    [2.4, 0.45],
    [4.2, 0.55],
  ] as const) {
    const out: Vec = [Math.sin(angle) * 0.4, 0.8, Math.cos(angle) * 0.4];
    model.add(rod([Math.sin(angle) * 0.05, 0.6, Math.cos(angle) * 0.05], out, 0.025, IRON_DARK));
    model.add(at(part(box(0.04, 0.1, 0.04), WOOD_DARK), out[0], out[1] + 0.03, out[2], Math.sin(angle) * lean, 0, -Math.cos(angle) * lean));
  }
  return model;
}

// ---------------------------------------------------------------------------
// The prison block
// ---------------------------------------------------------------------------

/** A pile of old straw for a bed, flattened, with loose stalks. */
export function strawPileModel(): Group {
  const model = new Group();
  const tufts: [number, number, number, number][] = [
    [-0.12, -0.1, 0.2, STRAW],
    [0.12, -0.05, 0.18, STRAW_DARK],
    [0, 0.12, 0.2, STRAW],
    [-0.18, 0.12, 0.14, STRAW_DARK],
    [0.2, 0.15, 0.13, STRAW],
  ];
  for (const [x, z, r, colour] of tufts) {
    const tuft = part(lump(r), colour);
    tuft.scale.set(1.3, 0.35, 1);
    tuft.position.set(x, r * 0.3, z);
    tuft.rotation.y = x * 7;
    model.add(tuft);
  }
  for (let i = 0; i < 9; i++) {
    const angle = i * 1.7;
    const x = Math.sin(angle) * (0.2 + (i % 3) * 0.08);
    const z = Math.cos(angle) * (0.18 + (i % 2) * 0.1);
    model.add(at(part(box(0.2, 0.01, 0.012), i % 2 ? STRAW : STRAW_DARK), x, 0.02 + (i % 3) * 0.02, z, 0, angle, 0.1));
  }
  return model;
}

/** The slop bucket: a small wooden pail with iron hoops, a lid askew and a rope handle. */
export function slopBucketModel(): Group {
  const model = new Group();
  const x = 0.18;
  const z = -0.2;
  model.add(
    at(part(tube(0.12, 0.1, 0.24, 8), WOOD_DARK), x, 0.12, z),
    at(part(tube(0.125, 0.125, 0.025, 8), IRON), x, 0.04, z),
    at(part(tube(0.128, 0.128, 0.025, 8), IRON), x, 0.2, z),
    at(part(tube(0.11, 0.11, 0.02, 8), WOOD), x + 0.03, 0.25, z + 0.02, 0.15, 0, 0.1),
    at(part(new TorusGeometry(0.1, 0.012, 3, 8, Math.PI), ROPE), x, 0.24, z, 0, Math.PI / 2, 0),
  );
  return model;
}

/** A skeleton in shackles: bones slumped against the north wall, wrists held up by chains to a ring in the wall. */
export function shackledSkeletonModel(): Group {
  const model = new Group();
  // The level's walls stand back a quarter of a square, so the wall face behind is at z = -0.75.
  const wall = -0.73;
  const back = -0.55;
  model.add(at(part(box(0.3, 0.08, 0.03), IRON_DARK), 0, 0.82, wall));
  for (const side of [-1, 1]) {
    model.add(at(part(new TorusGeometry(0.04, 0.012, 4, 8), CHAIN), side * 0.12, 0.77, wall + 0.02));
    chain(model, [side * 0.12, 0.74, wall + 0.02], [side * 0.2, 0.55, back + 0.05], 0.035, CHAIN);
    model.add(cuff(side * 0.2, 0.52, back + 0.05));
  }
  // Ribs and spine, sitting up.
  model.add(rod([0, 0.08, back], [0, 0.5, back + 0.02], 0.03, BONE));
  for (let i = 0; i < 4; i++) {
    const y = 0.24 + i * 0.065;
    model.add(at(part(new TorusGeometry(0.075 - i * 0.004, 0.011, 3, 8, Math.PI), i % 2 ? OLD_BONE : BONE), 0, y, back + 0.03, Math.PI / 2, 0, 0));
  }
  model.add(
    at(part(box(0.2, 0.04, 0.06), BONE), 0, 0.46, back + 0.02),
    at(part(box(0.18, 0.06, 0.1), OLD_BONE), 0, 0.08, back + 0.04),
  );
  // The skull, fallen forward a little.
  const skull = new Group();
  skull.add(
    at(part(lump(0.075), BONE), 0, 0, 0),
    at(part(box(0.08, 0.04, 0.05), BONE), 0, -0.05, 0.04),
    at(part(lump(0.02), 0x2a2018), -0.028, 0.005, 0.064),
    at(part(lump(0.02), 0x2a2018), 0.028, 0.005, 0.064),
  );
  skull.position.set(0.02, 0.56, back + 0.06);
  skull.rotation.set(0.35, 0.2, 0.1);
  model.add(skull);
  // Arms up to the cuffs.
  for (const side of [-1, 1]) {
    model.add(rod([side * 0.1, 0.45, back + 0.02], [side * 0.15, 0.3, back + 0.12], 0.022, BONE));
    model.add(rod([side * 0.15, 0.3, back + 0.12], [side * 0.2, 0.5, back + 0.06], 0.02, OLD_BONE));
  }
  // Legs, out along the floor.
  for (const side of [-1, 1]) {
    model.add(rod([side * 0.06, 0.07, back + 0.06], [side * 0.1, 0.17, back + 0.3], 0.026, BONE));
    model.add(rod([side * 0.1, 0.17, back + 0.3], [side * 0.12, 0.03, back + 0.52], 0.022, OLD_BONE));
    model.add(at(part(box(0.06, 0.03, 0.1), OLD_BONE), side * 0.13, 0.02, back + 0.58));
  }
  return model;
}

/** A barred window through a wall: a stone-framed opening with iron bars on both faces, dark between, to see into a cell before opening it. */
export function barredWindowModel(): Group {
  const model = new Group();
  const stone = 0x8c8a84;
  const x0 = -0.2;
  const x1 = 0.2;
  const y0 = 0.45;
  const y1 = 0.85;
  for (const face of [-1, 1]) {
    const z = face * FACE;
    model.add(
      at(part(box(x1 - x0, y1 - y0, 0.02), DARK), 0, (y0 + y1) / 2, z),
      at(part(box(x1 - x0 + 0.14, 0.07, 0.06), stone), 0, y0 - 0.03, z),
      at(part(box(x1 - x0 + 0.14, 0.07, 0.06), stone), 0, y1 + 0.03, z),
      at(part(box(0.07, y1 - y0, 0.06), stone), x0 - 0.035, (y0 + y1) / 2, z),
      at(part(box(0.07, y1 - y0, 0.06), stone), x1 + 0.035, (y0 + y1) / 2, z),
    );
    for (let i = 0; i < 4; i++) model.add(at(shinyPart(box(0.025, y1 - y0, 0.025), IRON, 0, 30), x0 + 0.05 + i * 0.1, (y0 + y1) / 2, z + face * 0.03));
    model.add(at(shinyPart(box(x1 - x0, 0.025, 0.025), IRON, 0, 30), 0, (y0 + y1) / 2, z + face * 0.03));
  }
  return model;
}

/** The gaoler's key rack: a board on the wall with pegs, and big iron keys hung on rings. */
export function keyRackFitting(): Group {
  const fitting = new Group();
  const z = FACE + 0.02;
  fitting.add(at(part(box(0.56, 0.16, 0.03), WOOD_DARK), 0, 0.72, z));
  for (let i = 0; i < 5; i++) {
    const x = -0.22 + i * 0.11;
    fitting.add(at(part(tube(0.012, 0.012, 0.06, 4), WOOD_LIGHT), x, 0.72, z + 0.04, Math.PI / 2, 0, 0));
    if (i === 3) continue; // One key is missing.
    fitting.add(at(part(new TorusGeometry(0.025, 0.007, 3, 8), IRON), x, 0.69, z + 0.06));
    fitting.add(at(part(box(0.016, 0.16, 0.012), IRON), x, 0.6, z + 0.06));
    fitting.add(at(part(box(0.045, 0.035, 0.012), IRON), x + 0.02, 0.535, z + 0.06));
  }
  return fitting;
}


/** Chains hung from two rings on a wall, a cuff on each end: for a cell or the torture chamber. */
export function wallChainsFitting(): Group {
  const fitting = new Group();
  for (const x of [-0.22, 0.22]) {
    fitting.add(at(part(box(0.08, 0.08, 0.02), IRON), x, 0.9, FACE + 0.01));
    fitting.add(at(part(new TorusGeometry(0.04, 0.012, 4, 8), CHAIN), x, 0.85, FACE + 0.03));
    chain(fitting, [x, 0.82, FACE + 0.04], [x * 0.6, 0.45, FACE + 0.07], 0.04, CHAIN);
    fitting.add(cuff(x * 0.6, 0.42, FACE + 0.07));
  }
  return fitting;
}

