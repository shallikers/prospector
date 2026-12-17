import {
  Box3,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshPhongMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Object3D,
} from 'three';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';

/**
 * Weapons, armour and gems, generated in code. Weapons and loose armour lie
 * on the floor, raised or tilted a little so their outline reads from the
 * game camera. Body armour stands on a plain wooden stand. Gems are the
 * best-looking things on screen: many small flat facets, very shiny, each
 * with a little glow of its own colour. Every gem has a glass look-alike in
 * the same cut that is a shade duller, so a careful eye can just tell.
 */

// Shared colours, named so colour variants can swap them.
export const WOOD = 0x8a6036;
export const DARK_WOOD = 0x5e3f22;
export const IRON = 0x80868e;
export const STEEL = 0xc8d0d8;
export const FULLER = 0x8e9aa6;
export const LEATHER = 0x6b4226;
export const BRASS = 0xc9a23a;
export const CORD = 0xd8c8a0;
export const RUST = 0x8e4a26;
const RUST_DARK = 0x5e2e18;
const STONE = 0x77726c;

const HALF_PI = Math.PI / 2;

/**
 * Lift a model so its lowest point rests on the floor, and centre it on its
 * square. The model is wrapped, so its own rotation is kept.
 */
function settle(inner: Object3D, yaw = 0): Group {
  inner.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(inner);
  const centre = bounds.getCenter(new Vector3());
  const outer = new Group();
  const holder = new Group();
  holder.add(inner);
  holder.position.set(-centre.x, -bounds.min.y, -centre.z);
  outer.add(holder);
  outer.rotation.y = yaw;
  return outer;
}

/** A pole lying along z, centred at the origin. */
function pole(length: number, radius: number, colour: number, sides = 6): Mesh {
  return at(part(tube(radius, radius, length, sides), colour), 0, 0, 0, HALF_PI);
}

/** A flat blade along +z from z = 0: a body, a flattened point and a darker fuller down the middle. */
function blade(length: number, width: number, colour: number, fuller: number, shiny: boolean): Group {
  const model = new Group();
  const tip = width * 1.4;
  const body = length - tip;
  const make = (geometry: BufferGeometry, c: number): Mesh => (shiny ? shinyPart(geometry, c, 0, 120) : part(geometry, c));
  model.add(
    at(make(box(width, 0.014, body), colour), 0, 0, body / 2),
    at(make(cone(width / 2, tip, 4).rotateX(HALF_PI).scale(1, 0.18, 1), colour), 0, 0, body + tip / 2),
    at(make(box(width * 0.25, 0.018, body * 0.85), fuller), 0, 0, body * 0.45),
  );
  return model;
}

interface SwordShape {
  readonly bladeLength: number;
  readonly bladeWidth: number;
  readonly guardWidth: number;
  readonly gripLength: number;
  readonly bladeColour: number;
  readonly fullerColour: number;
  readonly guardColour: number;
  readonly shiny: boolean;
}

/** A sword along +z: pommel, grip, crossguard and blade. */
function sword(shape: SwordShape): Group {
  const model = new Group();
  const g = shape.gripLength;
  model.add(
    at(part(lump(0.026), shape.guardColour), 0, 0, -0.012),
    at(part(tube(0.016, 0.016, g, 6), LEATHER), 0, 0, g / 2, HALF_PI),
    at(part(box(shape.guardWidth, 0.03, 0.03), shape.guardColour), 0, 0, g + 0.015),
    at(part(lump(0.02), shape.guardColour), -shape.guardWidth / 2, 0, g + 0.015),
    at(part(lump(0.02), shape.guardColour), shape.guardWidth / 2, 0, g + 0.015),
  );
  const b = blade(shape.bladeLength, shape.bladeWidth, shape.bladeColour, shape.fullerColour, shape.shiny);
  b.position.z = g + 0.03;
  model.add(b);
  return model;
}

/** A dagger: a short, broad, sharply pointed blade, a small brass guard and a leather grip. */
export function daggerModel(): Group {
  return settle(
    sword({ bladeLength: 0.24, bladeWidth: 0.05, guardWidth: 0.11, gripLength: 0.09, bladeColour: STEEL, fullerColour: FULLER, guardColour: BRASS, shiny: true }),
    0.7,
  );
}

/** A short sword: a straight blade a little longer than a forearm, an iron crossguard. */
export function shortSwordModel(): Group {
  return settle(
    sword({ bladeLength: 0.38, bladeWidth: 0.055, guardWidth: 0.15, gripLength: 0.1, bladeColour: STEEL, fullerColour: FULLER, guardColour: IRON, shiny: true }),
    0.7,
  );
}

/** A broadsword: long and wide, with a deep fuller, a wide brass guard and a two-hand grip. */
export function broadswordModel(): Group {
  return settle(
    sword({ bladeLength: 0.52, bladeWidth: 0.08, guardWidth: 0.22, gripLength: 0.15, bladeColour: STEEL, fullerColour: FULLER, guardColour: BRASS, shiny: true }),
    0.7,
  );
}

/** A rusted short sword: the same sword with a matt, rust-brown blade, darker pits and a notch in the edge. */
export function rustedShortSwordModel(): Group {
  const model = sword({ bladeLength: 0.38, bladeWidth: 0.055, guardWidth: 0.15, gripLength: 0.1, bladeColour: RUST, fullerColour: RUST_DARK, guardColour: RUST_DARK, shiny: false });
  const start = 0.13;
  model.add(
    at(part(box(0.03, 0.019, 0.04), RUST_DARK), 0.012, 0, start + 0.08),
    at(part(box(0.022, 0.019, 0.05), RUST_DARK), -0.014, 0, start + 0.2),
    at(part(box(0.018, 0.019, 0.03), 0xa86438), 0.01, 0, start + 0.27),
    // A notch bitten out of the edge, shown as floor-dark.
    at(part(box(0.016, 0.02, 0.022), 0x3a2a20), 0.027, 0, start + 0.15),
  );
  return settle(model, 0.7);
}

