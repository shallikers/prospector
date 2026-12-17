import { Group, IcosahedronGeometry, MeshPhongMaterial, type Mesh, type Object3D } from 'three';
import { recoloured } from './catalogue';
import { jackalModel, ratModel } from './creatures';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';

/**
 * Monsters of the Old Mine (levels 1 to 4) and Mine Town (level 5). Each
 * faces south (+z), stands on y = 0 and is centred on its square, at the
 * same scale as the prospector in creatures.ts.
 */

// ---------------------------------------------------------------- helpers

/** A rounder ball than `lump`, for eyes and blobs. */
const ball = (radius: number) => new IcosahedronGeometry(radius, 1);

/** Scale a mesh in place and return it. */
function squash<T extends Object3D>(object: T, x: number, y: number, z: number): T {
  object.scale.set(x, y, z);
  return object;
}

/** Make a shiny part see-through. */
function seeThrough(mesh: Mesh, opacity: number): Mesh {
  const material = mesh.material;
  if (material instanceof MeshPhongMaterial) {
    material.transparent = true;
    material.opacity = opacity;
    material.depthWrite = false;
  }
  return mesh;
}

/** A whole model built bigger. */
function scaled(build: () => Group, factor: number): () => Group {
  return () => {
    const model = build();
    model.scale.setScalar(factor);
    return model;
  };
}

/** Recolour, and hand back a Group-typed builder. */
function recolouredGroup(build: () => Group, swaps: readonly (readonly [number, number])[], glow = 0): () => Group {
  const make = recoloured(build, swaps, glow);
  return () => {
    const model = new Group();
    model.add(make());
    return model;
  };
}

/** A soft dark disc on the floor under something that hovers. */
function floorShadow(radius: number): Mesh {
  return seeThrough(shinyPart(tube(radius, radius, 0.004, 8), 0x000000, 0, 1), 0.3);
}

const EYE_BLACK = 0x1a1210;
const IRON = 0x8a8f96;
const WOOD = 0x8a6036;

// ---------------------------------------------------------------- rats

// The colours of ratModel in creatures.ts, for the swaps.
const RAT_FUR = 0x6e655c;
const RAT_PINK = 0xc99a8a;
const RAT_EYE = 0x2a1c1c;

/** A giant rat: the sewer rat half again as big, in a darker, dirtier brown. */
export const giantRatModel = scaled(
  recolouredGroup(ratModel, [
    [RAT_FUR, 0x4a3f36],
    [RAT_PINK, 0xb07f72],
  ]),
  1.45,
);

/** A plague rat: sickly green-grey fur, raw sores on its back and pale glinting eyes. */
export function plagueRatModel(): Group {
  const model = recolouredGroup(ratModel, [
    [RAT_FUR, 0x7d8a6a],
    [RAT_PINK, 0xa8a07a],
    [RAT_EYE, 0xd8e070],
  ])();
  const sore = 0xa83a3a;
  const pus = 0xd8d060;
  model.add(
    at(part(lump(0.03), sore), -0.05, 0.19, -0.06),
    at(part(lump(0.024), pus), -0.05, 0.215, -0.06),
    at(part(lump(0.028), sore), 0.06, 0.18, 0.04),
    at(part(lump(0.022), sore), 0.02, 0.2, -0.16),
    // Patches of mangy, missing fur.
    at(squash(part(lump(0.04), 0x5d6650), 1, 0.4, 1), 0.08, 0.15, -0.1),
  );
  model.scale.setScalar(1.1);
  return model;
}

/** A fire rat: an ember-red rat with a glowing coat and bright eyes. Fire Deep only. */
export function fireRatModel(): Group {
  const model = recolouredGroup(
    ratModel,
    [
      [RAT_FUR, 0xc23a14],
      [RAT_PINK, 0xffa040],
    ],
    0.4,
  )();
  // Hot spots along the spine and two coal-bright eyes.
  model.add(
    at(shinyPart(lump(0.035), 0xffc040, 0.9), 0, 0.2, -0.02),
    at(shinyPart(lump(0.03), 0xffc040, 0.9), 0, 0.19, -0.12),
    at(shinyPart(lump(0.016), 0xfff0a0, 1), -0.035, 0.155, 0.24),
    at(shinyPart(lump(0.016), 0xfff0a0, 1), 0.035, 0.155, 0.24),
  );
  model.scale.setScalar(1.15);
  return model;
}

// ---------------------------------------------------------------- dogs

const JACKAL_COAT = 0xb08a54;
const JACKAL_DARK = 0x7a5c36;

/** A coyote: the jackal's shape in a greyer, dustier coat, a touch bigger. */
export const coyoteModel = scaled(
  recolouredGroup(jackalModel, [
    [JACKAL_COAT, 0x9c8a6c],
    [JACKAL_DARK, 0x5e5040],
  ]),
  1.08,
);

/** A wolf: a big grey dog with a pale belly and a dark ruff. */
export function wolfModel(): Group {
  const model = recolouredGroup(jackalModel, [
    [JACKAL_COAT, 0x7b7f86],
    [JACKAL_DARK, 0x46494f],
  ])();
  // A thick ruff round the neck and a pale chest.
  model.add(
    at(squash(part(lump(0.11), 0x5a5d63), 1, 0.9, 0.8), 0, 0.4, 0.15),
    at(part(box(0.12, 0.08, 0.2), 0xb8b4aa), 0, 0.22, 0.05),
  );
  model.scale.setScalar(1.3);
  return model;
}

// ---------------------------------------------------------------- newt and grid bug

