import { Group, OctahedronGeometry, TorusGeometry, type ColorRepresentation, type Mesh } from 'three';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';

/**
 * Monsters of the deep levels, generated in code: the Fire Deep (levels
 * 17–18), the Maze (level 19) and the guardians of the Temple of Yoblled
 * (level 20). Each faces south (towards +z), stands on y = 0 and is centred
 * on its square. Colours are named constants so the catalogue can make
 * recoloured variants (the fire giant, frost giant and the young dragons).
 */

/** Scale a mesh and return it, to keep model code short. */
function sized<T extends Mesh>(mesh: T, x: number, y: number, z: number): T {
  mesh.scale.set(x, y, z);
  return mesh;
}

/** A long cut crystal: an eight-faced point at each end, stretched to height h. */
function crystal(radius: number, height: number, colour: ColorRepresentation, glow: number): Mesh {
  return sized(shinyPart(new OctahedronGeometry(radius, 0), colour, glow, 160), 1, height / (2 * radius), 1);
}

/** A ring, such as a rope coil, a nose ring or a summoning circle. */
const ring = (radius: number, thickness: number, sides = 10) => new TorusGeometry(radius, thickness, 4, sides);

// ---------------------------------------------------------------- the Fire Deep

export const SALAMANDER_SKIN = 0xc8401c;
export const SALAMANDER_BELLY = 0xf0a030;
export const SALAMANDER_FLAME = 0xffb02a;

/** A salamander: a low red lizard with a crest of glowing flame frills down its back and round its head. */
export function salamanderModel(): Group {
  const model = new Group();
  const skin = SALAMANDER_SKIN;
  const flame = SALAMANDER_FLAME;
  model.add(
    at(sized(shinyPart(lump(0.14), skin, 0.25, 30), 0.9, 0.55, 1.7), 0, 0.12, 0),
    at(sized(part(lump(0.12), SALAMANDER_BELLY), 0.8, 0.35, 1.5), 0, 0.08, 0.02),
    at(sized(shinyPart(lump(0.09), skin, 0.25, 30), 1, 0.6, 1.35), 0, 0.13, 0.29),
    at(shinyPart(lump(0.024), 0xfff2a0, 1), -0.05, 0.18, 0.34),
    at(shinyPart(lump(0.024), 0xfff2a0, 1), 0.05, 0.18, 0.34),
    // The tail, sweeping off to one side.
    at(shinyPart(cone(0.07, 0.42, 5), skin, 0.25, 30), 0.06, 0.09, -0.4, -Math.PI / 2, 0, 0.1),
  );
  // Four splayed legs.
  for (const [x, z] of [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ] as const) {
    model.add(at(part(box(0.05, 0.1, 0.05), skin), x * 0.14, 0.05, z * 0.11, 0, 0, x * 0.7));
  }
  // The flame frills: a crest of flickering points that shrink towards the tail.
  const crest: [number, number][] = [
    [0.16, 0.16],
    [0.04, 0.2],
    [-0.08, 0.17],
    [-0.2, 0.13],
    [-0.32, 0.09],
  ];
  for (const [z, h] of crest) model.add(at(shinyPart(cone(0.045, h, 4), flame, 0.9), 0, 0.17 + h / 2, z, -0.3));
  // A frill round the head, flaring out to each side.
  for (const side of [-1, 1]) {
    model.add(at(shinyPart(cone(0.035, 0.13, 4), flame, 0.9), side * 0.1, 0.19, 0.24, -0.4, 0, -side * 0.9));
    model.add(at(shinyPart(cone(0.03, 0.1, 4), flame, 0.9), side * 0.09, 0.13, 0.22, -0.6, 0, -side * 1.5));
  }
  return model;
}

const IMP_SKIN = 0xd8381a;
const IMP_DARK = 0x4a1210;
const IMP_FIRE = 0xffc040;

/** A fire imp: a small red horned imp with bat wings and a ball of fire in one hand. */
export function fireImpModel(): Group {
  const model = new Group();
  model.add(
    at(part(box(0.04, 0.1, 0.04), IMP_DARK), -0.04, 0.05, 0),
    at(part(box(0.04, 0.1, 0.04), IMP_DARK), 0.04, 0.05, 0),
    at(sized(shinyPart(lump(0.08), IMP_SKIN, 0.3, 30), 1, 1.15, 0.9), 0, 0.17, 0),
    at(shinyPart(lump(0.075), IMP_SKIN, 0.3, 30), 0, 0.29, 0.01),
    at(part(cone(0.02, 0.09, 4), IMP_DARK), -0.045, 0.37, 0, 0, 0, 0.45),
    at(part(cone(0.02, 0.09, 4), IMP_DARK), 0.045, 0.37, 0, 0, 0, -0.45),
    at(shinyPart(lump(0.018), IMP_FIRE, 1), -0.028, 0.3, 0.065),
    at(shinyPart(lump(0.018), IMP_FIRE, 1), 0.028, 0.3, 0.065),
    // Bat wings, spread behind.
    at(part(box(0.15, 0.11, 0.012), IMP_DARK), -0.11, 0.25, -0.07, 0, 0.5, 0.35),
    at(part(box(0.15, 0.11, 0.012), IMP_DARK), 0.11, 0.25, -0.07, 0, -0.5, -0.35),
    // Arms: one holds up the fire.
    at(part(box(0.03, 0.1, 0.03), IMP_SKIN), -0.09, 0.18, 0.02, 0, 0, -0.3),
    at(part(box(0.03, 0.1, 0.03), IMP_SKIN), 0.09, 0.22, 0.04, 0.3, 0, 0.6),
    at(shinyPart(lump(0.04), IMP_FIRE, 1), 0.13, 0.28, 0.06),
    at(shinyPart(cone(0.03, 0.07, 4), IMP_FIRE, 1), 0.13, 0.33, 0.06),
    // A pointed tail.
    at(part(tube(0.01, 0.015, 0.16, 4), IMP_DARK), 0, 0.1, -0.12, -1.1),
    at(part(cone(0.025, 0.04, 3), IMP_DARK), 0, 0.06, -0.2, -Math.PI / 2),
  );
  model.scale.setScalar(1.2);
  return model;
}