/** The pick: an ash haft with a brass collar and a two-armed iron head, each arm curving back to a point. */
export function weaponPickModel(): Group {
  const model = new Group();
  const z = 0.27;
  model.add(
    pole(0.58, 0.02, WOOD),
    at(part(tube(0.026, 0.026, 0.035, 6), BRASS), 0, 0, z - 0.06, HALF_PI),
    at(part(box(0.06, 0.05, 0.06), IRON), 0, 0, z),
  );
  for (const side of [-1, 1]) {
    model.add(
      at(part(box(0.1, 0.04, 0.04), IRON), side * 0.075, 0, z - 0.008, 0, side * 0.18),
      at(shinyPart(cone(0.022, 0.12, 4).rotateZ(-side * HALF_PI).rotateY(side * 0.35), STEEL, 0, 90), side * 0.18, 0, z - 0.045),
    );
  }
  model.position.z = -0.02;
  return settle(model, 0.6);
}

/** An axe: a long haft and a broad crescent bit with a bright steel edge, a small poll behind. */
export function axeModel(): Group {
  const model = new Group();
  const z = 0.25;
  const bit = new CylinderGeometry(0.15, 0.15, 0.018, 7, 1, false, HALF_PI - 0.75, 1.5);
  const edge = new CylinderGeometry(0.165, 0.165, 0.014, 7, 1, false, HALF_PI - 0.75, 1.5);
  model.add(
    pole(0.62, 0.02, WOOD),
    at(part(tube(0.022, 0.022, 0.12, 6), LEATHER), 0, 0, -0.22, HALF_PI),
    at(part(box(0.07, 0.04, 0.07), IRON), 0.02, 0, z),
    at(shinyPart(edge, STEEL, 0, 120), 0.0, 0, z),
    at(part(bit, IRON), 0.0, 0, z),
    at(part(box(0.04, 0.036, 0.045), IRON), -0.04, 0, z),
  );
  return settle(model, 0.6);
}

/** Tilt a weapon along z so its heavy head end rests on the floor with the haft end. */
function headUp(model: Group, rise: number, length: number): Group {
  model.rotation.x = -Math.atan2(rise, length);
  return model;
}

/** A mace: a short haft with a leather grip and a round iron head ringed with six flanges and a spike. */
export function maceModel(): Group {
  const model = new Group();
  const z = 0.24;
  model.add(
    pole(0.46, 0.019, DARK_WOOD),
    at(part(tube(0.023, 0.023, 0.13, 6), LEATHER), 0, 0, -0.15, HALF_PI),
    at(part(lump(0.028), IRON), 0, 0, -0.235),
    at(part(lump(0.06), IRON), 0, 0, z),
    at(shinyPart(cone(0.03, 0.07, 4), STEEL, 0, 90), 0, 0, z + 0.08, HALF_PI),
  );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    model.add(at(shinyPart(box(0.012, 0.05, 0.1), STEEL, 0, 90), Math.sin(a) * 0.055, Math.cos(a) * 0.055, z, 0, 0, -a));
  }
  return settle(headUp(model, 0.06, 0.46), 0.6);
}

/** A war hammer: a long haft, a squared iron head with a flat striking face on one side and a beak on the other. */
export function warHammerModel(): Group {
  const model = new Group();
  const z = 0.28;
  model.add(
    pole(0.62, 0.02, WOOD),
    at(part(tube(0.023, 0.023, 0.12, 6), LEATHER), 0, 0, -0.22, HALF_PI),
    at(part(box(0.1, 0.06, 0.06), IRON), 0, 0, z),
    at(shinyPart(box(0.07, 0.085, 0.085), STEEL, 0, 100), -0.08, 0, z),
    at(shinyPart(cone(0.03, 0.13, 4), STEEL, 0, 100), 0.11, 0, z, 0, 0, -HALF_PI - 0.2),
    at(shinyPart(cone(0.022, 0.07, 4), STEEL, 0, 100), 0, 0, z + 0.06, HALF_PI),
  );
  return settle(headUp(model, 0.03, 0.62), 0.6);
}

/** A spear: a long ash shaft with an iron butt cap and a bright leaf-shaped head on an iron socket. */
export function spearModel(): Group {
  const model = new Group();
  const end = 0.36;
  model.add(
    pole(0.72, 0.016, WOOD),
    at(part(tube(0.02, 0.018, 0.04, 6), IRON), 0, 0, -0.36, HALF_PI),
    at(part(tube(0.016, 0.022, 0.06, 6), IRON), 0, 0, end + 0.02, HALF_PI),
    at(shinyPart(cone(0.04, 0.05, 4).rotateX(-HALF_PI).scale(1, 0.25, 1), STEEL, 0, 120), 0, 0, end + 0.075),
    at(shinyPart(cone(0.04, 0.15, 4).rotateX(HALF_PI).scale(1, 0.25, 1), STEEL, 0, 120), 0, 0, end + 0.175),
  );
  return settle(model, 0.75);
}