/** A newt: a tiny yellow lizard, flat to the floor, with a dark spotted back. */
export function newtModel(): Group {
  const model = new Group();
  const skin = 0xe0c030;
  const belly = 0xf0a030;
  const spot = 0x5a4a10;
  model.add(
    at(squash(part(lump(0.07), skin), 0.8, 0.5, 1.6), 0, 0.045, 0),
    at(squash(part(lump(0.05), skin), 1, 0.6, 1.2), 0, 0.05, 0.13),
    at(part(cone(0.03, 0.2, 4), skin), 0, 0.035, -0.18, -Math.PI / 2, 0, 0),
    at(part(lump(0.014), EYE_BLACK), -0.03, 0.075, 0.15),
    at(part(lump(0.014), EYE_BLACK), 0.03, 0.075, 0.15),
    at(part(lump(0.016), spot), 0, 0.075, 0.02),
    at(part(lump(0.014), spot), 0.02, 0.07, -0.06),
    at(part(lump(0.012), spot), -0.02, 0.07, 0.06),
  );
  // Four splayed legs.
  for (const [x, z, turn] of [
    [-1, 0.07, 0.5],
    [1, 0.07, -0.5],
    [-1, -0.06, -0.5],
    [1, -0.06, 0.5],
  ] as const) {
    model.add(at(part(box(0.08, 0.02, 0.025), belly), x * 0.07, 0.02, z, 0, turn, 0));
  }
  return model;
}

/** A grid bug: a boxy purple bug with legs out at right angles. It can only move in straight lines. */
export function gridBugModel(): Group {
  const model = new Group();
  const shell = 0x7a3ab8;
  const pale = 0xc890f0;
  const leg = 0x40205a;
  model.add(
    at(part(box(0.16, 0.08, 0.2), shell), 0, 0.09, -0.02),
    at(part(box(0.17, 0.02, 0.025), pale), 0, 0.135, -0.06),
    at(part(box(0.17, 0.02, 0.025), pale), 0, 0.135, 0.02),
    at(part(box(0.025, 0.02, 0.21), pale), 0, 0.137, -0.02),
    at(part(box(0.1, 0.07, 0.08), shell), 0, 0.09, 0.12),
    at(shinyPart(box(0.025, 0.025, 0.01), 0xf0f060, 0.6), -0.03, 0.1, 0.163),
    at(shinyPart(box(0.025, 0.025, 0.01), 0xf0f060, 0.6), 0.03, 0.1, 0.163),
    // Antennae, straight up and bent square forward.
    at(part(box(0.012, 0.07, 0.012), leg), -0.03, 0.16, 0.14),
    at(part(box(0.012, 0.012, 0.05), leg), -0.03, 0.19, 0.16),
    at(part(box(0.012, 0.07, 0.012), leg), 0.03, 0.16, 0.14),
    at(part(box(0.012, 0.012, 0.05), leg), 0.03, 0.19, 0.16),
  );
  // Six legs, each a square bend: out, then down.
  for (const z of [-0.09, -0.02, 0.05]) {
    for (const side of [-1, 1]) {
      model.add(
        at(part(box(0.08, 0.015, 0.015), leg), side * 0.12, 0.1, z),
        at(part(box(0.015, 0.1, 0.015), leg), side * 0.16, 0.05, z),
      );
    }
  }
  return model;
}

// ---------------------------------------------------------------- fungi

const LICHEN = 0x8a9a7a;
const LICHEN_DARK = 0x5c6a50;
const LICHEN_PALE = 0xb8c0a0;

/** A lichen: a flat grey-green fungal patch with sticky tendrils reaching out across the floor. */
export function lichenModel(): Group {
  const model = new Group();
  model.add(
    at(squash(part(lump(0.2), LICHEN), 1, 0.3, 1), 0, 0.04, 0),
    at(squash(part(lump(0.12), LICHEN_DARK), 1, 0.45, 1), -0.08, 0.07, 0.05),
    at(squash(part(lump(0.1), LICHEN_PALE), 1, 0.5, 1), 0.08, 0.07, -0.04),
    at(squash(part(lump(0.06), LICHEN), 1, 0.7, 1), 0.02, 0.1, 0.06),
  );
  // Tendrils, lying on the floor and lifting at the tip.
  const tendrils = 7;
  for (let i = 0; i < tendrils; i += 1) {
    const angle = (i / tendrils) * Math.PI * 2 + 0.3;
    const length = 0.16 + (i % 3) * 0.04;
    const arm = new Group();
    arm.add(
      at(part(tube(0.012, 0.025, length, 4), LICHEN_DARK), 0, 0.02, 0.18 + length / 2, Math.PI / 2 - 0.15),
      at(part(lump(0.022), LICHEN_PALE), 0, 0.03 + length * 0.15, 0.18 + length),
    );
    arm.rotation.y = angle;
    model.add(arm);
  }
  return model;
}

const MOULD = 0xd8c030;
const MOULD_DARK = 0xa08a20;
const MOULD_SPORE = 0xf0e890;

/** A yellow mould: a lumpy yellow growth spread over the floor, dusted with pale spores. */
export function yellowMouldModel(): Group {
  const model = new Group();
  const lumps: readonly (readonly [number, number, number, number])[] = [
    [0, 0, 0.13, MOULD],
    [-0.15, 0.06, 0.09, MOULD_DARK],
    [0.14, 0.08, 0.1, MOULD],
    [0.06, -0.15, 0.09, MOULD_DARK],
    [-0.1, -0.12, 0.08, MOULD],
    [0.17, -0.06, 0.06, MOULD_DARK],
    [-0.04, 0.17, 0.07, MOULD],
  ];
  for (const [x, z, r, colour] of lumps) {
    model.add(at(squash(part(lump(r), colour), 1, 0.75, 1), x, r * 0.55, z, 0, x * 7, 0));
  }
  model.add(at(squash(part(tube(0.27, 0.29, 0.02, 7), MOULD_DARK), 1, 1, 1), 0, 0.01, 0));
  // Spore heads on short stalks.
  for (const [x, z, h] of [
    [0.02, 0.03, 0.2],
    [-0.14, 0.07, 0.15],
    [0.15, 0.09, 0.16],
    [0.05, -0.15, 0.14],
  ] as const) {
    model.add(
      at(part(tube(0.008, 0.012, h, 4), MOULD_DARK), x, h / 2, z),
      at(part(lump(0.025), MOULD_SPORE), x, h, z),
    );
  }
  return model;
}