/** A fire imp conjurer: a bigger imp in a dark robe with a burning staff, standing in its glowing summoning circle. */
export function fireImpConjurerModel(): Group {
  const model = new Group();
  const robe = 0x4a1a3a;
  const trim = 0xd4a030;
  model.add(
    // The summoning circle that calls up more imps.
    at(shinyPart(ring(0.36, 0.015, 16), IMP_FIRE, 0.9), 0, 0.01, 0, Math.PI / 2),
    at(part(tube(0.11, 0.23, 0.4, 6), robe), 0, 0.2, 0),
    at(part(tube(0.235, 0.235, 0.03, 6), trim), 0, 0.03, 0),
    at(part(box(0.06, 0.3, 0.02), trim), 0, 0.22, 0.17, -0.25),
    at(part(tube(0.17, 0.12, 0.06, 6), robe), 0, 0.42, 0),
    at(shinyPart(lump(0.1), IMP_SKIN, 0.3, 30), 0, 0.52, 0.01),
    // Big swept horns.
    at(part(cone(0.03, 0.16, 4), IMP_DARK), -0.07, 0.62, -0.02, -0.3, 0, 0.6),
    at(part(cone(0.03, 0.16, 4), IMP_DARK), 0.07, 0.62, -0.02, -0.3, 0, -0.6),
    at(shinyPart(lump(0.022), IMP_FIRE, 1), -0.038, 0.53, 0.085),
    at(shinyPart(lump(0.022), IMP_FIRE, 1), 0.038, 0.53, 0.085),
    at(part(cone(0.035, 0.08, 4), IMP_DARK), 0, 0.44, 0.09, Math.PI),
    // Sleeves: one reaches for the staff, one is raised in a spell.
    at(part(tube(0.045, 0.035, 0.2, 5), robe), 0.15, 0.36, 0.03, 0, 0, 1.0),
    at(part(tube(0.045, 0.035, 0.2, 5), robe), -0.15, 0.45, 0.05, 0.3, 0, -0.7),
    at(shinyPart(lump(0.04), IMP_FIRE, 1), -0.22, 0.55, 0.08),
    // The burning staff.
    at(part(tube(0.016, 0.016, 0.78, 5), IMP_DARK), 0.25, 0.39, 0.04),
    at(part(cone(0.04, 0.07, 4), IMP_DARK), 0.25, 0.8, 0.04, Math.PI),
    at(shinyPart(lump(0.06), IMP_FIRE, 1), 0.25, 0.86, 0.04),
    at(shinyPart(cone(0.045, 0.12, 4), IMP_FIRE, 1), 0.25, 0.94, 0.04),
  );
  return model;
}

const HOUND_COAT = 0x221e22;
const HOUND_DARK = 0x0e0c0e;
const HOUND_EMBER = 0xff5a1a;

/** A hell hound: a big black hound with a spiky mane, ember eyes and a mouth glowing like a furnace. */
export function hellHoundModel(): Group {
  const model = new Group();
  model.add(
    at(part(box(0.26, 0.26, 0.52), HOUND_COAT), 0, 0.42, -0.04),
    at(sized(part(lump(0.18), HOUND_COAT), 1, 1.05, 1), 0, 0.46, 0.17),
    at(part(box(0.15, 0.2, 0.14), HOUND_COAT), 0, 0.58, 0.28, -0.5),
    at(part(box(0.22, 0.19, 0.2), HOUND_COAT), 0, 0.66, 0.36),
    // The snout, open on a glowing mouth.
    at(part(box(0.14, 0.07, 0.18), HOUND_COAT), 0, 0.64, 0.52),
    at(shinyPart(box(0.12, 0.05, 0.16), HOUND_EMBER, 1), 0, 0.585, 0.52),
    at(part(box(0.13, 0.04, 0.15), HOUND_DARK), 0, 0.545, 0.5, 0.2),
    at(part(cone(0.012, 0.04, 3), 0xf0e6d0), -0.05, 0.6, 0.6, Math.PI),
    at(part(cone(0.012, 0.04, 3), 0xf0e6d0), 0.05, 0.6, 0.6, Math.PI),
    at(shinyPart(lump(0.028), HOUND_EMBER, 1), -0.065, 0.7, 0.46),
    at(shinyPart(lump(0.028), HOUND_EMBER, 1), 0.065, 0.7, 0.46),
    at(part(cone(0.045, 0.14, 4), HOUND_DARK), -0.07, 0.8, 0.32, -0.3),
    at(part(cone(0.045, 0.14, 4), HOUND_DARK), 0.07, 0.8, 0.32, -0.3),
    at(part(cone(0.05, 0.34, 4), HOUND_DARK), 0, 0.54, -0.4, -Math.PI / 2 - 0.7),
  );
  for (const [x, z] of [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ] as const) {
    model.add(at(part(box(0.08, 0.32, 0.08), HOUND_DARK), x * 0.1, 0.16, z * 0.18 + (z > 0 ? 0.04 : -0.05)));
  }
  // A spiky mane down the neck and back.
  for (let i = 0; i < 5; i += 1) {
    model.add(at(part(cone(0.04, 0.12, 4), HOUND_DARK), 0, 0.6 - i * 0.015, 0.22 - i * 0.12, -0.5));
  }
  return model;
}

export const GIANT_SKIN = 0x8f8d86;
export const GIANT_CLOTH = 0x5a5148;
export const GIANT_HAIR = 0x4c4844;
export const GIANT_BOULDER = 0x77736b;

/** A stone giant: a grey giant about two squares' worth of prospector tall, with a boulder on its shoulder. */
export function stoneGiantModel(): Group {
  const model = new Group();
  model.add(
    at(part(box(0.18, 0.5, 0.2), GIANT_SKIN), -0.14, 0.25, 0),
    at(part(box(0.18, 0.5, 0.2), GIANT_SKIN), 0.14, 0.25, 0),
    at(part(box(0.2, 0.08, 0.26), GIANT_HAIR), -0.14, 0.04, 0.03),
    at(part(box(0.2, 0.08, 0.26), GIANT_HAIR), 0.14, 0.04, 0.03),
    at(part(tube(0.3, 0.34, 0.26, 6), GIANT_CLOTH), 0, 0.6, 0),
    at(part(tube(0.31, 0.27, 0.44, 6), GIANT_SKIN), 0, 0.92, 0),
    at(part(tube(0.34, 0.34, 0.05, 6), GIANT_HAIR), 0, 0.72, 0),
    // The head: heavy brow, small eyes, a square beard.
    at(part(box(0.24, 0.24, 0.24), GIANT_SKIN), 0, 1.24, 0.02),
    at(part(box(0.26, 0.05, 0.06), GIANT_HAIR), 0, 1.3, 0.13),
    at(part(lump(0.02), 0x1a1614), -0.06, 1.26, 0.15),
    at(part(lump(0.02), 0x1a1614), 0.06, 1.26, 0.15),
    at(part(box(0.2, 0.16, 0.08), GIANT_HAIR), 0, 1.11, 0.13),
    at(part(box(0.26, 0.06, 0.26), GIANT_HAIR), 0, 1.38, 0),
    // The left arm hangs; the right reaches up to steady the boulder.
    at(part(box(0.15, 0.46, 0.15), GIANT_SKIN), -0.37, 0.86, 0.02, 0, 0, -0.12),
    at(part(box(0.18, 0.16, 0.18), GIANT_SKIN), -0.4, 0.6, 0.04),
    at(part(box(0.15, 0.34, 0.15), GIANT_SKIN), 0.4, 1.1, 0.04, 0, 0, -0.35),
    at(sized(part(lump(0.2), GIANT_BOULDER), 1.1, 0.95, 1), 0.3, 1.27, -0.04),
  );
  return model;
}