/** A quarterstaff: a long dark pole with iron caps at both ends and a leather grip in the middle. */
export function staffModel(): Group {
  const model = new Group();
  model.add(
    pole(0.8, 0.022, DARK_WOOD, 7),
    at(part(tube(0.026, 0.026, 0.06, 7), IRON), 0, 0, 0.38, HALF_PI),
    at(part(tube(0.026, 0.026, 0.06, 7), IRON), 0, 0, -0.38, HALF_PI),
    at(part(tube(0.026, 0.026, 0.16, 7), LEATHER), 0, 0, 0, HALF_PI),
    at(part(tube(0.028, 0.028, 0.02, 7), BRASS), 0, 0, 0.09, HALF_PI),
    at(part(tube(0.028, 0.028, 0.02, 7), BRASS), 0, 0, -0.09, HALF_PI),
  );
  return settle(model, 0.75);
}

/** A sling: a leather pouch with a pebble in it and two cords, one ending in a loop, one in a knot. */
export function slingModel(): Group {
  const model = new Group();
  const pouch = part(lump(0.05), LEATHER);
  pouch.scale.set(1, 0.4, 1.3);
  model.add(
    at(pouch, 0, 0.02, 0),
    at(part(lump(0.025), STONE), 0, 0.035, 0),
    // The cords, each in two kinks.
    at(part(box(0.012, 0.012, 0.16), CORD), 0.015, 0.006, 0.13, 0, 0.15),
    at(part(box(0.012, 0.012, 0.14), CORD), 0.01, 0.006, 0.28, 0, -0.2),
    at(part(box(0.012, 0.012, 0.16), CORD), -0.015, 0.006, -0.13, 0, 0.15),
    at(part(box(0.012, 0.012, 0.14), CORD), -0.035, 0.006, -0.28, 0, 0.35),
    at(part(new TorusGeometry(0.03, 0.007, 4, 8), CORD), 0.0, 0.008, 0.37, HALF_PI),
    at(part(lump(0.018), CORD), -0.06, 0.012, -0.35),
  );
  return settle(model, 0.5);
}

/** A bow: a curved wooden stave with a leather grip and a taut pale string. */
export function bowModel(): Group {
  const model = new Group();
  const radius = 0.5;
  const arc = 1.5;
  const stave = new TorusGeometry(radius, 0.017, 4, 12, arc).rotateZ(-arc / 2).rotateX(-HALF_PI);
  const chordX = radius * Math.cos(arc / 2);
  const chord = 2 * radius * Math.sin(arc / 2);
  model.add(
    at(part(stave, WOOD), 0, 0, 0),
    at(part(box(0.045, 0.045, 0.1), LEATHER), radius, 0, 0),
    at(part(box(0.006, 0.006, chord), CORD), chordX, 0, 0),
    at(part(lump(0.014), DARK_WOOD), chordX, 0, chord / 2),
    at(part(lump(0.014), DARK_WOOD), chordX, 0, -chord / 2),
  );
  return settle(model, 0.6);
}

/** One arrow along +z: a shaft, an iron head and red and white fletching. */
function arrow(): Group {
  const model = new Group();
  model.add(
    pole(0.5, 0.008, WOOD, 5),
    at(shinyPart(cone(0.02, 0.06, 4).rotateX(HALF_PI).scale(1, 0.4, 1), STEEL, 0, 90), 0, 0, 0.28),
    at(part(box(0.003, 0.03, 0.08), 0xc83030), 0, 0.016, -0.2),
    at(part(box(0.03, 0.003, 0.08), 0xf0ece0), 0.015, 0, -0.2, 0, 0, 0.5),
    at(part(box(0.03, 0.003, 0.08), 0xf0ece0), -0.015, 0, -0.2, 0, 0, -0.5),
  );
  return model;
}

/** A bundle of five arrows, fanned a little and tied round the middle with cord. */
export function arrowBundleModel(): Group {
  const model = new Group();
  const spots: readonly (readonly [number, number, number])[] = [
    [-0.05, 0, -0.06],
    [-0.017, 0, -0.02],
    [0.017, 0, 0.02],
    [0.05, 0, 0.06],
    [0, 0.03, 0],
  ];
  for (const [x, y, yaw] of spots) {
    const a = arrow();
    a.position.set(x, y, 0);
    a.rotation.y = yaw;
    model.add(a);
  }
  const tie = part(tube(0.075, 0.075, 0.025, 8), CORD);
  tie.scale.set(1, 1, 0.45);
  model.add(at(tie, 0, 0.012, 0.02, HALF_PI));
  return settle(model, 0.6);
}

/** A small heap of round grey sling stones. */
export function slingStonesModel(): Group {
  const model = new Group();
  const stones: readonly (readonly [number, number, number, number, number])[] = [
    [0, 0, 0, 0.04, 0x8a857e],
    [0.07, 0, 0.02, 0.035, 0x77726c],
    [-0.065, 0, 0.03, 0.037, 0x938d85],
    [0.02, 0, -0.07, 0.036, 0x6c6862],
    [-0.04, 0, -0.05, 0.033, 0x857f77],
    [0.03, 0, 0.075, 0.034, 0x7d7871],
    [0.01, 0.05, 0.0, 0.035, 0x9a948b],
    [-0.025, 0.045, -0.02, 0.03, 0x7a756e],
  ];
  for (const [x, y, z, r, c] of stones) {
    const stone = part(lump(r), c);
    stone.scale.set(1, 0.8, 1);
    model.add(at(stone, x, y + r * 0.8, z, 0, x * 20));
  }
  return settle(model);
}

// ---------------------------------------------------------------- Armour