/** A creeping mould: the yellow mould's shape in deep mauve and blue. Mushroom Forest. */
export const creepingMouldModel = recolouredGroup(yellowMouldModel, [
  [MOULD, 0x7a5aa0],
  [MOULD_DARK, 0x3e3c80],
  [MOULD_SPORE, 0x9ad0f0],
]);

// ---------------------------------------------------------------- kobolds

interface KoboldStyle {
  readonly scale: number;
  readonly scales: number;
  readonly belly: number;
  readonly cloth: number;
  readonly chief: boolean;
}

/** A kobold: small and reptilian, with a dog's snout, little horns, a tail and a spear. */
function kobold(style: KoboldStyle): Group {
  const model = new Group();
  const { scales, belly, cloth } = style;
  model.add(
    // Bent legs.
    at(part(box(0.06, 0.12, 0.07), scales), -0.06, 0.06, 0, -0.2),
    at(part(box(0.06, 0.12, 0.07), scales), 0.06, 0.06, 0, -0.2),
    at(part(box(0.07, 0.03, 0.1), belly), -0.06, 0.015, 0.03),
    at(part(box(0.07, 0.03, 0.1), belly), 0.06, 0.015, 0.03),
    // Body, leaning forward.
    at(part(tube(0.08, 0.1, 0.18, 6), scales), 0, 0.2, 0, 0.2),
    at(part(box(0.1, 0.12, 0.04), belly), 0, 0.2, 0.08, 0.2),
    at(part(tube(0.105, 0.11, 0.05, 6), cloth), 0, 0.13, 0),
    // Head: a dog's skull with a reptile's snout.
    at(part(box(0.13, 0.1, 0.12), scales), 0, 0.33, 0.04),
    at(part(box(0.08, 0.06, 0.1), scales), 0, 0.31, 0.14),
    at(part(box(0.07, 0.025, 0.09), belly), 0, 0.28, 0.14),
    at(part(lump(0.012), EYE_BLACK), -0.025, 0.34, 0.19),
    at(part(lump(0.012), EYE_BLACK), 0.025, 0.34, 0.19),
    at(shinyPart(lump(0.02), 0xf0d040, 0.4), -0.055, 0.35, 0.09),
    at(shinyPart(lump(0.02), 0xf0d040, 0.4), 0.055, 0.35, 0.09),
    at(part(cone(0.02, 0.08, 4), 0xe8dcc0), -0.04, 0.4, 0.0, -0.6),
    at(part(cone(0.02, 0.08, 4), 0xe8dcc0), 0.04, 0.4, 0.0, -0.6),
    // Tail.
    at(part(cone(0.04, 0.24, 5), scales), 0, 0.08, -0.17, -Math.PI / 2 - 0.4),
    // Arms.
    at(part(box(0.045, 0.14, 0.045), scales), -0.12, 0.21, 0.04, -0.5, 0, -0.2),
    at(part(box(0.045, 0.14, 0.045), scales), 0.12, 0.21, 0.04, -0.5, 0, 0.2),
  );
  // A spear held upright in the right hand (the model's left, at -x).
  const spear = new Group();
  const length = style.chief ? 0.62 : 0.5;
  spear.add(
    at(part(tube(0.012, 0.012, length, 4), WOOD), 0, length / 2, 0),
    at(part(cone(0.03, 0.1, 4), style.chief ? 0xd8d0b8 : IRON), 0, length + 0.05, 0),
  );
  if (style.chief) {
    // Feathers below the head.
    spear.add(
      at(part(box(0.015, 0.08, 0.04), 0xb83a2a), 0.02, length - 0.04, 0, 0, 0, 0.3),
      at(part(box(0.015, 0.08, 0.04), 0x2a6ab8), -0.02, length - 0.04, 0, 0, 0, -0.3),
    );
  }
  spear.position.set(-0.15, 0.0, 0.1);
  spear.rotation.z = -0.08;
  model.add(spear);
  if (style.chief) {
    // A crown of bones: a band with upright points.
    model.add(at(part(tube(0.08, 0.08, 0.025, 6), 0xd8d0b8), 0, 0.395, 0.03));
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
      model.add(at(part(cone(0.014, 0.07, 4), 0xece4cc), Math.cos(a) * 0.07, 0.43, 0.03 + Math.sin(a) * 0.07));
    }
    // A cloak of hide.
    model.add(at(part(box(0.2, 0.2, 0.02), 0x6a3a28), 0, 0.2, -0.09, 0.15));
  } else {
    // A pouch of darts at the hip.
    model.add(
      at(part(box(0.05, 0.07, 0.04), 0x5a3a24), 0.1, 0.14, 0.02),
      at(part(box(0.008, 0.06, 0.008), WOOD), 0.09, 0.19, 0.02),
      at(part(box(0.008, 0.06, 0.008), WOOD), 0.11, 0.19, 0.02),
    );
  }
  model.scale.setScalar(style.scale);
  return model;
}

/** A kobold: a small rust-red reptilian dog-man with a spear and a pouch of darts. */
export const koboldModel = (): Group =>
  kobold({ scale: 1.15, scales: 0xa05a36, belly: 0xd8a070, cloth: 0x5a4030, chief: false });

/** A large kobold: bigger, in a darker green-brown hide. */
export const largeKoboldModel = (): Group =>
  kobold({ scale: 1.4, scales: 0x6a6a38, belly: 0xb0a070, cloth: 0x6a3020, chief: false });

/** A kobold chieftain: a crown of bones, a hide cloak and a long feathered bone spear. */
export const koboldChieftainModel = (): Group =>
  kobold({ scale: 1.55, scales: 0x8a3a2a, belly: 0xd09060, cloth: 0x3a2a40, chief: true });

// ---------------------------------------------------------------- floating eye and bat