const GOLEM_IRON = 0x55595e;
const GOLEM_DARK = 0x323538;
const GOLEM_RIVET = 0x9aa0a6;
const GOLEM_FURNACE = 0xff6a1a;

/** An iron golem: a heavy riveted iron figure with a furnace glowing in its chest and a smoking stack on its back. */
export function ironGolemModel(): Group {
  const model = new Group();
  model.add(
    at(part(box(0.2, 0.42, 0.22), GOLEM_IRON), -0.15, 0.21, 0),
    at(part(box(0.2, 0.42, 0.22), GOLEM_IRON), 0.15, 0.21, 0),
    at(part(box(0.24, 0.07, 0.3), GOLEM_DARK), -0.15, 0.035, 0.03),
    at(part(box(0.24, 0.07, 0.3), GOLEM_DARK), 0.15, 0.035, 0.03),
    at(part(box(0.48, 0.14, 0.3), GOLEM_DARK), 0, 0.48, 0),
    at(part(box(0.6, 0.46, 0.4), GOLEM_IRON), 0, 0.78, 0),
    // The furnace door in the chest, behind bars.
    at(shinyPart(box(0.28, 0.2, 0.02), GOLEM_FURNACE, 1), 0, 0.78, 0.2),
    at(part(box(0.32, 0.03, 0.04), GOLEM_DARK), 0, 0.89, 0.205),
    at(part(box(0.32, 0.03, 0.04), GOLEM_DARK), 0, 0.67, 0.205),
    at(part(box(0.025, 0.2, 0.03), GOLEM_DARK), -0.07, 0.78, 0.215),
    at(part(box(0.025, 0.2, 0.03), GOLEM_DARK), 0.07, 0.78, 0.215),
    // Shoulders, arms and great fists.
    at(part(box(0.22, 0.2, 0.26), GOLEM_DARK), -0.38, 0.96, 0),
    at(part(box(0.22, 0.2, 0.26), GOLEM_DARK), 0.38, 0.96, 0),
    at(part(box(0.16, 0.42, 0.18), GOLEM_IRON), -0.41, 0.68, 0.02),
    at(part(box(0.16, 0.42, 0.18), GOLEM_IRON), 0.41, 0.68, 0.02),
    at(part(box(0.21, 0.19, 0.22), GOLEM_DARK), -0.41, 0.4, 0.04),
    at(part(box(0.21, 0.19, 0.22), GOLEM_DARK), 0.41, 0.4, 0.04),
    // A small square head with a glowing slit.
    at(part(box(0.22, 0.2, 0.22), GOLEM_IRON), 0, 1.11, 0.02),
    at(shinyPart(box(0.16, 0.035, 0.01), GOLEM_FURNACE, 1), 0, 1.13, 0.135),
    at(part(box(0.26, 0.04, 0.26), GOLEM_DARK), 0, 1.22, 0.02),
    // The stack on its back, with a glow at the top.
    at(part(tube(0.05, 0.05, 0.3, 6), GOLEM_DARK), -0.16, 1.1, -0.18),
    at(shinyPart(tube(0.04, 0.04, 0.02, 6), GOLEM_FURNACE, 1), -0.16, 1.255, -0.18),
  );
  // Rivets round the chest plate and on the shoulders.
  for (const x of [-0.26, -0.13, 0.13, 0.26]) {
    for (const y of [0.59, 0.97]) model.add(at(shinyPart(lump(0.022), GOLEM_RIVET, 0, 60), x, y, 0.205));
  }
  for (const x of [-0.38, 0.38]) {
    for (const z of [-0.07, 0.07]) model.add(at(shinyPart(lump(0.022), GOLEM_RIVET, 0, 60), x, 1.065, z));
  }
  return model;
}

export const DRAGON_SCALE = 0xb02a20;
export const DRAGON_BELLY = 0xe8b060;
export const DRAGON_WING = 0x6e1a16;
const DRAGON_HORN = 0xeee2c4;

/** A young dragon: four legs, a long tail, a horned head held up on its neck and wings folded on its back. About 1.4 squares long. */
export function youngDragonModel(): Group {
  const model = new Group();
  model.add(
    at(sized(part(lump(0.22), DRAGON_SCALE), 1, 0.85, 1.5), 0, 0.34, 0),
    at(sized(part(lump(0.18), DRAGON_BELLY), 0.95, 0.7, 1.4), 0, 0.27, 0.04),
    at(part(tube(0.075, 0.11, 0.32, 6), DRAGON_SCALE), 0, 0.5, 0.32, 0.7),
    at(part(box(0.17, 0.13, 0.22), DRAGON_SCALE), 0, 0.63, 0.47),
    at(part(box(0.13, 0.08, 0.15), DRAGON_SCALE), 0, 0.6, 0.62),
    at(part(box(0.11, 0.03, 0.13), DRAGON_BELLY), 0, 0.555, 0.6),
    at(shinyPart(lump(0.025), 0xffe060, 0.9), -0.085, 0.66, 0.53),
    at(shinyPart(lump(0.025), 0xffe060, 0.9), 0.085, 0.66, 0.53),
    at(part(cone(0.03, 0.17, 4), DRAGON_HORN), -0.055, 0.7, 0.38, -1.0),
    at(part(cone(0.03, 0.17, 4), DRAGON_HORN), 0.055, 0.7, 0.38, -1.0),
    // The tail, in two pieces, curling a little.
    at(part(tube(0.07, 0.11, 0.34, 6), DRAGON_SCALE), 0.02, 0.24, -0.42, -1.25),
    at(part(cone(0.07, 0.38, 6), DRAGON_SCALE), 0.08, 0.12, -0.74, -1.5, 0, -0.25),
    at(part(cone(0.06, 0.08, 3), DRAGON_WING), 0.14, 0.11, -0.95, -1.5, 0, -0.25),
  );
  for (const [x, z] of [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ] as const) {
    model.add(at(part(box(0.09, 0.24, 0.1), DRAGON_SCALE), x * 0.16, 0.12, z * 0.2));
    model.add(at(part(box(0.11, 0.04, 0.13), DRAGON_HORN), x * 0.16, 0.02, z * 0.2 + 0.02));
  }
  // Folded wings: a bony top edge with the skin hanging below it.
  for (const side of [-1, 1]) {
    model.add(at(part(box(0.025, 0.2, 0.44), DRAGON_WING), side * 0.18, 0.5, -0.06, 0.35, 0, side * 0.5));
    model.add(at(part(tube(0.022, 0.03, 0.46, 4), DRAGON_SCALE), side * 0.22, 0.6, -0.05, Math.PI / 2 - 0.35, 0, 0));
    model.add(at(part(cone(0.025, 0.08, 3), DRAGON_HORN), side * 0.22, 0.68, 0.17, -0.3));
  }
  // Spines down the back.
  for (let i = 0; i < 4; i += 1) model.add(at(part(cone(0.03, 0.08, 4), DRAGON_HORN), 0, 0.53, 0.18 - i * 0.14, -0.4));
  return model;
}