/** A plain wooden armour stand: a six-sided foot, a post, a shoulder bar and a round head. */
function armourStand(): Group {
  const model = new Group();
  model.add(
    at(part(tube(0.15, 0.18, 0.04, 6), DARK_WOOD), 0, 0.02, 0),
    at(part(box(0.04, 0.6, 0.04), WOOD), 0, 0.33, 0),
    at(part(box(0.36, 0.035, 0.035), WOOD), 0, 0.53, -0.01),
    at(part(lump(0.055), WOOD), 0, 0.64, 0),
  );
  return model;
}

/** A torso shape: a tapered tube flattened front to back. */
function torso(top: number, bottom: number, height: number, colour: number, shiny = false): Mesh {
  const mesh = shiny ? shinyPart(tube(top, bottom, height, 8), colour, 0, 90) : part(tube(top, bottom, height, 8), colour);
  mesh.scale.set(1, 1, 0.72);
  return mesh;
}

/** Light armour: a sleeveless leather jerkin on a stand, laced up the front, with a belt and brass buckle. */
export function leatherJerkinModel(): Group {
  const model = armourStand();
  const leather = 0x8a5a30;
  const lace = 0x3a2614;
  model.add(
    at(torso(0.16, 0.14, 0.26, leather), 0, 0.4, 0),
    at(torso(0.12, 0.165, 0.03, 0x6e4422), 0, 0.535, 0),
    at(part(box(0.07, 0.03, 0.15), leather), -0.12, 0.535, 0),
    at(part(box(0.07, 0.03, 0.15), leather), 0.12, 0.535, 0),
    at(torso(0.15, 0.15, 0.035, 0x4a3020), 0, 0.3, 0),
    at(shinyPart(box(0.045, 0.04, 0.02), BRASS, 0, 70), 0, 0.3, 0.11),
  );
  for (let i = 0; i < 3; i++) {
    const y = 0.36 + i * 0.05;
    model.add(
      at(part(box(0.07, 0.008, 0.008), lace), 0, y, 0.113, 0, 0, 0.5),
      at(part(box(0.07, 0.008, 0.008), lace), 0, y, 0.113, 0, 0, -0.5),
    );
  }
  return settle(model);
}

/** Medium armour: a mail shirt on a stand, in grey bands that suggest rings, with short sleeves and a hem. */
export function mailShirtModel(): Group {
  const model = armourStand();
  const light = 0x9ca3aa;
  const dark = 0x777e86;
  for (let i = 0; i < 6; i++) {
    const y = 0.22 + i * 0.052;
    const r = 0.155 + (i % 2) * 0.006 - i * 0.002;
    model.add(at(torso(r, r + 0.008, 0.054, i % 2 ? dark : light, true), 0, y, 0));
  }
  model.add(
    at(torso(0.11, 0.16, 0.04, dark, true), 0, 0.535, 0),
    at(part(tube(0.07, 0.065, 0.05, 8), light), 0, 0.57, 0),
    at(torso(0.175, 0.17, 0.03, dark, true), 0, 0.19, 0),
  );
  for (const side of [-1, 1]) {
    model.add(at(shinyPart(tube(0.05, 0.065, 0.14, 6), light, 0, 90), side * 0.19, 0.47, 0, 0, 0, side * 0.6));
  }
  return settle(model);
}

/** Heavy armour: a plate cuirass on a stand, with a ridged breastplate, layered pauldrons, faulds and brass trim. */
export function plateCuirassModel(): Group {
  const model = armourStand();
  const plate = 0xc0c8d0;
  const shade = 0x99a2ac;
  const chest = shinyPart(lump(0.13), plate, 0, 110);
  chest.scale.set(1.05, 1, 0.62);
  model.add(
    at(torso(0.16, 0.13, 0.22, plate, true), 0, 0.42, 0),
    at(chest, 0, 0.44, 0.02),
    at(shinyPart(box(0.018, 0.2, 0.02), shade, 0, 110), 0, 0.42, 0.1),
    at(torso(0.1, 0.13, 0.04, BRASS, true), 0, 0.54, 0),
    at(torso(0.14, 0.15, 0.04, shade, true), 0, 0.3, 0),
    at(torso(0.15, 0.17, 0.04, plate, true), 0, 0.265, 0),
    at(torso(0.17, 0.19, 0.04, shade, true), 0, 0.23, 0),
  );
  for (const side of [-1, 1]) {
    const big = shinyPart(new SphereGeometry(0.085, 7, 3, 0, Math.PI * 2, 0, HALF_PI), plate, 0, 110);
    const small = shinyPart(new SphereGeometry(0.075, 7, 3, 0, Math.PI * 2, 0, HALF_PI), shade, 0, 110);
    big.scale.set(1, 0.8, 1);
    model.add(
      at(big, side * 0.17, 0.5, 0, 0, 0, -side * 0.45),
      at(small, side * 0.2, 0.44, 0, 0, 0, -side * 0.7),
      at(part(lump(0.014), BRASS), side * 0.17, 0.565, 0.02),
    );
  }
  return settle(model);
}

/** A helmet lying on the floor: a steel dome with a brass band, a nose guard and a low crest. */
export function helmetModel(): Group {
  const model = new Group();
  const steel = 0xb8c0c8;
  model.add(
    at(shinyPart(new SphereGeometry(0.12, 8, 4, 0, Math.PI * 2, 0, HALF_PI), steel, 0, 100), 0, 0, 0),
    at(part(tube(0.125, 0.125, 0.03, 8), BRASS), 0, 0.015, 0),
    at(shinyPart(box(0.03, 0.09, 0.02), steel, 0, 100), 0, -0.03, 0.125),
    at(shinyPart(new TorusGeometry(0.118, 0.016, 4, 8, Math.PI).rotateY(HALF_PI), 0x9aa2ac, 0, 100), 0, 0, 0),
  );
  model.rotation.set(-0.2, 0, 0.12);
  return settle(model, 0.4);
}