/** A floating eye: a pale blue eyeball hovering above the floor, its big iris turned to you. */
export function floatingEyeModel(): Group {
  const model = new Group();
  const eye = new Group();
  eye.add(
    shinyPart(ball(0.17), 0xd8e4f0, 0.1, 60),
    at(squash(shinyPart(ball(0.1), 0x3a7ad8, 0.3), 1, 1, 0.45), 0, 0, 0.13),
    at(squash(shinyPart(ball(0.05), 0x0a0a1a, 0, 120), 1, 1, 0.5), 0, 0, 0.165),
    at(shinyPart(lump(0.018), 0xffffff, 0.8), 0.035, 0.04, 0.18),
    // Faint red veins.
    at(part(box(0.005, 0.005, 0.1), 0xc04040), -0.13, 0.06, 0.05, 0, -0.6, 0.3),
    at(part(box(0.005, 0.005, 0.1), 0xc04040), 0.12, -0.07, 0.06, 0, 0.6, -0.3),
  );
  // Tilt it up a little towards the camera.
  eye.rotation.x = -0.35;
  eye.position.y = 0.42;
  model.add(eye);
  // A short trailing nerve, and its shadow on the floor.
  model.add(
    at(part(cone(0.035, 0.14, 5), 0xa05a6a), 0, 0.22, -0.06, Math.PI + 0.3),
    at(floorShadow(0.1), 0, 0.003, 0),
  );
  return model;
}

/** A giant bat: dark leathery wings spread wide, hovering, with big ears and red eyes. */
export function giantBatModel(): Group {
  const model = new Group();
  const fur = 0x4a3a32;
  const wing = 0x2e2228;
  const bone = 0x5a4440;
  const body = new Group();
  body.add(
    squash(part(lump(0.09), fur), 0.9, 0.9, 1.2),
    at(part(lump(0.065), fur), 0, 0.03, 0.1),
    at(part(cone(0.03, 0.1, 4), fur), -0.04, 0.1, 0.09, 0, 0, 0.25),
    at(part(cone(0.03, 0.1, 4), fur), 0.04, 0.1, 0.09, 0, 0, -0.25),
    at(shinyPart(lump(0.013), 0xff3020, 0.8), -0.025, 0.05, 0.16),
    at(shinyPart(lump(0.013), 0xff3020, 0.8), 0.025, 0.05, 0.16),
    at(part(cone(0.008, 0.03, 3), 0xf0e8d8), -0.012, 0.0, 0.16, Math.PI),
    at(part(cone(0.008, 0.03, 3), 0xf0e8d8), 0.012, 0.0, 0.16, Math.PI),
    // Tucked feet.
    at(part(box(0.02, 0.06, 0.02), bone), -0.03, -0.08, -0.06),
    at(part(box(0.02, 0.06, 0.02), bone), 0.03, -0.08, -0.06),
  );
  // Each wing: a bony arm along the leading edge, and three flat webbed panels.
  for (const side of [-1, 1]) {
    const w = new Group();
    w.add(
      at(part(box(0.2, 0.025, 0.025), bone), side * 0.13, 0.04, 0.03, 0, 0, side * 0.15),
      at(part(box(0.18, 0.012, 0.16), wing), side * 0.12, 0.02, -0.05, 0, 0, side * 0.15),
      at(part(box(0.16, 0.012, 0.14), wing), side * 0.3, 0.06, -0.02, 0, side * 0.35, side * -0.1),
      at(part(box(0.15, 0.025, 0.02), bone), side * 0.3, 0.08, 0.05, 0, side * 0.35, side * -0.1),
      at(part(cone(0.05, 0.14, 3), wing), side * 0.4, 0.05, -0.1, Math.PI / 2, 0, side * 0.4),
      at(part(cone(0.04, 0.12, 3), wing), side * 0.2, 0.02, -0.16, Math.PI / 2, 0, 0),
    );
    w.rotation.z = side * 0.25;
    body.add(w);
  }
  body.position.y = 0.38;
  body.scale.setScalar(1.2);
  model.add(body, at(floorShadow(0.14), 0, 0.003, 0));
  return model;
}

// ---------------------------------------------------------------- goblins

/** A goblin: small and green with huge ears, a ragged tunic and a crude notched blade. */
export function goblinModel(): Group {
  const model = new Group();
  const skin = 0x6a9a3a;
  const rag = 0x6a5038;
  const dark = 0x3a2a20;
  model.add(
    at(part(box(0.06, 0.13, 0.07), skin), -0.055, 0.065, 0),
    at(part(box(0.06, 0.13, 0.07), skin), 0.055, 0.065, 0),
    at(part(box(0.07, 0.03, 0.1), dark), -0.055, 0.015, 0.02),
    at(part(box(0.07, 0.03, 0.1), dark), 0.055, 0.015, 0.02),
    at(part(tube(0.09, 0.12, 0.17, 5), rag), 0, 0.21, 0, 0.15),
    at(part(tube(0.125, 0.125, 0.03, 5), dark), 0, 0.15, 0),
    // Big head, sharp ears and a long nose.
    at(part(lump(0.1), skin), 0, 0.36, 0.03),
    at(part(cone(0.035, 0.16, 4), skin), -0.13, 0.39, 0.0, 0, 0, Math.PI / 2 + 0.3),
    at(part(cone(0.035, 0.16, 4), skin), 0.13, 0.39, 0.0, 0, 0, -Math.PI / 2 - 0.3),
    at(part(cone(0.025, 0.08, 4), skin), 0, 0.35, 0.14, Math.PI / 2 + 0.3),
    at(shinyPart(lump(0.02), 0xf0e040, 0.6), -0.04, 0.39, 0.1),
    at(shinyPart(lump(0.02), 0xf0e040, 0.6), 0.04, 0.39, 0.1),
    at(part(box(0.07, 0.012, 0.02), dark), 0, 0.31, 0.11),
    // Arms.
    at(part(box(0.045, 0.15, 0.045), skin), -0.13, 0.22, 0.03, -0.4, 0, -0.25),
    at(part(box(0.045, 0.15, 0.045), skin), 0.13, 0.22, 0.02, 0, 0, 0.2),
  );
  // A crude blade held out forward in the right hand.
  const blade = new Group();
  blade.add(
    at(part(box(0.03, 0.07, 0.03), dark), 0, 0, 0),
    at(part(box(0.08, 0.02, 0.03), dark), 0, 0.04, 0),
    at(part(box(0.05, 0.22, 0.012), 0x9a9890), 0, 0.16, 0),
    at(part(cone(0.025, 0.05, 4), 0x9a9890), 0.005, 0.29, 0, 0, Math.PI / 4),
    at(part(box(0.02, 0.02, 0.014), 0x5a5048), 0.025, 0.14, 0),
  );
  blade.position.set(-0.17, 0.15, 0.1);
  blade.rotation.set(0.7, 0, 0.1);
  model.add(blade);
  return model;
}