const WORM_SKIN = 0x7a3a9a;
const WORM_RING = 0x58247a;
const WORM_MOUTH = 0x24081a;

/** A purple worm: a huge ringed worm rearing out of a broken hole in the floor, its round mouth lined with teeth. */
export function purpleWormModel(): Group {
  const model = new Group();
  const rubble = 0x4a4040;
  model.add(at(part(tube(0.48, 0.56, 0.05, 10), 0x1a1414), 0, 0.025, 0));
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2;
    model.add(at(part(lump(0.07 + (i % 3) * 0.02), rubble), Math.sin(a) * 0.52, 0.04, Math.cos(a) * 0.52));
  }
  // Rings that rise and bend forward.
  const rings = 6;
  for (let i = 0; i < rings; i += 1) {
    const y = 0.12 + i * 0.2;
    const z = i * i * 0.012;
    const r = 0.34 - i * 0.012;
    model.add(at(part(tube(r, r + 0.01, 0.17, 10), WORM_SKIN), 0, y, z, i * 0.05));
    model.add(at(part(tube(r + 0.03, r + 0.03, 0.05, 10), WORM_RING), 0, y + 0.1, z + 0.01, i * 0.05));
  }
  // The mouth: a lipped ring turned towards the viewer, with teeth pointing in.
  const mouth = new Group();
  mouth.add(
    at(part(tube(0.31, 0.3, 0.12, 12), WORM_RING), 0, 0, 0),
    at(part(tube(0.24, 0.24, 0.13, 12), WORM_MOUTH), 0, 0.005, 0),
  );
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    const tooth = at(part(cone(0.035, 0.12, 3), 0xf0e6d0), Math.sin(a) * 0.21, 0.1, Math.cos(a) * 0.21);
    tooth.rotation.set(Math.cos(a) * -0.9, 0, Math.sin(a) * 0.9);
    mouth.add(tooth);
  }
  mouth.position.set(0, 1.3, 0.32);
  mouth.rotation.x = 0.7;
  model.add(mouth);
  return model;
}

const ETTIN_SKIN = 0x9a7a58;
const ETTIN_PELT = 0x5a4228;
const ETTIN_HAIR = 0x2e2218;

/** An ettin: a hulking two-headed giant in a pelt, one head shaggy and one bald, dragging a great club. */
export function ettinModel(): Group {
  const model = new Group();
  model.add(
    at(part(box(0.18, 0.46, 0.2), ETTIN_SKIN), -0.15, 0.23, 0),
    at(part(box(0.18, 0.46, 0.2), ETTIN_SKIN), 0.15, 0.23, 0),
    at(part(tube(0.31, 0.36, 0.28, 6), ETTIN_PELT), 0, 0.56, 0),
    at(part(tube(0.36, 0.28, 0.42, 6), ETTIN_SKIN), 0, 0.88, 0),
    at(part(box(0.18, 0.4, 0.06), ETTIN_PELT), 0.1, 0.9, 0.2, 0, 0, -0.5),
    // Two heads on one pair of shoulders.
    at(part(lump(0.13), ETTIN_SKIN), -0.16, 1.19, 0.03),
    at(part(lump(0.13), ETTIN_SKIN), 0.16, 1.17, 0.03),
    at(part(box(0.2, 0.12, 0.2), ETTIN_HAIR), -0.16, 1.29, -0.02, 0, 0, 0.2),
    at(part(lump(0.02), 0x1a1210), -0.2, 1.21, 0.14),
    at(part(lump(0.02), 0x1a1210), -0.12, 1.21, 0.15),
    at(part(lump(0.02), 0x1a1210), 0.12, 1.19, 0.15),
    at(part(lump(0.02), 0x1a1210), 0.2, 1.19, 0.14),
    at(part(box(0.1, 0.03, 0.03), ETTIN_HAIR), 0.16, 1.11, 0.13),
    at(part(cone(0.04, 0.06, 4), ETTIN_SKIN), 0.24, 1.25, 0.03, 0, 0, -1.2),
    // Arms; the right drags the club.
    at(part(box(0.15, 0.46, 0.15), ETTIN_SKIN), -0.41, 0.86, 0.02, 0, 0, -0.18),
    at(part(lump(0.1), ETTIN_SKIN), -0.46, 0.6, 0.04),
    at(part(box(0.15, 0.46, 0.15), ETTIN_SKIN), 0.41, 0.86, 0.02, 0, 0, 0.18),
    at(part(lump(0.1), ETTIN_SKIN), 0.46, 0.6, 0.06),
    // The club hangs from the right fist, its heavy end on the floor.
    at(part(tube(0.05, 0.12, 0.62, 6), ETTIN_PELT), 0.47, 0.33, 0.2, -0.5),
  );
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    model.add(at(part(cone(0.03, 0.08, 4), ETTIN_HAIR), 0.47 + Math.sin(a) * 0.11, 0.12, 0.33 + Math.cos(a) * 0.09, Math.cos(a) * 1.3, 0, -Math.sin(a) * 1.3));
  }
  return model;
}

const JAB_SKIN = 0x4a6e5a;
const JAB_BELLY = 0xc0ae78;
const JAB_WING = 0x3a2a4a;
const JAB_EYE = 0xff8a20;