/** A round shield lying face up: wooden planks, a painted band, an iron rim and a domed iron boss. */
export function shieldModel(): Group {
  const model = new Group();
  const paint = 0xa83228;
  model.add(
    at(part(tube(0.24, 0.24, 0.03, 12), WOOD), 0, 0, 0),
    at(part(box(0.11, 0.034, 0.46), paint), 0, 0, 0),
    at(part(box(0.006, 0.033, 0.46), DARK_WOOD), -0.12, 0, 0),
    at(part(box(0.006, 0.033, 0.4), DARK_WOOD), 0.12, 0, 0),
    at(part(new TorusGeometry(0.24, 0.016, 4, 12), IRON), 0, 0, 0, HALF_PI),
    at(shinyPart(new SphereGeometry(0.07, 8, 3, 0, Math.PI * 2, 0, HALF_PI), IRON, 0, 80), 0, 0.012, 0),
  );
  model.rotation.x = 0.18;
  return settle(model, 0.3);
}

/** One leather boot: a dark sole, a rounded toe and a shaft with a turned-down cuff. */
function boot(): Group {
  const model = new Group();
  const toe = part(lump(0.05), LEATHER);
  toe.scale.set(0.9, 0.7, 1);
  model.add(
    at(part(box(0.09, 0.025, 0.2), 0x2e2018), 0, 0.0125, 0.02),
    at(part(box(0.085, 0.06, 0.12), LEATHER), 0, 0.055, 0.0),
    at(toe, 0, 0.05, 0.07),
    at(part(tube(0.05, 0.052, 0.17, 6), LEATHER), 0, 0.11, -0.04),
    at(part(tube(0.058, 0.055, 0.035, 6), 0x8a5a30), 0, 0.19, -0.04),
  );
  return model;
}

/** A pair of boots: one standing, one fallen on its side. */
export function bootsModel(): Group {
  const model = new Group();
  const standing = boot();
  standing.position.set(-0.08, 0, 0);
  const fallen = boot();
  fallen.rotation.set(0, -0.5, HALF_PI);
  fallen.position.set(0.17, 0.045, 0.05);
  model.add(standing, fallen);
  return settle(model, 0.2);
}

// ---------------------------------------------------------------- Gems

type Point = readonly [x: number, z: number];

interface Ring {
  /** How far out the ring sits, as a share of the girdle. */
  readonly scale: number;
  readonly y: number;
  /** Whether the ring's corners sit half way between the girdle's, to make triangular facets. */
  readonly half: boolean;
}

/** The corners of one ring of facets. */
function ringPoints(outline: readonly Point[], ring: Ring): Vector3[] {
  return outline.map((point, i) => {
    let [x, z] = point;
    if (ring.half) {
      const next = outline[(i + 1) % outline.length] ?? point;
      x = (x + next[0]) / 2;
      z = (z + next[1]) / 2;
    }
    return new Vector3(x * ring.scale, ring.y, z * ring.scale);
  });
}

/** A colour multiplier for one facet. */
type Tone = readonly [r: number, g: number, b: number];

/** Light and dark facets in turn, so the cut reads even under flat light. */
const TONES: readonly Tone[] = [
  [1.15, 1.15, 1.15],
  [0.78, 0.78, 0.78],
  [1.0, 1.0, 1.0],
  [0.88, 0.88, 0.88],
  [1.25, 1.25, 1.25],
  [0.84, 0.84, 0.84],
];

/** Flashes of rainbow fire, for a diamond. */
const FIRE: readonly Tone[] = [
  [1.15, 0.82, 0.95],
  [1.12, 1.06, 0.7],
  [0.75, 1.05, 1.2],
];

/** Collects triangles, each turned to face away from the gem's centre and given its own tone. */
class Facets {
  private readonly positions: number[] = [];
  private readonly colours: number[] = [];
  private count = 0;
  constructor(
    private readonly centre: Vector3,
    private readonly contrast: number,
    private readonly fire: boolean,
    private readonly offset = 0,
  ) {}

  add(a: Vector3, b: Vector3, c: Vector3): void {
    const normal = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a));
    const middle = new Vector3().add(a).add(b).add(c).divideScalar(3).sub(this.centre);
    const [p, q] = normal.dot(middle) < 0 ? [c, b] : [b, c];
    this.positions.push(a.x, a.y, a.z, p.x, p.y, p.z, q.x, q.y, q.z);
    const k = this.count + this.offset;
    this.count += 1;
    const base = TONES[k % TONES.length] ?? [1, 1, 1];
    const tone = this.fire && k % 4 === 1 ? (FIRE[(k >> 2) % FIRE.length] ?? base) : base;
    const [r, g, bl] = tone.map((t) => 1 + (t - 1) * this.contrast);
    for (let v = 0; v < 3; v++) this.colours.push(r ?? 1, g ?? 1, bl ?? 1);
  }

  /** Join two rings with a band of facets. */
  band(lower: Vector3[], lowerHalf: boolean, upper: Vector3[], upperHalf: boolean): void {
    const n = lower.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const l0 = lower[i];
      const l1 = lower[j];
      const u0 = upper[i];
      const u1 = upper[j];
      if (!l0 || !l1 || !u0 || !u1) continue;
      if (lowerHalf === upperHalf) {
        this.add(l0, l1, u1);
        this.add(l0, u1, u0);
      } else {
        this.add(l0, l1, u0);
        this.add(u0, l1, u1);
      }
    }
  }

  /** Close a ring to a single point, or to its own middle for a flat table. */
  fan(ring: Vector3[], apex: Vector3): void {
    ring.forEach((point, i) => {
      const next = ring[(i + 1) % ring.length];
      if (next) this.add(point, next, apex);
    });
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colours, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}