/** A hobgoblin: a bigger, burly orange-brown goblin with a round wooden shield and a club. */
export function hobgoblinModel(): Group {
  const model = new Group();
  const skin = 0xc0702e;
  const leather = 0x4a3a2e;
  const dark = 0x2a2220;
  model.add(
    at(part(box(0.08, 0.18, 0.09), leather), -0.07, 0.09, 0),
    at(part(box(0.08, 0.18, 0.09), leather), 0.07, 0.09, 0),
    at(part(box(0.09, 0.04, 0.12), dark), -0.07, 0.02, 0.02),
    at(part(box(0.09, 0.04, 0.12), dark), 0.07, 0.02, 0.02),
    at(part(tube(0.13, 0.15, 0.24, 6), leather), 0, 0.3, 0, 0.08),
    at(part(tube(0.155, 0.155, 0.04, 6), dark), 0, 0.2, 0),
    at(part(box(0.24, 0.06, 0.16), skin), 0, 0.42, 0),
    // Head: heavy brow, ears out and back, tusks.
    at(part(lump(0.11), skin), 0, 0.52, 0.03),
    at(part(box(0.16, 0.035, 0.06), 0x9a5420), 0, 0.56, 0.1),
    at(part(cone(0.035, 0.12, 4), skin), -0.12, 0.54, -0.01, 0.3, 0, Math.PI / 2 + 0.3),
    at(part(cone(0.035, 0.12, 4), skin), 0.12, 0.54, -0.01, 0.3, 0, -Math.PI / 2 - 0.3),
    at(shinyPart(lump(0.018), 0xffd040, 0.6), -0.04, 0.54, 0.12),
    at(shinyPart(lump(0.018), 0xffd040, 0.6), 0.04, 0.54, 0.12),
    at(part(cone(0.012, 0.04, 4), 0xf0e8d0), -0.03, 0.48, 0.12),
    at(part(cone(0.012, 0.04, 4), 0xf0e8d0), 0.03, 0.48, 0.12),
    at(part(box(0.06, 0.05, 0.05), 0x2a1a14), 0, 0.64, -0.02),
    // Arms.
    at(part(box(0.065, 0.2, 0.065), skin), -0.17, 0.32, 0.02, -0.3, 0, -0.15),
    at(part(box(0.065, 0.2, 0.065), skin), 0.17, 0.32, 0.04, -0.6, 0, 0.1),
  );
  // A round wooden shield on the left arm (+x), with an iron boss.
  const shield = new Group();
  shield.add(
    at(part(tube(0.14, 0.14, 0.03, 8), 0x7a5230), 0, 0, 0, Math.PI / 2),
    at(part(tube(0.145, 0.145, 0.02, 8), 0x4a4a4e), 0, 0, -0.004, Math.PI / 2),
    at(shinyPart(lump(0.04), IRON), 0, 0, 0.02),
    at(part(box(0.25, 0.02, 0.005), 0x5a3a20), 0, 0, 0.017, 0, 0, 0.6),
  );
  shield.position.set(0.2, 0.3, 0.14);
  shield.rotation.y = 0.35;
  model.add(shield);
  // A knotted club in the right hand.
  model.add(
    at(part(tube(0.04, 0.022, 0.3, 5), WOOD), -0.22, 0.3, 0.14, 0.5, 0, 0.2),
    at(part(lump(0.035), 0x6a4a2a), -0.25, 0.41, 0.2),
  );
  return model;
}

// ---------------------------------------------------------------- gnomes

interface GnomeStyle {
  readonly hat: number;
  readonly coat: number;
  readonly lord: boolean;
}