/**
 * The Jabberwock: tall on two clawed hind legs, a long neck up to a whiskered
 * fish-like head with eyes of flame and buck teeth, and ragged bat wings.
 */
export function jabberwockModel(): Group {
  const model = new Group();
  const claw = 0xe8dcc0;
  model.add(
    // Hind legs, bent, with long clawed feet.
    at(part(box(0.11, 0.3, 0.14), JAB_SKIN), -0.14, 0.4, -0.02, 0.4),
    at(part(box(0.11, 0.3, 0.14), JAB_SKIN), 0.14, 0.4, -0.02, 0.4),
    at(part(box(0.07, 0.28, 0.07), JAB_SKIN), -0.14, 0.15, -0.04, -0.35),
    at(part(box(0.07, 0.28, 0.07), JAB_SKIN), 0.14, 0.15, -0.04, -0.35),
    at(part(box(0.12, 0.04, 0.2), JAB_SKIN), -0.14, 0.02, 0.05),
    at(part(box(0.12, 0.04, 0.2), JAB_SKIN), 0.14, 0.02, 0.05),
    at(sized(part(lump(0.22), JAB_SKIN), 1, 1.15, 1.1), 0, 0.66, -0.04, 0.35),
    at(sized(part(lump(0.17), JAB_BELLY), 0.9, 1.1, 0.8), 0, 0.64, 0.07, 0.35),
    // The long neck, in three pieces leaning forward.
    at(part(tube(0.07, 0.09, 0.24, 6), JAB_SKIN), 0, 0.9, 0.12, 0.35),
    at(part(tube(0.06, 0.07, 0.24, 6), JAB_SKIN), 0, 1.1, 0.18, 0.15),
    at(part(tube(0.055, 0.06, 0.2, 6), JAB_SKIN), 0, 1.28, 0.24, 0.5),
    // The head: long and fishy, with a fin crest.
    at(part(box(0.2, 0.14, 0.3), JAB_SKIN), 0, 1.38, 0.38),
    at(part(box(0.16, 0.06, 0.26), JAB_BELLY), 0, 1.3, 0.4),
    at(sized(part(cone(0.1, 0.22, 3), JAB_WING), 0.25, 1, 1), 0, 1.5, 0.32, -0.6),
    at(shinyPart(lump(0.035), JAB_EYE, 1), -0.1, 1.42, 0.42),
    at(shinyPart(lump(0.035), JAB_EYE, 1), 0.1, 1.42, 0.42),
    at(part(box(0.035, 0.06, 0.02), claw), -0.025, 1.3, 0.535),
    at(part(box(0.035, 0.06, 0.02), claw), 0.025, 1.3, 0.535),
    // Small clawed arms held up in front.
    at(part(box(0.04, 0.16, 0.04), JAB_SKIN), -0.14, 0.76, 0.18, 0.9),
    at(part(box(0.04, 0.16, 0.04), JAB_SKIN), 0.14, 0.76, 0.18, 0.9),
    at(part(cone(0.03, 0.06, 3), claw), -0.14, 0.72, 0.28, 1.8),
    at(part(cone(0.03, 0.06, 3), claw), 0.14, 0.72, 0.28, 1.8),
    // A long tail running back along the floor.
    at(part(tube(0.05, 0.1, 0.4, 6), JAB_SKIN), 0, 0.32, -0.34, -0.9),
    at(part(cone(0.05, 0.36, 5), JAB_SKIN), 0.04, 0.1, -0.64, -1.45, 0, -0.15),
  );
  // Whiskers drooping from each side of the snout.
  for (const side of [-1, 1]) {
    model.add(at(part(tube(0.006, 0.01, 0.26, 3), claw), side * 0.16, 1.3, 0.5, 0.2, 0, side * 1.15));
    model.add(at(part(tube(0.006, 0.01, 0.22, 3), claw), side * 0.14, 1.25, 0.48, 0.5, 0, side * 0.7));
  }
  // Ragged bat wings, raised: an arm bone with three scalloped panels of skin below.
  for (const side of [-1, 1]) {
    const wing = new Group();
    wing.add(at(part(tube(0.02, 0.03, 0.62, 4), JAB_SKIN), side * 0.3, 0, 0, 0, 0, -side * Math.PI / 2));
    for (let i = 0; i < 3; i += 1) {
      const x = side * (0.12 + i * 0.18);
      const h = 0.5 - i * 0.1;
      wing.add(at(sized(part(cone(0.12, h, 3), JAB_WING), 1.5, 1, 0.2), x, -h / 2 + 0.02, 0, Math.PI));
    }
    wing.add(at(part(cone(0.02, 0.08, 3), claw), side * 0.62, 0.02, 0, 0, 0, -side * Math.PI / 2));
    wing.position.set(side * 0.12, 1.02, -0.16);
    wing.rotation.set(0, side * -0.35, side * 0.45);
    model.add(wing);
  }
  return model;
}

// ---------------------------------------------------------------- the Maze