/** The three colours of a cut gem: the bright table, the crown and the deeper pavilion beneath. */
interface GemColours {
  readonly table: number;
  readonly crown: number;
  readonly pavilion: number;
  readonly glow: number;
  /** Whether some facets flash rainbow colours, as a diamond's do. */
  readonly fire?: boolean;
}

/** How a gem is cut: its outline at the girdle, and the rings of facets above and below. */
interface Cut {
  readonly outline: readonly Point[];
  readonly crown: readonly Ring[];
  readonly pavilion: readonly Ring[];
  readonly depth: number;
}

/** The look of glass: a touch greyer and paler, with less glow and a softer shine. */
function glassColour(hex: number): number {
  const colour = new Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  colour.getHSL(hsl);
  return colour.setHSL(hsl.h, hsl.s * 0.72, Math.min(0.92, hsl.l * 1.06 + 0.03)).getHex();
}

/** A gem material: very shiny for a gem, softer for glass. */
function gemPart(geometry: BufferGeometry, colour: number, glow: number, glass: boolean): Mesh {
  const mesh = glass ? shinyPart(geometry, glassColour(colour), glow * 0.4, 45) : shinyPart(geometry, colour, glow, 220);
  if (mesh.material instanceof MeshPhongMaterial) {
    if (geometry.getAttribute('color')) mesh.material.vertexColors = true;
    if (glass) mesh.material.specular.setScalar(0.55);
  }
  return mesh;
}

/** A faceted gem with its girdle at y = 0, table up. */
function cutGem(cut: Cut, colours: GemColours, glass: boolean): Group {
  const centre = new Vector3(0, 0, 0);
  // Glass has less contrast between its facets and no fire.
  const contrast = glass ? 0.45 : 1;
  const fire = !glass && colours.fire === true;
  const crown = new Facets(centre, contrast, fire);
  const table = new Facets(centre, contrast * 0.4, false);
  const pavilion = new Facets(centre, contrast, fire, 3);
  const girdle: Ring = { scale: 1, y: 0, half: false };

  let below = ringPoints(cut.outline, girdle);
  let belowHalf = false;
  for (const ring of cut.crown) {
    const points = ringPoints(cut.outline, ring);
    crown.band(below, belowHalf, points, ring.half);
    below = points;
    belowHalf = ring.half;
  }
  const top = cut.crown[cut.crown.length - 1]?.y ?? 0;
  table.fan(below, new Vector3(0, top, 0));

  below = ringPoints(cut.outline, girdle);
  belowHalf = false;
  for (const ring of cut.pavilion) {
    const points = ringPoints(cut.outline, ring);
    pavilion.band(below, belowHalf, points, ring.half);
    below = points;
    belowHalf = ring.half;
  }
  pavilion.fan(below, new Vector3(0, -cut.depth, 0));

  const model = new Group();
  model.add(
    gemPart(crown.geometry(), colours.crown, colours.glow, glass),
    gemPart(table.geometry(), colours.table, colours.glow * 1.3, glass),
    gemPart(pavilion.geometry(), colours.pavilion, colours.glow * 0.8, glass),
  );
  return model;
}

/** Points round an outline drawn by a function of angle. */
function outlineOf(count: number, shape: (angle: number) => Point, turn = 0): Point[] {
  return Array.from({ length: count }, (_, i) => shape((i / count) * Math.PI * 2 + turn));
}

const R = 0.15;

const brilliantCrown = (height: number): Ring[] => [
  { scale: 0.8, y: height * 0.5, half: true },
  { scale: 0.52, y: height, half: false },
];
const brilliantPavilion = (depth: number): Ring[] => [{ scale: 0.55, y: -depth * 0.55, half: true }];

/** The cuts, one per gem. */
const CUTS = {
  round: {
    outline: outlineOf(10, (a) => [Math.cos(a) * R, Math.sin(a) * R]),
    crown: brilliantCrown(0.04),
    pavilion: brilliantPavilion(0.075),
    depth: 0.075,
  },
  oval: {
    outline: outlineOf(10, (a) => [Math.cos(a) * R * 1.2, Math.sin(a) * R * 0.85]),
    crown: brilliantCrown(0.036),
    pavilion: brilliantPavilion(0.07),
    depth: 0.07,
  },
  trillion: {
    outline: (() => {
      const corners = [0, 1, 2].map((k): Point => [Math.cos((k * 2 * Math.PI) / 3 - HALF_PI) * R * 1.15, Math.sin((k * 2 * Math.PI) / 3 - HALF_PI) * R * 1.15]);
      const points: Point[] = [];
      corners.forEach((corner, k) => {
        const next = corners[(k + 1) % 3] ?? corner;
        for (const t of [0, 1 / 3, 2 / 3]) {
          const bulge = t === 0 ? 1 : 1.1;
          points.push([(corner[0] + (next[0] - corner[0]) * t) * bulge, (corner[1] + (next[1] - corner[1]) * t) * bulge]);
        }
      });
      return points;
    })(),
    crown: brilliantCrown(0.035),
    pavilion: brilliantPavilion(0.07),
    depth: 0.07,
  },
  emerald: {
    outline: [
      [R * 1.25, R * 0.55],
      [R * 0.95, R * 0.82],
      [-R * 0.95, R * 0.82],
      [-R * 1.25, R * 0.55],
      [-R * 1.25, -R * 0.55],
      [-R * 0.95, -R * 0.82],
      [R * 0.95, -R * 0.82],
      [R * 1.25, -R * 0.55],
    ],
    crown: [
      { scale: 0.86, y: 0.02, half: false },
      { scale: 0.68, y: 0.04, half: false },
    ],
    pavilion: [
      { scale: 0.72, y: -0.03, half: false },
      { scale: 0.42, y: -0.055, half: false },
    ],
    depth: 0.07,
  },
  pear: {
    outline: outlineOf(12, (a) => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      return c > 0 ? [c * R * 1.55, s * R * (1 - 0.6 * c * c)] : [c * R, s * R];
    }),
    crown: brilliantCrown(0.036),
    pavilion: brilliantPavilion(0.07),
    depth: 0.07,
  },
  marquise: {
    outline: outlineOf(12, (a) => {
      const s = Math.sin(a);
      return [Math.cos(a) * R * 1.6, Math.sign(s) * s * s * R * 0.8];
    }, 0),
    crown: brilliantCrown(0.032),
    pavilion: brilliantPavilion(0.062),
    depth: 0.062,
  },
} satisfies Record<string, Cut>;