/** A gnome miner: short and round, with a pointed hat, a big white beard, a lantern and a little pick. */
function gnome(style: GnomeStyle): Group {
  const model = new Group();
  const skin = 0xe8b48c;
  const beard = 0xf0ece0;
  const boots = 0x4a3020;
  model.add(
    at(part(box(0.07, 0.08, 0.1), boots), -0.05, 0.04, 0.02),
    at(part(box(0.07, 0.08, 0.1), boots), 0.05, 0.04, 0.02),
    at(part(tube(0.1, 0.14, 0.16, 7), style.coat), 0, 0.15, 0),
    at(part(tube(0.141, 0.141, 0.03, 7), 0x5a3a20), 0, 0.11, 0),
    at(shinyPart(box(0.04, 0.03, 0.01), 0xd8b040), 0, 0.11, 0.14),
    // Head, round nose, rosy cheeks and a long beard to the belt.
    at(part(lump(0.095), skin), 0, 0.29, 0.01),
    at(part(lump(0.035), 0xe08a70), 0, 0.29, 0.1),
    at(part(lump(0.014), EYE_BLACK), -0.035, 0.32, 0.085),
    at(part(lump(0.014), EYE_BLACK), 0.035, 0.32, 0.085),
    at(part(cone(0.09, 0.2, 6), beard), 0, 0.18, 0.08, Math.PI + 0.35),
    at(squash(part(lump(0.07), beard), 1.3, 0.6, 0.8), 0, 0.26, 0.07),
    // Arms.
    at(part(box(0.05, 0.12, 0.05), style.coat), -0.13, 0.18, 0.02, 0, 0, -0.35),
    at(part(box(0.05, 0.12, 0.05), style.coat), 0.13, 0.18, 0.04, -0.5, 0, 0.3),
  );
  // The pointed hat, flopping back a little.
  const hat = new Group();
  hat.add(
    at(part(tube(0.115, 0.115, 0.03, 7), style.hat), 0, 0, 0),
    at(part(cone(0.105, 0.26, 7), style.hat), 0, 0.13, -0.02, -0.18),
  );
  if (style.lord) {
    hat.add(
      at(shinyPart(tube(0.118, 0.118, 0.035, 7), 0xd8b040, 0.1), 0, 0.03, 0),
      at(shinyPart(new IcosahedronGeometry(0.035, 0), 0xd02040, 0.5, 120), 0, 0.05, 0.11),
      at(shinyPart(lump(0.03), 0xd8b040, 0.2), 0, 0.27, -0.07),
    );
  }
  hat.position.set(0, 0.36, 0.0);
  model.add(hat);
  // A lantern, hanging from the right hand.
  const lantern = new Group();
  lantern.add(
    at(part(box(0.07, 0.015, 0.07), 0x2a2420), 0, 0.045, 0),
    at(part(box(0.07, 0.015, 0.07), 0x2a2420), 0, -0.045, 0),
    at(shinyPart(box(0.05, 0.075, 0.05), 0xffd27a, 1.0), 0, 0, 0),
    at(part(box(0.01, 0.04, 0.01), 0x2a2420), 0, 0.07, 0),
  );
  lantern.position.set(-0.17, 0.08, 0.04);
  model.add(lantern);
  // A little pick, held up in the left hand.
  const pick = new Group();
  pick.add(
    at(part(box(0.022, 0.26, 0.022), WOOD), 0, 0.13, 0),
    at(part(cone(0.02, 0.09, 4), IRON), 0.05, 0.25, 0, 0, 0, -Math.PI / 2 - 0.15),
    at(part(cone(0.02, 0.09, 4), IRON), -0.05, 0.25, 0, 0, 0, Math.PI / 2 + 0.15),
  );
  pick.position.set(0.17, 0.12, 0.08);
  pick.rotation.z = -0.25;
  model.add(pick);
  if (style.lord) {
    // A short cape.
    model.add(at(part(box(0.22, 0.18, 0.02), 0x6a2a6a), 0, 0.17, -0.13, 0.12));
  }
  return model;
}

/** A gnome: a little bearded miner in a red pointed hat, with a lantern and a pick. Neutral until annoyed. */
export const gnomeModel = (): Group => gnome({ hat: 0xc0402a, coat: 0x4a6a8a, lord: false });

/** A gnome lord: the gnome in a tall blue hat with a gold band and a ruby, and a purple cape. */
export const gnomeLordModel = (): Group => {
  const model = gnome({ hat: 0x2a4aa0, coat: 0x6a4a8a, lord: true });
  model.scale.setScalar(1.1);
  return model;
};

// ---------------------------------------------------------------- leprechaun and homunculus

/** A leprechaun: a small, sly fellow in green, crouched and ready to run, with a stolen sack of gems. */
export function leprechaunModel(): Group {
  const model = new Group();
  const coat = 0x2a8a3a;
  const skin = 0xe8b48c;
  const hair = 0xc05a20;
  const boot = 0x2a2018;
  model.add(
    at(part(box(0.055, 0.1, 0.06), coat), -0.05, 0.05, 0.02, 0.3),
    at(part(box(0.055, 0.1, 0.06), coat), 0.05, 0.05, -0.02, -0.2),
    at(part(cone(0.035, 0.1, 4), boot), -0.05, 0.02, 0.07, Math.PI / 2, Math.PI / 4),
    at(part(cone(0.035, 0.1, 4), boot), 0.05, 0.02, 0.03, Math.PI / 2, Math.PI / 4),
    // A hunched body, leaning in.
    at(part(tube(0.07, 0.1, 0.16, 6), coat), 0, 0.17, 0.02, 0.4),
    at(part(box(0.1, 0.025, 0.08), 0x1a1a1a), 0, 0.12, 0.03, 0.4),
    // A sharp face with a pointed chin and a grin.
    at(part(lump(0.075), skin), 0, 0.29, 0.08),
    at(part(cone(0.04, 0.07, 4), hair), 0, 0.24, 0.12, Math.PI + 0.5),
    at(part(cone(0.02, 0.06, 4), skin), 0, 0.29, 0.17, Math.PI / 2 - 0.3),
    at(part(cone(0.02, 0.07, 4), skin), -0.08, 0.31, 0.06, 0, 0, Math.PI / 2 + 0.2),
    at(part(cone(0.02, 0.07, 4), skin), 0.08, 0.31, 0.06, 0, 0, -Math.PI / 2 - 0.2),
    at(shinyPart(lump(0.014), 0x40d060, 0.6), -0.03, 0.31, 0.145),
    at(shinyPart(lump(0.014), 0x40d060, 0.6), 0.03, 0.31, 0.145),
    // A small round cap with a feather.
    at(part(tube(0.06, 0.08, 0.05, 6), coat), 0, 0.36, 0.07),
    at(part(box(0.01, 0.08, 0.03), 0xd8c040), 0.05, 0.4, 0.05, 0, 0, -0.4),
    // Arms: one reaching forward to pick a pocket.
    at(part(box(0.04, 0.12, 0.04), coat), -0.09, 0.2, 0.1, -1.1),
    at(part(lump(0.025), skin), -0.09, 0.18, 0.17),
    at(part(box(0.04, 0.12, 0.04), coat), 0.09, 0.22, 0.0, 0.2, 0, 0.6),
  );
  // The sack over the left shoulder, with gems spilling from its mouth.
  const sack = new Group();
  sack.add(
    squash(part(lump(0.09), 0x9a7a4a), 1, 1.1, 1),
    at(part(tube(0.03, 0.04, 0.04, 6), 0x7a5a30), 0, 0.1, 0),
    at(shinyPart(new IcosahedronGeometry(0.03, 0), 0xe02040, 0.4, 120), 0.02, 0.13, 0.01),
    at(shinyPart(new IcosahedronGeometry(0.025, 0), 0x30a0e0, 0.4, 120), -0.02, 0.125, 0.02),
    at(shinyPart(new IcosahedronGeometry(0.025, 0), 0x40d060, 0.4, 120), 0.0, 0.14, -0.02),
  );
  sack.position.set(0.13, 0.28, -0.08);
  sack.rotation.z = -0.3;
  model.add(sack);
  return model;
}