/** A minotaur: a huge bull-headed brute with spreading horns, a ring through its nose and a great double-bladed axe. */
export function minotaurModel(): Group {
  const model = new Group();
  const fur = 0x5c3a24;
  const dark = 0x2a1a10;
  const horn = 0xeee2c4;
  const steel = 0xa8aeb4;
  model.add(
    at(part(box(0.17, 0.32, 0.2), fur), -0.14, 0.38, 0, 0.15),
    at(part(box(0.17, 0.32, 0.2), fur), 0.14, 0.38, 0, 0.15),
    at(part(box(0.11, 0.24, 0.12), fur), -0.14, 0.14, -0.03, -0.2),
    at(part(box(0.11, 0.24, 0.12), fur), 0.14, 0.14, -0.03, -0.2),
    at(part(box(0.14, 0.07, 0.16), dark), -0.14, 0.035, 0),
    at(part(box(0.14, 0.07, 0.16), dark), 0.14, 0.035, 0),
    at(part(tube(0.28, 0.3, 0.16, 6), 0x7a2418), 0, 0.58, 0),
    at(part(tube(0.36, 0.25, 0.5, 6), fur), 0, 0.88, 0),
    at(part(lump(0.2), fur), 0, 1.1, -0.04),
    // The bull's head, low and forward, with a pale muzzle and a brass ring.
    at(part(box(0.24, 0.22, 0.24), fur), 0, 1.2, 0.1),
    at(part(box(0.18, 0.13, 0.13), 0xb08a68), 0, 1.13, 0.25),
    at(shinyPart(ring(0.035, 0.008, 8), 0xd4a830, 0.2), 0, 1.07, 0.32),
    at(shinyPart(lump(0.024), 0xff3a1a, 0.8), -0.08, 1.25, 0.22),
    at(shinyPart(lump(0.024), 0xff3a1a, 0.8), 0.08, 1.25, 0.22),
    at(part(box(0.08, 0.04, 0.05), fur), -0.15, 1.24, 0.08, 0, 0, 0.4),
    at(part(box(0.08, 0.04, 0.05), fur), 0.15, 1.24, 0.08, 0, 0, -0.4),
    at(part(cone(0.045, 0.22, 5), horn), -0.2, 1.33, 0.1, 0, 0, 1.1),
    at(part(cone(0.035, 0.16, 5), horn), -0.33, 1.44, 0.1, 0, 0, 0.1),
    at(part(cone(0.045, 0.22, 5), horn), 0.2, 1.33, 0.1, 0, 0, -1.1),
    at(part(cone(0.035, 0.16, 5), horn), 0.33, 1.44, 0.1, 0, 0, -0.1),
    // Arms.
    at(part(box(0.15, 0.44, 0.15), fur), -0.4, 0.85, 0.04, 0.2, 0, -0.15),
    at(part(lump(0.09), fur), -0.44, 0.62, 0.1),
    at(part(box(0.15, 0.4, 0.15), fur), 0.4, 0.88, 0.08, 0.6, 0, 0.15),
    at(part(lump(0.09), fur), 0.43, 0.72, 0.22),
  );
  // The great axe, held across the body with its blades high on the left.
  const axe = new Group();
  axe.add(
    at(part(tube(0.025, 0.025, 1.25, 5), 0x6a4a2a), 0, 0, 0),
    at(part(box(0.06, 0.1, 0.06), dark), 0, 0.5, 0),
    at(sized(shinyPart(cone(0.17, 0.3, 4), steel, 0, 90), 1, 1, 0.2), 0.15, 0.5, 0, 0, 0, Math.PI / 2),
    at(sized(shinyPart(cone(0.17, 0.3, 4), steel, 0, 90), 1, 1, 0.2), -0.15, 0.5, 0, 0, 0, -Math.PI / 2),
    at(part(cone(0.03, 0.12, 4), steel), 0, 0.66, 0),
  );
  axe.position.set(0.47, 0.72, 0.22);
  axe.rotation.set(0.15, Math.PI / 2, -0.2);
  model.add(axe);
  return model;
}

/** A wumpus: a squat, shaggy mustard beast with a wide toothy grin, little eyes and pink suckered feet. */
export function wumpusModel(): Group {
  const model = new Group();
  const fur = 0x9a8a3a;
  const dark = 0x5a4a1c;
  const sucker = 0xd88aa0;
  model.add(
    at(sized(part(lump(0.3), fur), 1.15, 0.8, 1), 0, 0.33, 0),
    at(part(box(0.3, 0.07, 0.1), 0x3a1018), 0, 0.27, 0.28, -0.2),
    at(shinyPart(lump(0.035), 0xf8f0a0, 0.6), -0.1, 0.46, 0.25),
    at(shinyPart(lump(0.035), 0xf8f0a0, 0.6), 0.1, 0.46, 0.25),
    at(part(lump(0.012), 0x100808), -0.1, 0.46, 0.285),
    at(part(lump(0.012), 0x100808), 0.1, 0.46, 0.285),
  );
  for (let i = 0; i < 6; i += 1) {
    model.add(at(part(cone(0.02, 0.05, 3), 0xf0e6d0), -0.125 + i * 0.05, 0.3, 0.31, Math.PI + 0.3));
  }
  // Shaggy tufts all over.
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2 + 0.2;
    const up = i % 2 === 0 ? 0.55 : 0.2;
    const x = Math.sin(a) * 0.3;
    const z = Math.cos(a) * 0.25;
    if (z > 0.15 && Math.abs(x) < 0.2) continue;
    model.add(at(part(cone(0.06, 0.16, 4), i % 3 === 0 ? dark : fur), x, 0.4 + up * 0.2, z, Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9));
  }
  for (let i = 0; i < 4; i += 1) {
    model.add(at(part(cone(0.06, 0.16, 4), dark), -0.15 + i * 0.1, 0.6, -0.04 - (i % 2) * 0.08, -0.3, 0, 0.3 - i * 0.2));
  }
  // Four stubby legs on broad feet ringed with suckers.
  for (const [x, z] of [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ] as const) {
    model.add(at(part(tube(0.07, 0.08, 0.14, 6), fur), x * 0.2, 0.08, z * 0.15));
    model.add(at(part(tube(0.11, 0.11, 0.03, 8), sucker), x * 0.2, 0.015, z * 0.15 + 0.02));
    for (let s = 0; s < 3; s += 1) {
      model.add(at(part(tube(0.025, 0.025, 0.02, 6), 0xa85a72), x * 0.2 - 0.06 + s * 0.06, 0.035, z * 0.15 + 0.11));
    }
  }
  return model;
}

// ---------------------------------------------------------------- the Temple guardians

const GEM_BODY = 0x8a52e0;
const GEM_PALE = 0x7adcea;
const GEM_HEART = 0xff2a50;

/**
 * The gem golem: a towering guardian built of rough cut crystals, violet and
 * pale blue, with a glowing ruby heart and a great gem held out before it.
 */