/** Lay a cut gem on the floor, tilted so its table and crown facets catch the light. */
function lieGem(gem: Group, yaw: number): Group {
  gem.rotation.set(0.38, 0, 0.12);
  return settle(gem, yaw);
}

const DIAMOND: GemColours = { table: 0xe8f6ff, crown: 0xb8d8f2, pavilion: 0x6f98c4, glow: 0.18, fire: true };
const RUBY: GemColours = { table: 0xff6a8c, crown: 0xe8123f, pavilion: 0x9a0a2c, glow: 0.28 };
const SAPPHIRE: GemColours = { table: 0x7aa4ff, crown: 0x2a58e6, pavilion: 0x12309a, glow: 0.28 };
const EMERALD: GemColours = { table: 0x7af0aa, crown: 0x14b85c, pavilion: 0x0a743a, glow: 0.25 };
const TOPAZ: GemColours = { table: 0xffe48a, crown: 0xffa818, pavilion: 0xc86a08, glow: 0.3 };
const GARNET: GemColours = { table: 0xd8504a, crown: 0x9e1a26, pavilion: 0x560a14, glow: 0.24 };
const AMETHYST: GemColours = { table: 0xdcb4ff, crown: 0xa25af2, pavilion: 0x6a2cb0, glow: 0.28 };

/** A diamond: a round brilliant, ice-white with a pale blue pavilion. The brightest gem. */
export function diamondModel(): Group {
  return lieGem(cutGem(CUTS.round, DIAMOND, false), 0.3);
}
/** Diamond glass: the same round brilliant, a touch greyer and duller. */
export function diamondGlassModel(): Group {
  return lieGem(cutGem(CUTS.round, DIAMOND, true), 0.3);
}

/** A ruby: an oval brilliant in deep pinkish red. */
export function rubyModel(): Group {
  return lieGem(cutGem(CUTS.oval, RUBY, false), 0.5);
}
/** Ruby glass: the same oval, a touch greyer and duller. */
export function rubyGlassModel(): Group {
  return lieGem(cutGem(CUTS.oval, RUBY, true), 0.5);
}

/** A sapphire: a three-sided trillion cut in royal blue. */
export function sapphireModel(): Group {
  return lieGem(cutGem(CUTS.trillion, SAPPHIRE, false), 0.2);
}
/** Sapphire glass: the same trillion, a touch greyer and duller. */
export function sapphireGlassModel(): Group {
  return lieGem(cutGem(CUTS.trillion, SAPPHIRE, true), 0.2);
}

/** An emerald: a step-cut rectangle with cut corners, in rows of long flat facets. */
export function emeraldModel(): Group {
  return lieGem(cutGem(CUTS.emerald, EMERALD, false), 0.45);
}
/** Emerald glass: the same step cut, a touch greyer and duller. */
export function emeraldGlassModel(): Group {
  return lieGem(cutGem(CUTS.emerald, EMERALD, true), 0.45);
}

/** A topaz: a golden pear-shaped drop. */
export function topazModel(): Group {
  return lieGem(cutGem(CUTS.pear, TOPAZ, false), 0.6);
}
/** Topaz glass: the same pear, a touch greyer and duller. */
export function topazGlassModel(): Group {
  return lieGem(cutGem(CUTS.pear, TOPAZ, true), 0.6);
}

/** A garnet: a long, pointed marquise in dark wine red. */
export function garnetModel(): Group {
  return lieGem(cutGem(CUTS.marquise, GARNET, false), 0.5);
}
/** Garnet glass: the same marquise, a touch greyer and duller. */
export function garnetGlassModel(): Group {
  return lieGem(cutGem(CUTS.marquise, GARNET, true), 0.5);
}

/** One six-sided crystal growing up from its base, with a pointed tip. */
function crystal(radius: number, height: number, colours: GemColours, glass: boolean): Group {
  const model = new Group();
  model.add(
    at(gemPart(tube(radius, radius * 0.9, height, 6), colours.crown, colours.glow, glass), 0, height / 2, 0),
    at(gemPart(cone(radius, radius * 1.7, 6), colours.table, colours.glow * 1.2, glass), 0, height + radius * 0.85, 0),
  );
  return model;
}