/** A homunculus: a small grey-green imp with leathery wings, horns and a barbed tail. Waits by doors. */
export function homunculusModel(): Group {
  const model = new Group();
  const skin = 0x6a8a6a;
  const dark = 0x3a4a3a;
  const wing = 0x5a3a4a;
  model.add(
    // Squatting legs.
    at(part(box(0.05, 0.08, 0.08), skin), -0.05, 0.04, 0.02),
    at(part(box(0.05, 0.08, 0.08), skin), 0.05, 0.04, 0.02),
    at(part(lump(0.075), skin), 0, 0.14, 0),
    at(part(lump(0.03), 0x8aa07a), 0, 0.13, 0.06),
    // A big head with horns, ears and a toothy mouth.
    at(part(lump(0.07), skin), 0, 0.26, 0.03),
    at(part(cone(0.018, 0.07, 4), dark), -0.04, 0.33, 0.01, -0.3, 0, 0.3),
    at(part(cone(0.018, 0.07, 4), dark), 0.04, 0.33, 0.01, -0.3, 0, -0.3),
    at(part(cone(0.02, 0.06, 4), skin), -0.075, 0.27, 0.01, 0, 0, Math.PI / 2 + 0.3),
    at(part(cone(0.02, 0.06, 4), skin), 0.075, 0.27, 0.01, 0, 0, -Math.PI / 2 - 0.3),
    at(shinyPart(lump(0.016), 0xffa020, 0.8), -0.025, 0.28, 0.085),
    at(shinyPart(lump(0.016), 0xffa020, 0.8), 0.025, 0.28, 0.085),
    at(part(box(0.05, 0.01, 0.02), 0x2a1a1a), 0, 0.235, 0.09),
    // Arms resting on the knees.
    at(part(box(0.03, 0.09, 0.03), skin), -0.08, 0.12, 0.05, -0.5),
    at(part(box(0.03, 0.09, 0.03), skin), 0.08, 0.12, 0.05, -0.5),
    // Tail, curling round, barbed.
    at(part(tube(0.008, 0.02, 0.18, 4), dark), 0.04, 0.04, -0.12, Math.PI / 2 - 0.2, 0, 0.5),
    at(part(cone(0.025, 0.05, 3), dark), 0.1, 0.03, -0.2, -Math.PI / 2, 0, 0),
  );
  // Wings, half spread behind the shoulders.
  for (const side of [-1, 1]) {
    const w = new Group();
    w.add(
      at(part(box(0.015, 0.015, 0.015), dark), 0, 0, 0),
      at(part(box(0.14, 0.012, 0.012), dark), side * 0.07, 0.04, 0, 0, 0, side * 0.5),
      at(part(cone(0.07, 0.14, 3), wing), side * 0.08, 0.0, 0, 0, Math.PI / 2, side * 2.6),
    );
    w.position.set(side * 0.04, 0.2, -0.07);
    w.rotation.y = side * -0.3;
    model.add(w);
  }
  return model;
}

// ---------------------------------------------------------------- acid blob

/** An acid blob: a wobbling see-through green blob with a dark core and bubbles, sitting in its own puddle. */
export function acidBlobModel(): Group {
  const model = new Group();
  const acid = 0x60d040;
  model.add(
    at(squash(part(ball(0.07), 0x2a6a1a), 1, 0.8, 1), 0.02, 0.1, -0.01),
    at(shinyPart(lump(0.025), 0xd0ff80, 0.6), -0.06, 0.16, 0.05),
    at(shinyPart(lump(0.018), 0xd0ff80, 0.6), 0.07, 0.19, 0.02),
    at(shinyPart(lump(0.015), 0xd0ff80, 0.6), -0.02, 0.06, 0.1),
    at(squash(seeThrough(shinyPart(ball(0.19), acid, 0.25, 120), 0.6), 1.05, 0.7, 1), 0, 0.12, 0),
    at(squash(seeThrough(shinyPart(ball(0.08), acid, 0.25, 120), 0.6), 1, 0.85, 1), 0.03, 0.26, 0.02),
    at(seeThrough(shinyPart(tube(0.27, 0.27, 0.008, 9), 0x80e050, 0.3), 0.55), 0, 0.004, 0.02),
    // Drips round the rim.
    at(seeThrough(shinyPart(lump(0.04), acid, 0.25), 0.6), 0.2, 0.025, 0.08),
    at(seeThrough(shinyPart(lump(0.03), acid, 0.25), 0.6), -0.18, 0.02, -0.12),
  );
  return model;
}

// ---------------------------------------------------------------- orcs

interface OrcStyle {
  readonly captain: boolean;
}