export function gemGolemModel(): Group {
  const model = new Group();
  const rock = 0x4a4258;
  model.add(
    // Legs: crystal columns on rough rock feet.
    at(part(lump(0.13), rock), -0.16, 0.08, 0.02),
    at(part(lump(0.13), rock), 0.16, 0.08, 0.02),
    at(crystal(0.12, 0.6, GEM_BODY, 0.2), -0.16, 0.36, 0, 0, 0, 0.08),
    at(crystal(0.12, 0.6, GEM_BODY, 0.2), 0.16, 0.36, 0, 0, 0, -0.08),
    // A body of clustered crystals with a ruby heart.
    at(part(lump(0.22), rock), 0, 0.66, -0.02),
    at(crystal(0.26, 0.7, GEM_BODY, 0.2), 0, 0.92, -0.02, 0, 0.4, 0),
    at(crystal(0.1, 0.3, GEM_PALE, 0.3), -0.2, 0.98, 0.1, 0.3, 0, 0.4),
    at(crystal(0.1, 0.3, GEM_PALE, 0.3), 0.2, 0.98, 0.1, 0.3, 0, -0.4),
    at(crystal(0.08, 0.2, GEM_HEART, 0.8), 0, 0.92, 0.2, 0, 0.4, 0),
    // Shoulders of jutting spikes.
    at(shinyPart(cone(0.08, 0.3, 4), GEM_PALE, 0.3, 160), -0.32, 1.22, -0.04, 0, 0, 0.35),
    at(shinyPart(cone(0.06, 0.22, 4), GEM_BODY, 0.2, 160), -0.4, 1.12, -0.12, -0.3, 0, 0.8),
    at(shinyPart(cone(0.08, 0.3, 4), GEM_PALE, 0.3, 160), 0.32, 1.22, -0.04, 0, 0, -0.35),
    at(shinyPart(cone(0.06, 0.22, 4), GEM_BODY, 0.2, 160), 0.4, 1.12, -0.12, -0.3, 0, -0.8),
    // The head: a crowned crystal with two bright points for eyes.
    at(crystal(0.11, 0.3, GEM_PALE, 0.3), 0, 1.34, 0.02, 0, 0.4, 0),
    at(shinyPart(cone(0.04, 0.16, 4), GEM_BODY, 0.2, 160), -0.07, 1.44, 0, 0, 0, 0.4),
    at(shinyPart(cone(0.04, 0.16, 4), GEM_BODY, 0.2, 160), 0.07, 1.44, 0, 0, 0, -0.4),
    at(shinyPart(lump(0.02), 0xffffff, 1), -0.04, 1.35, 0.1),
    at(shinyPart(lump(0.02), 0xffffff, 1), 0.04, 1.35, 0.1),
    // Arms of crystal reaching forward to hold the great gem.
    at(crystal(0.08, 0.42, GEM_BODY, 0.2), -0.28, 0.9, 0.16, 0.9, 0, 0.3),
    at(crystal(0.08, 0.42, GEM_BODY, 0.2), 0.28, 0.9, 0.16, 0.9, 0, -0.3),
  );
  // The great gem: a cut stone like the ones the prospector finds, but far larger.
  const gem = new Group();
  gem.add(
    at(shinyPart(tube(0.11, 0.11, 0.015, 8), 0xff8fb0, 0.4, 220), 0, 0.09, 0),
    at(shinyPart(tube(0.11, 0.19, 0.08, 8), GEM_HEART, 0.35, 220), 0, 0.045, 0),
    at(shinyPart(cone(0.19, 0.22, 8), 0xd41850, 0.3, 220), 0, -0.11, 0, Math.PI),
  );
  gem.position.set(0, 0.76, 0.36);
  gem.rotation.x = 0.5;
  model.add(gem);
  return model;
}

const ELDER_GOLD = 0xd4a83a;
const ELDER_BRONZE = 0x9a6430;
const ELDER_HORN = 0xf2e8cc;

/**
 * The elder dragon: a huge gold and bronze dragon, head reared high, crowned
 * with swept horns and a beard of spines, wings half spread over about 1.6
 * squares. It lies curled round a scatter of the temple's gold.
 */
export function elderDragonModel(): Group {
  const model = new Group();
  const eye = 0xbff8ff;
  model.add(
    // A few coins under it.
    ...[
      [-0.35, 0.28],
      [0.4, 0.22],
      [0.3, 0.45],
      [-0.2, 0.5],
      [0.05, 0.6],
    ].map(([x, z]) => at(shinyPart(tube(0.05, 0.05, 0.015, 8), 0xf0c840, 0.2, 120), x ?? 0, 0.008, z ?? 0)),
    at(sized(shinyPart(lump(0.3), ELDER_GOLD, 0.08, 60), 1.05, 0.9, 1.45), 0, 0.4, -0.05),
    at(sized(part(lump(0.24), ELDER_BRONZE), 1, 0.75, 1.4), 0, 0.3, 0.02),
    // The neck rears up; the head looks down on whoever comes.
    at(shinyPart(tube(0.1, 0.15, 0.36, 6), ELDER_GOLD, 0.08, 60), 0, 0.68, 0.32, 0.45),
    at(shinyPart(tube(0.09, 0.1, 0.28, 6), ELDER_GOLD, 0.08, 60), 0, 0.96, 0.42, 0.1),
    at(part(box(0.13, 0.3, 0.06), ELDER_BRONZE), 0, 0.82, 0.48, 0.3),
    at(shinyPart(box(0.24, 0.17, 0.28), ELDER_GOLD, 0.08, 60), 0, 1.16, 0.52),
    at(shinyPart(box(0.18, 0.11, 0.18), ELDER_GOLD, 0.08, 60), 0, 1.12, 0.72),
    at(part(box(0.16, 0.04, 0.16), ELDER_BRONZE), 0, 1.05, 0.7),
    at(shinyPart(lump(0.03), eye, 1), -0.11, 1.2, 0.6),
    at(shinyPart(lump(0.03), eye, 1), 0.11, 1.2, 0.6),
    // A crown of swept horns.
    at(part(cone(0.04, 0.3, 5), ELDER_HORN), -0.08, 1.3, 0.38, -1.05, 0, 0.25),
    at(part(cone(0.04, 0.3, 5), ELDER_HORN), 0.08, 1.3, 0.38, -1.05, 0, -0.25),
    at(part(cone(0.03, 0.18, 4), ELDER_HORN), -0.15, 1.2, 0.42, -0.6, 0, 1.0),
    at(part(cone(0.03, 0.18, 4), ELDER_HORN), 0.15, 1.2, 0.42, -0.6, 0, -1.0),
    // A beard of spines under the jaw.
    at(part(cone(0.025, 0.12, 4), ELDER_HORN), -0.05, 0.99, 0.6, Math.PI - 0.3),
    at(part(cone(0.025, 0.12, 4), ELDER_HORN), 0.05, 0.99, 0.6, Math.PI - 0.3),
    at(part(cone(0.025, 0.1, 4), ELDER_HORN), 0, 0.98, 0.66, Math.PI - 0.3),
    // The long tail, curling round to one side.
    at(shinyPart(tube(0.1, 0.15, 0.4, 6), ELDER_GOLD, 0.08, 60), 0.08, 0.26, -0.5, -1.3, 0, -0.3),
    at(shinyPart(tube(0.06, 0.1, 0.36, 6), ELDER_GOLD, 0.08, 60), 0.32, 0.12, -0.68, -1.5, 0, -1.2),
    at(shinyPart(cone(0.06, 0.26, 5), ELDER_GOLD, 0.08, 60), 0.54, 0.1, -0.56, -1.5, 0, -2.3),
  );
  for (const [x, z] of [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ] as const) {
    model.add(at(shinyPart(box(0.13, 0.3, 0.14), ELDER_GOLD, 0.08, 60), x * 0.24, 0.15, z * 0.25));
    model.add(at(part(box(0.15, 0.05, 0.17), ELDER_HORN), x * 0.24, 0.025, z * 0.25 + 0.03));
  }
  // Wings half spread: a long bone with the bronze skin fanned beneath it.
  for (const side of [-1, 1]) {
    const wing = new Group();
    wing.add(at(shinyPart(tube(0.03, 0.045, 0.7, 5), ELDER_GOLD, 0.08, 60), side * 0.35, 0, 0, 0, 0, -side * Math.PI / 2));
    for (let i = 0; i < 4; i += 1) {
      const h = 0.55 - i * 0.08;
      wing.add(at(sized(part(cone(0.11, h, 3), ELDER_BRONZE), 1.5, 1, 0.2), side * (0.1 + i * 0.17), -h / 2 + 0.02, 0, Math.PI));
    }
    wing.add(at(part(cone(0.03, 0.1, 4), ELDER_HORN), side * 0.72, 0.02, 0, 0, 0, -side * Math.PI / 2));
    wing.position.set(side * 0.2, 0.72, -0.12);
    wing.rotation.set(0, side * 0.25, side * 0.55);
    model.add(wing);
  }
  // Spines down the back.
  for (let i = 0; i < 5; i += 1) model.add(at(part(cone(0.04, 0.12, 4), ELDER_HORN), 0, 0.67, 0.18 - i * 0.14, -0.4));
  return model;
}