/** Where each crystal of a cluster stands: x, z, lean, turn, radius, height. */
const CLUSTER: readonly (readonly [number, number, number, number, number, number])[] = [
  [0, 0, 0.05, 0, 0.026, 0.09],
  [0.035, 0.01, 0.55, -HALF_PI, 0.02, 0.065],
  [-0.03, 0.02, 0.6, HALF_PI, 0.019, 0.06],
  [0.0, -0.03, 0.55, Math.PI, 0.018, 0.055],
  [0.01, 0.035, 0.7, 0, 0.016, 0.045],
];

/** Amethyst: a rough cluster of six-sided violet crystals with bright tips, growing from a dark base. */
function amethyst(glass: boolean): Group {
  const model = new Group();
  const base = gemPart(lump(0.045), AMETHYST.pavilion, 0.1, glass);
  base.scale.set(1.1, 0.45, 1.1);
  model.add(at(base, 0, 0.01, 0));
  for (const [x, z, lean, turn, radius, height] of CLUSTER) {
    const c = crystal(radius, height, AMETHYST, glass);
    c.position.set(x, 0, z);
    c.rotation.set(lean, turn, 0, 'YXZ');
    model.add(c);
  }
  model.scale.setScalar(2.3);
  return model;
}

/** An amethyst: a rough cluster of violet crystals. */
export function amethystModel(): Group {
  return settle(amethyst(false), 0.3);
}
/** Amethyst glass: the same cluster, a touch greyer and duller. */
export function amethystGlassModel(): Group {
  return settle(amethyst(true), 0.3);
}

/** A domed cabochon whose facets each flash a different pale colour. Glass is milkier and more even. */
function opal(glass: boolean): Group {
  const geometry = new SphereGeometry(0.13, 9, 4, 0, Math.PI * 2, 0, HALF_PI).toNonIndexed();
  geometry.scale(1.25, 0.55, 1);
  const flashes = [0xa8e8ff, 0xffb8e0, 0xa8ffcc, 0xfff0a0, 0xc8b8ff, 0xffffff, 0x88d8ff, 0xffc890];
  const milk = new Color(0xe8eef4);
  const colours: number[] = [];
  const faces = (geometry.getAttribute('position')?.count ?? 0) / 3;
  for (let f = 0; f < faces; f++) {
    const colour = new Color(flashes[(f * 5 + (f >> 2)) % flashes.length] ?? 0xffffff).lerp(milk, glass ? 0.7 : 0.15);
    for (let k = 0; k < 3; k++) colours.push(colour.r, colour.g, colour.b);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  const material = new MeshPhongMaterial({
    color: 0xffffff,
    vertexColors: true,
    specular: new Color(0xffffff).multiplyScalar(glass ? 0.5 : 1),
    shininess: glass ? 45 : 200,
    flatShading: true,
    emissive: new Color(0x8098b0).multiplyScalar(glass ? 0.08 : 0.25),
  });
  const model = new Group();
  model.add(new Mesh(geometry, material));
  return model;
}

/** An opal: a smooth oval cabochon, milky white with flashes of every colour. */
export function opalModel(): Group {
  return settle(opal(false), 0.4);
}
/** Opal glass: the same dome, milkier and duller, its colours washed together. */
export function opalGlassModel(): Group {
  return settle(opal(true), 0.4);
}

/** A small heap of mixed cut gems, as a stash or a lucky find looks. */
export function gemHeapModel(): Group {
  const model = new Group();
  const pieces: readonly (readonly [Group, number, number, number, number, number])[] = [
    [cutGem(CUTS.round, RUBY, false), -0.07, 0.05, 0.02, 0.5, 0.3],
    [cutGem(CUTS.emerald, EMERALD, false), 0.07, 0.05, -0.02, -0.4, 1.2],
    [cutGem(CUTS.trillion, SAPPHIRE, false), 0.0, 0.05, -0.08, 0.3, 2.0],
    [cutGem(CUTS.pear, TOPAZ, false), 0.02, 0.05, 0.08, -0.5, 0.7],
    [cutGem(CUTS.marquise, GARNET, false), -0.08, 0.05, -0.07, 0.6, 2.6],
    [cutGem(CUTS.oval, AMETHYST, false), 0.1, 0.05, 0.08, 0.4, 4.0],
    [cutGem(CUTS.round, DIAMOND, false), 0.0, 0.1, 0.0, 0.25, 0.9],
  ];
  for (const [gem, x, y, z, tilt, yaw] of pieces) {
    gem.scale.setScalar(0.75);
    gem.position.set(x, y, z);
    gem.rotation.set(tilt, yaw, tilt * 0.5);
    model.add(gem);
  }
  return settle(model);
}

/** A gem in the rock: a grey lump with blue crystals breaking out of its top. */
export function gemInRockModel(): Group {
  const model = new Group();
  const rock = part(lump(0.14), STONE);
  rock.scale.set(1.2, 0.7, 1);
  const chunk = part(lump(0.08), 0x645f5a);
  model.add(at(rock, 0, 0.09, 0), at(chunk, 0.12, 0.05, 0.05, 0.4, 0.3));
  const spots: readonly (readonly [number, number, number, number, number, number, number])[] = [
    [0.0, 0.12, 0.03, 0.25, 0.15, 0.04, 0.1],
    [-0.06, 0.11, 0.0, -0.3, 0.7, 0.03, 0.08],
    [0.06, 0.11, -0.02, 0.3, -0.7, 0.028, 0.07],
    [0.02, 0.1, 0.08, 0.8, 0.0, 0.022, 0.05],
  ];
  for (const [x, y, z, rx, rz, radius, height] of spots) {
    const c = crystal(radius, height, SAPPHIRE, false);
    c.position.set(x, y, z);
    c.rotation.set(rx, 0, rz);
    model.add(c);
  }
  return settle(model, 0.4);
}