/** A hill orc: hunched and yellow-green, in crude leather and iron plates, with a cleaver. */
function orc(style: OrcStyle): Group {
  const model = new Group();
  const skin = 0x9aa040;
  const leather = 0x5a4030;
  const plate = style.captain ? 0x6a6e74 : 0x5a5650;
  const dark = 0x2a2420;
  model.add(
    // Short bowed legs.
    at(part(box(0.09, 0.18, 0.1), leather), -0.08, 0.09, 0, 0, 0, 0.08),
    at(part(box(0.09, 0.18, 0.1), leather), 0.08, 0.09, 0, 0, 0, -0.08),
    at(part(box(0.1, 0.04, 0.13), dark), -0.09, 0.02, 0.02),
    at(part(box(0.1, 0.04, 0.13), dark), 0.09, 0.02, 0.02),
    // A broad, hunched body.
    at(part(tube(0.15, 0.16, 0.24, 6), leather), 0, 0.3, 0, 0.25),
    at(part(box(0.2, 0.15, 0.05), plate), 0, 0.33, 0.1, 0.25),
    at(part(tube(0.165, 0.165, 0.04, 6), dark), 0, 0.2, 0),
    // A hunched back, rising behind the head.
    at(squash(part(lump(0.15), skin), 1.15, 0.7, 0.9), 0, 0.43, -0.04),
    at(part(box(0.1, 0.05, 0.12), plate), -0.16, 0.47, 0.0, 0.2, 0, 0.4),
    at(part(box(0.1, 0.05, 0.12), plate), 0.16, 0.47, 0.0, 0.2, 0, -0.4),
    // Head thrust forward and low: heavy jaw, tusks, little red eyes.
    at(part(lump(0.1), skin), 0, 0.48, 0.12),
    at(part(box(0.14, 0.06, 0.08), skin), 0, 0.43, 0.17),
    at(part(cone(0.014, 0.05, 4), 0xf0e8d0), -0.045, 0.48, 0.21),
    at(part(cone(0.014, 0.05, 4), 0xf0e8d0), 0.045, 0.48, 0.21),
    at(part(box(0.15, 0.03, 0.05), 0x6a7030), 0, 0.52, 0.19),
    at(shinyPart(lump(0.016), 0xff3020, 0.7), -0.035, 0.5, 0.21),
    at(shinyPart(lump(0.016), 0xff3020, 0.7), 0.035, 0.5, 0.21),
    at(part(cone(0.03, 0.08, 4), skin), -0.1, 0.51, 0.1, 0, 0, Math.PI / 2),
    at(part(cone(0.03, 0.08, 4), skin), 0.1, 0.51, 0.1, 0, 0, -Math.PI / 2),
    // Long arms.
    at(part(box(0.075, 0.24, 0.075), skin), -0.2, 0.32, 0.06, -0.3, 0, -0.1),
    at(part(box(0.075, 0.24, 0.075), skin), 0.2, 0.32, 0.06, -0.3, 0, 0.1),
  );
  if (style.captain) {
    // An iron helmet with a nasal guard and horns.
    model.add(
      at(shinyPart(tube(0.08, 0.11, 0.08, 7), plate, 0, 40), 0, 0.57, 0.11),
      at(shinyPart(cone(0.08, 0.06, 7), plate, 0, 40), 0, 0.64, 0.11),
      at(shinyPart(box(0.025, 0.07, 0.02), plate, 0, 40), 0, 0.51, 0.22),
      at(part(cone(0.025, 0.12, 5), 0xe8dcc0), -0.12, 0.62, 0.1, 0, 0, 0.9),
      at(part(cone(0.025, 0.12, 5), 0xe8dcc0), 0.12, 0.62, 0.1, 0, 0, -0.9),
    );
    // A big axe in the right hand.
    const axe = new Group();
    axe.add(
      at(part(tube(0.018, 0.018, 0.7, 5), WOOD), 0, 0.35, 0),
      at(shinyPart(box(0.02, 0.2, 0.16), IRON, 0, 50), 0, 0.62, 0.09),
      at(shinyPart(box(0.02, 0.08, 0.08), IRON, 0, 50), 0, 0.62, -0.05),
      at(part(cone(0.02, 0.06, 4), IRON), 0, 0.72, 0),
    );
    axe.position.set(-0.27, 0.0, 0.12);
    axe.rotation.set(0, 0, 0.05);
    model.add(axe);
    // A ragged red banner on a pole on the back.
    const banner = new Group();
    banner.add(
      at(part(tube(0.012, 0.012, 0.8, 4), dark), 0, 0.4, 0),
      at(part(box(0.2, 0.02, 0.02), dark), 0.08, 0.78, 0),
      at(part(box(0.18, 0.24, 0.01), 0xa02020), 0.09, 0.64, 0),
      at(part(cone(0.045, 0.08, 3), 0xa02020), 0.05, 0.49, 0, Math.PI),
      at(part(cone(0.045, 0.08, 3), 0xa02020), 0.135, 0.49, 0, Math.PI),
      at(part(lump(0.035), 0xe8dcc0), 0.09, 0.66, 0.012),
    );
    banner.position.set(0.1, 0.2, -0.16);
    model.add(banner);
  } else {
    // A cleaver in the right hand.
    const cleaver = new Group();
    cleaver.add(
      at(part(box(0.03, 0.1, 0.03), dark), 0, 0, 0),
      at(shinyPart(box(0.015, 0.2, 0.11), IRON, 0, 40), 0, 0.14, 0.035),
      at(part(box(0.016, 0.03, 0.03), 0x5a3020), 0, 0.17, 0.07),
    );
    cleaver.position.set(-0.23, 0.18, 0.12);
    cleaver.rotation.set(0.5, 0, 0.05);
    model.add(cleaver);
    // A scruffy topknot.
    model.add(at(part(cone(0.04, 0.08, 4), dark), 0, 0.6, 0.07, -0.4));
  }
  return model;
}

/** A hill orc: hunched, yellow-green, tusked, in crude armour with a heavy cleaver. */
export const hillOrcModel = (): Group => orc({ captain: false });

/** An orc captain: a bigger hill orc with a horned iron helmet, a great axe and a war banner. */
export const orcCaptainModel = (): Group => {
  const model = orc({ captain: true });
  model.scale.setScalar(1.25);
  return model;
};