/**
 * The Collector: a stooped hoarder in a long plum coat with a monocle and a
 * hooked nose, a cabinet of curios strapped to its back, a bulging sack in
 * one hand and a net in the other, out to add the Amulet to its collection.
 */
export function collectorModel(): Group {
  const model = new Group();
  const coat = 0x5a3a6a;
  const skin = 0xd0b090;
  const wood = 0x7a4a2a;
  const sack = 0xb8a070;
  const gold = 0xd4a830;
  model.add(
    at(part(box(0.08, 0.16, 0.1), 0x2a2020), -0.07, 0.08, 0.02),
    at(part(box(0.08, 0.16, 0.1), 0x2a2020), 0.07, 0.08, 0.02),
    at(part(tube(0.14, 0.22, 0.34, 6), coat), 0, 0.3, 0),
    // Bent forward at the waist.
    at(part(tube(0.17, 0.15, 0.26, 6), coat), 0, 0.55, 0.05, 0.5),
    at(part(lump(0.12), skin), 0, 0.68, 0.2),
    at(part(cone(0.035, 0.12, 4), skin), 0, 0.66, 0.34, Math.PI / 2 + 0.3),
    at(part(lump(0.015), 0x1a1010), -0.05, 0.71, 0.3),
    // The monocle, glinting over the right eye.
    at(shinyPart(ring(0.03, 0.007, 8), gold, 0.3), 0.05, 0.71, 0.31),
    at(shinyPart(tube(0.026, 0.026, 0.005, 8), 0xcfefff, 0.6), 0.05, 0.71, 0.31, Math.PI / 2),
    // A battered top hat.
    at(part(tube(0.15, 0.15, 0.02, 8), 0x2a2228), 0, 0.78, 0.18, 0.3),
    at(part(tube(0.09, 0.1, 0.14, 8), 0x2a2228), 0, 0.85, 0.16, 0.3),
  );
  // The cabinet of curios strapped to its back: little drawers with brass
  // knobs down each side, and a heap of oddments piled on top.
  const cabinet = new Group();
  cabinet.add(
    at(part(box(0.36, 0.4, 0.22), wood), 0, 0.2, 0),
    at(part(box(0.4, 0.035, 0.26), 0x5a3218), 0, 0.415, 0),
    at(part(box(0.4, 0.035, 0.26), 0x5a3218), 0, 0.0, 0),
  );
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const y = 0.08 + row * 0.12;
        const z = -0.05 + col * 0.1;
        cabinet.add(at(part(box(0.01, 0.09, 0.08), 0x9a6a3a), side * 0.182, y, z));
        cabinet.add(at(shinyPart(lump(0.012), gold, 0.2), side * 0.19, y, z));
      }
    }
  }
  cabinet.add(
    // A bell jar with a gem under it, a vase, a little globe, a clock and a stuffed bird's feather.
    at(shinyPart(tube(0.06, 0.06, 0.12, 8), 0xd8f0ff, 0.15, 160), -0.1, 0.5, 0.0),
    at(shinyPart(lump(0.06), 0xd8f0ff, 0.15, 160), -0.1, 0.56, 0.0),
    at(shinyPart(lump(0.035), 0xff4a6a, 0.5, 220), -0.1, 0.47, 0.0),
    at(part(tube(0.025, 0.045, 0.14, 6), 0x3a8a8a), 0.06, 0.5, -0.05),
    at(part(tube(0.035, 0.025, 0.03, 6), 0x3a8a8a), 0.06, 0.585, -0.05),
    at(shinyPart(lump(0.05), 0x4a7ae0, 0.2, 120), 0.12, 0.48, 0.06),
    at(shinyPart(tube(0.045, 0.045, 0.02, 10), gold, 0.2, 120), 0.0, 0.48, 0.09, Math.PI / 2),
    at(part(cone(0.02, 0.16, 3), 0x50c8a0), 0.15, 0.53, -0.06, 0, 0, -0.4),
  );
  cabinet.position.set(0, 0.42, -0.17);
  cabinet.rotation.x = -0.3;
  model.add(cabinet);
  // A grasping right arm and the bulging sack dragged in the left.
  model.add(
    at(part(box(0.06, 0.26, 0.06), coat), 0.17, 0.5, 0.2, 1.1, 0, 0.2),
    at(part(lump(0.04), skin), 0.18, 0.47, 0.34),
    at(part(box(0.06, 0.26, 0.06), coat), -0.2, 0.42, 0.06, 0, 0, -0.2),
    at(sized(part(lump(0.2), sack), 1.05, 1, 1), -0.32, 0.18, 0.12),
    at(part(tube(0.04, 0.07, 0.1, 6), sack), -0.28, 0.37, 0.1, 0, 0, 0.3),
    at(part(tube(0.05, 0.05, 0.03, 6), 0x5a3a20), -0.27, 0.33, 0.1, 0, 0, 0.3),
  );
  return model;
}
