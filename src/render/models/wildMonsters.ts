import { CatmullRomCurve3, Group, Mesh, MeshPhongMaterial, TorusGeometry, TubeGeometry, Vector3, type BufferGeometry } from 'three';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';

/**
 * Monsters of the Wild Deep (levels 6–9), the River Argand (level 10) and
 * the Mushroom Forest (level 11). Each faces south (+z), stands on y = 0
 * (fliers hover over a faint shadow) and is centred on its square.
 */

type P = readonly [number, number, number];
const v = (p: P): Vector3 => new Vector3(p[0], p[1], p[2]);
const SIDES = [-1, 1] as const;

/** A tube running from one point to another, thinning to `tip` at the far end. */
function limb(from: P, to: P, radius: number, colour: number, tip = radius, sides = 5): Mesh {
  const a = v(from);
  const b = v(to);
  const dir = b.clone().sub(a);
  const mesh = part(tube(tip, radius, dir.length(), sides), colour);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

/** A leg in two parts with a knuckle at the knee. */
function leg(hip: P, knee: P, foot: P, radius: number, colour: number): Mesh[] {
  return [
    limb(hip, knee, radius, colour, radius * 0.85),
    at(part(lump(radius * 1.05), colour), knee[0], knee[1], knee[2]),
    limb(knee, foot, radius * 0.85, colour, radius * 0.35),
  ];
}

/** Stretch a mesh or a geometry and return it. */
function sized<T extends Mesh | BufferGeometry>(thing: T, x: number, y: number, z: number): T {
  if (thing instanceof Mesh) thing.scale.set(x, y, z);
  else thing.scale(x, y, z);
  return thing;
}

/** Make a part see-through. */
function seeThrough<T extends Mesh>(mesh: T, opacity: number): T {
  const material = mesh.material;
  if (!Array.isArray(material)) {
    material.transparent = true;
    material.opacity = opacity;
    material.depthWrite = false;
  }
  return mesh;
}

/** A faint round shadow on the floor under something that hovers. */
function shadow(radius: number): Mesh {
  return at(seeThrough(part(tube(radius, radius, 0.004, 10), 0x000000), 0.22), 0, 0.003, 0);
}

/** A glossy part with a soft highlight: shiny, but without the white flash a full shine gives on a big flat face. */
function gloss(geometry: BufferGeometry, colour: number, highlight = 0.05, shininess = 25): Mesh {
  const mesh = shinyPart(geometry, colour, 0, shininess);
  if (mesh.material instanceof MeshPhongMaterial) mesh.material.specular.setScalar(highlight);
  return mesh;
}

/** A softly glowing cap with only a faint highlight. */
function glowCap(geometry: BufferGeometry, colour: number): Mesh {
  const mesh = shinyPart(geometry, colour, 0.25, 20);
  if (mesh.material instanceof MeshPhongMaterial) mesh.material.specular.setScalar(0.2);
  return mesh;
}

/** A smooth bent tube along a curve, for tails, bodies and tendrils. */
function bend(points: readonly P[], radius: number, colour: number, shiny = false): Mesh {
  const geometry = new TubeGeometry(new CatmullRomCurve3(points.map(v)), 14, radius, 6, false);
  return shiny ? gloss(geometry, colour) : part(geometry, colour);
}

// ---------------------------------------------------------------- the Wild Deep

const BEE_YELLOW = 0xe8b820;
const BEE_BLACK = 0x2a2218;
const QUEEN_GOLD = 0xd88a1c;
const QUEEN_DARK = 0x3a1c10;
const WING = 0xe8f4ff;

function bee(queen: boolean): Group {
  const model = new Group();
  const light = queen ? QUEEN_GOLD : BEE_YELLOW;
  const dark = queen ? QUEEN_DARK : BEE_BLACK;
  const body = new Group();
  const radii = queen ? [0.06, 0.075, 0.08, 0.075, 0.062, 0.042] : [0.06, 0.075, 0.072, 0.058, 0.038];
  const w = 0.048;
  const z0 = -0.035;
  for (let i = 0; i + 1 < radii.length; i++) {
    const front = radii[i] ?? 0.05;
    const back = radii[i + 1] ?? 0.04;
    body.add(at(part(tube(back, front, w, 8), i % 2 === 0 ? light : dark), 0, 0, z0 - (i + 0.5) * w, -Math.PI / 2));
  }
  const tail = z0 - (radii.length - 1) * w;
  body.add(
    at(part(cone(0.02, 0.07, 5), dark), 0, 0, tail - 0.03, -Math.PI / 2),
    // Fuzzy thorax and the head with its big eyes.
    at(part(lump(0.065), dark), 0, 0.01, 0.02),
    at(part(lump(0.05), light), 0, 0.0, 0.1),
    at(shinyPart(lump(0.028), 0x101014, 0, 120), -0.034, 0.012, 0.115),
    at(shinyPart(lump(0.028), 0x101014, 0, 120), 0.034, 0.012, 0.115),
    limb([-0.015, 0.04, 0.12], [-0.04, 0.1, 0.18], 0.006, dark),
    limb([0.015, 0.04, 0.12], [0.04, 0.1, 0.18], 0.006, dark),
  );
  for (const s of SIDES) {
    for (const z of [0.05, 0.02, -0.01]) {
      body.add(...leg([s * 0.03, -0.03, z], [s * 0.07, -0.06, z + 0.01], [s * 0.06, -0.13, z - 0.02], 0.009, dark));
    }
    // Two clear wings a side, raised and swept back.
    const wings = new Group();
    wings.add(
      at(seeThrough(shinyPart(sized(lump(1), 0.1, 0.006, 0.04), WING, 0.2), 0.5), s * 0.09, 0, -0.02, 0, s * 0.1),
      at(seeThrough(shinyPart(sized(lump(1), 0.07, 0.006, 0.03), WING, 0.2), 0.5), s * 0.07, -0.01, -0.07, 0, s * 0.4),
    );
    wings.position.set(s * 0.02, 0.06, 0.01);
    wings.rotation.set(0, s * 0.35, s * 0.45);
    body.add(wings);
  }
  if (queen) {
    body.add(at(shinyPart(tube(0.035, 0.03, 0.03, 5), 0xffd84a, 0.3), 0, 0.06, 0.1));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      body.add(at(shinyPart(cone(0.01, 0.03, 4), 0xffd84a, 0.3), Math.sin(a) * 0.03, 0.085, 0.1 + Math.cos(a) * 0.03));
    }
  }
  const k = queen ? 1.55 : 1.15;
  body.scale.setScalar(k);
  body.position.y = queen ? 0.42 : 0.34;
  body.rotation.x = -0.15;
  model.add(body, shadow(queen ? 0.16 : 0.1));
  return model;
}

/** A killer bee: a small striped bee hovering on blurred wings, stinger first in the outline. */
export function killerBeeModel(): Group {
  return bee(false);
}

/** A queen bee: bigger, darker gold, with a longer striped body and a little gold crown. */
export function queenBeeModel(): Group {
  return bee(true);
}

/** A soldier ant: three red-brown segments on six legs, with a big head and crossed mandibles. */
export function soldierAntModel(): Group {
  const model = new Group();
  const shell = 0x8a3418;
  const dark = 0x4a1a0c;
  model.add(
    at(gloss(sized(lump(1), 0.13, 0.12, 0.18), shell), 0, 0.2, -0.24),
    at(gloss(sized(lump(1), 0.07, 0.07, 0.12), shell), 0, 0.17, -0.02),
    limb([0, 0.17, -0.08], [0, 0.18, -0.12], 0.03, dark),
    at(gloss(sized(lump(1), 0.1, 0.085, 0.1), shell), 0, 0.2, 0.16),
    at(shinyPart(lump(0.025), 0x101010, 0, 120), -0.075, 0.23, 0.19),
    at(shinyPart(lump(0.025), 0x101010, 0, 120), 0.075, 0.23, 0.19),
  );
  for (const s of SIDES) {
    // Mandibles, curving in to cross.
    model.add(
      limb([s * 0.05, 0.18, 0.24], [s * 0.07, 0.17, 0.32], 0.018, dark, 0.014),
      limb([s * 0.07, 0.17, 0.32], [s * -0.01, 0.16, 0.38], 0.014, dark, 0.004),
      // Elbowed antennae.
      limb([s * 0.04, 0.26, 0.21], [s * 0.1, 0.36, 0.22], 0.008, dark),
      limb([s * 0.1, 0.36, 0.22], [s * 0.14, 0.3, 0.34], 0.007, dark, 0.004),
    );
    for (const [z, reach] of [[0.04, 0.14], [-0.02, 0.0], [-0.07, -0.16]] as const) {
      model.add(...leg([s * 0.05, 0.16, z], [s * 0.2, 0.25, z + reach * 0.5], [s * 0.3, 0, z + reach], 0.014, dark));
    }
  }
  return model;
}

const RUST = 0xb0552a;
const RUST_DARK = 0x7a3418;
const RUST_PALE = 0xd99a5a;

/**
 * A rust monster: a low armoured beast in rust-coloured bands, like an
 * armadillo crossed with an insect, with two long feathery antennae that
 * reach forward to taste metal, and a flat paddle tail.
 */
export function rustMonsterModel(): Group {
  const model = new Group();
  const bands: readonly (readonly [number, number])[] = [
    [0.16, 0.16],
    [0.06, 0.2],
    [-0.04, 0.22],
    [-0.14, 0.21],
    [-0.24, 0.17],
  ];
  bands.forEach(([z, r], i) => {
    model.add(at(sized(part(tube(r, r, 0.11, 8), i % 2 === 0 ? RUST : RUST_DARK), 1, 1, 0.85), 0, 0.19, z, Math.PI / 2));
  });
  // Ridge knobs along the top.
  for (const [z, y] of [[0.16, 0.34], [0.06, 0.38], [-0.04, 0.4], [-0.14, 0.39], [-0.24, 0.35]] as const) {
    model.add(at(part(cone(0.03, 0.06, 4), RUST_PALE), 0, y + 0.02, z));
  }
  model.add(
    // Head, low at the front, with dark eyes.
    at(part(sized(lump(1), 0.1, 0.08, 0.1), RUST_DARK), 0, 0.15, 0.27),
    at(shinyPart(lump(0.022), 0x18100c, 0, 120), -0.055, 0.18, 0.33),
    at(shinyPart(lump(0.022), 0x18100c, 0, 120), 0.055, 0.18, 0.33),
    // Tail and paddle.
    limb([0, 0.12, -0.3], [0, 0.1, -0.44], 0.04, RUST_DARK, 0.025),
    at(part(box(0.14, 0.02, 0.08), RUST), 0, 0.1, -0.47),
  );
  for (const s of SIDES) {
    for (const z of [0.12, -0.02, -0.18]) {
      model.add(...leg([s * 0.17, 0.12, z], [s * 0.25, 0.1, z + 0.02], [s * 0.27, 0, z + 0.04], 0.025, RUST_DARK));
    }
    // Antenna: a long arched stalk with a fringe of feathery fronds.
    const base: P = [s * 0.04, 0.21, 0.32];
    const mid: P = [s * 0.12, 0.46, 0.4];
    const end: P = [s * 0.2, 0.42, 0.5];
    model.add(limb(base, mid, 0.01, RUST_PALE, 0.009), limb(mid, end, 0.009, RUST_PALE, 0.006));
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      const p: P = [mid[0] + (end[0] - mid[0]) * t, mid[1] + (end[1] - mid[1]) * t, mid[2] + (end[2] - mid[2]) * t];
      for (const f of SIDES) {
        model.add(at(part(cone(0.012, 0.07, 3), RUST_PALE), p[0] + f * 0.025, p[1] + 0.01, p[2], 0, 0, -f * 1.2));
      }
    }
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const p: P = [base[0] + (mid[0] - base[0]) * t, base[1] + (mid[1] - base[1]) * t, base[2] + (mid[2] - base[2]) * t];
      for (const f of SIDES) {
        model.add(at(part(cone(0.01, 0.055, 3), RUST_PALE), p[0], p[1], p[2] + f * 0.025, f * 1.2));
      }
    }
  }
  return model;
}

/** A nymph: a slender fey figure in a long leaf-green gown, with auburn hair, a leafy crown and a stolen hand mirror. */
export function nymphModel(): Group {
  const model = new Group();
  const gown = 0x5f9a4a;
  const bodice = 0x3f7a3a;
  const leaf = 0x8cc060;
  const skin = 0xeccbaa;
  const hair = 0xa0582a;
  model.add(
    at(part(tube(0.08, 0.17, 0.4, 7), gown), 0, 0.2, 0),
    at(part(tube(0.075, 0.07, 0.14, 6), bodice), 0, 0.46, 0),
    at(part(tube(0.025, 0.03, 0.05, 5), skin), 0, 0.55, 0),
    at(part(lump(0.085), skin), 0, 0.62, 0.01),
    at(part(lump(0.012), 0x2a4a2a), -0.03, 0.63, 0.085),
    at(part(lump(0.012), 0x2a4a2a), 0.03, 0.63, 0.085),
    // Long hair: a cap and a fall down the back.
    at(sized(part(lump(0.095), hair), 1, 0.85, 1), 0, 0.66, -0.015),
    at(part(box(0.15, 0.24, 0.06), hair), 0, 0.52, -0.07, -0.12),
    // Leaf sleeves on the shoulders.
    at(part(cone(0.04, 0.07, 4), leaf), -0.08, 0.52, 0, 0, 0, 1.2),
    at(part(cone(0.04, 0.07, 4), leaf), 0.08, 0.52, 0, 0, 0, -1.2),
    // Slim arms: the right holds a mirror up, the left hangs.
    limb([-0.09, 0.5, 0], [-0.13, 0.34, 0.03], 0.02, skin, 0.017),
    limb([0.09, 0.5, 0], [0.14, 0.42, 0.1], 0.02, skin, 0.017),
    limb([0.14, 0.42, 0.1], [0.12, 0.54, 0.14], 0.017, skin, 0.015),
    at(part(tube(0.012, 0.012, 0.07, 4), 0xc9a227), 0.12, 0.58, 0.14),
    at(shinyPart(tube(0.045, 0.045, 0.01, 8), 0xdfe8f0, 0.25, 150), 0.12, 0.64, 0.15, Math.PI / 2 - 0.3),
  );
  // Leafy crown and leaves round the hem.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    model.add(at(part(cone(0.025, 0.07, 3), i % 2 === 0 ? leaf : bodice), Math.sin(a) * 0.075, 0.71, Math.cos(a) * 0.075, Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5));
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    model.add(at(part(sized(lump(1), 0.045, 0.012, 0.03), leaf), Math.sin(a) * 0.17, 0.03, Math.cos(a) * 0.17, 0, a));
  }
  return model;
}

/**
 * A cave orc: hunched and heavy-shouldered, grey-green skin, small red eyes
 * for the dark, tusks, crude scraps of leather and iron, and a notched cleaver.
 */
export function caveOrcModel(): Group {
  const model = new Group();
  const skin = 0x6f7f5e;
  const leather = 0x4a3a2c;
  const iron = 0x6b6e72;
  const cloth = 0x3a3430;
  model.add(
    // Short bowed legs and big feet.
    limb([-0.08, 0.26, -0.02], [-0.1, 0.06, 0.02], 0.05, cloth, 0.042),
    limb([0.08, 0.26, -0.02], [0.1, 0.06, 0.02], 0.05, cloth, 0.042),
    at(part(box(0.09, 0.06, 0.14), leather), -0.1, 0.03, 0.04),
    at(part(box(0.09, 0.06, 0.14), leather), 0.1, 0.03, 0.04),
    // A barrel chest leaning forward, a belt and a hanging flap.
    at(part(sized(lump(1), 0.17, 0.17, 0.14), skin), 0, 0.42, 0.01, 0.35),
    at(part(tube(0.16, 0.15, 0.08, 7), leather), 0, 0.3, 0),
    at(part(box(0.1, 0.12, 0.02), leather), 0, 0.22, 0.13),
    // A breastplate of riveted iron, crudely tied on.
    at(part(box(0.2, 0.15, 0.04), iron), 0, 0.43, 0.13, 0.35),
    at(part(box(0.24, 0.02, 0.05), leather), 0, 0.42, 0.135, 0.35, 0, 0.5),
    // Head thrust forward between the shoulders.
    at(part(sized(lump(0.1), 1, 0.9, 1), skin), 0, 0.53, 0.14),
    at(part(box(0.14, 0.06, 0.08), skin), 0, 0.48, 0.2),
    at(part(cone(0.014, 0.05, 4), 0xe8e0c8), -0.045, 0.53, 0.23),
    at(part(cone(0.014, 0.05, 4), 0xe8e0c8), 0.045, 0.53, 0.23),
    at(part(box(0.15, 0.025, 0.04), 0x3e4a36), 0, 0.575, 0.21),
    at(shinyPart(lump(0.014), 0xff3020, 0.9), -0.035, 0.555, 0.225),
    at(shinyPart(lump(0.014), 0xff3020, 0.9), 0.035, 0.555, 0.225),
    at(part(cone(0.03, 0.09, 4), skin), -0.11, 0.56, 0.12, 0, 0, 1.2),
    at(part(cone(0.03, 0.09, 4), skin), 0.11, 0.56, 0.12, 0, 0, -1.2),
    // A spiked iron pauldron on the left shoulder.
    at(part(sized(lump(0.07), 1, 0.7, 1), iron), -0.17, 0.5, 0.02),
    at(part(cone(0.02, 0.07, 4), iron), -0.19, 0.56, 0.02),
    // Long arms.
    limb([-0.17, 0.48, 0.02], [-0.22, 0.24, 0.08], 0.045, skin, 0.04),
    limb([0.17, 0.48, 0.02], [0.22, 0.28, 0.14], 0.045, skin, 0.04),
    at(part(lump(0.045), skin), -0.22, 0.22, 0.09),
    at(part(lump(0.045), skin), 0.22, 0.26, 0.15),
    // The cleaver, held out in the right hand.
    at(part(box(0.025, 0.12, 0.025), leather), 0.22, 0.27, 0.16, 0.9),
    at(part(box(0.02, 0.1, 0.22), iron), 0.22, 0.36, 0.3, 0.9),
  );
  return model;
}

/** A giant spider: a hairy brown body on eight long, high-kneed legs, a pale mark on its back and a cluster of red eyes. */
export function giantSpiderModel(): Group {
  const model = new Group();
  const brown = 0x6a4a2c;
  const dark = 0x3a2818;
  const pale = 0xb08a52;
  model.add(
    at(part(sized(lump(1), 0.22, 0.19, 0.26), brown), 0, 0.3, -0.22),
    at(part(sized(lump(1), 0.07, 0.03, 0.12), pale), 0, 0.48, -0.2, -0.3),
    at(part(sized(lump(1), 0.13, 0.1, 0.14), dark), 0, 0.23, 0.07),
    at(part(cone(0.025, 0.08, 4), dark), -0.035, 0.15, 0.2, Math.PI),
    at(part(cone(0.025, 0.08, 4), dark), 0.035, 0.15, 0.2, Math.PI),
  );
  for (const [x, y, z, r] of [[-0.04, 0.29, 0.19, 0.022], [0.04, 0.29, 0.19, 0.022], [-0.08, 0.28, 0.16, 0.015], [0.08, 0.28, 0.16, 0.015], [-0.02, 0.31, 0.16, 0.013], [0.02, 0.31, 0.16, 0.013]] as const) {
    model.add(at(shinyPart(lump(r), 0xff2a1a, 0.8), x, y, z));
  }
  // Bristles over the abdomen.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x = Math.sin(a) * 0.19;
    const z = -0.22 + Math.cos(a) * 0.22;
    model.add(at(part(cone(0.018, 0.07, 3), dark), x, 0.36, z, Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.7));
  }
  for (const s of SIDES) {
    for (const [z, spread] of [[0.13, 0.32], [0.08, 0.12], [0.02, -0.1], [-0.03, -0.3]] as const) {
      model.add(...leg([s * 0.1, 0.24, z], [s * 0.27, 0.44, z + spread * 0.55], [s * 0.4, 0, z + spread * 1.05], 0.024, brown));
      model.add(at(part(lump(0.03), dark), s * 0.27, 0.44, z + spread * 0.55));
    }
  }
  return model;
}

/** A giant beetle: a big glossy black shell split down the middle, a horned head and six spiky legs. */
export function giantBeetleModel(): Group {
  const model = new Group();
  const shell = 0x1a1c24;
  const sheen = 0x2a3a48;
  const leg_ = 0x121216;
  for (const s of SIDES) {
    model.add(at(gloss(sized(lump(1), 0.15, 0.17, 0.34), shell), s * 0.13, 0.22, -0.1, 0, 0, s * 0.12));
    for (const [z, reach] of [[0.12, 0.2], [0.0, 0.02], [-0.12, -0.2]] as const) {
      model.add(...leg([s * 0.16, 0.14, z], [s * 0.34, 0.2, z + reach * 0.5], [s * 0.42, 0, z + reach], 0.022, leg_));
    }
    model.add(limb([s * 0.04, 0.2, 0.37], [s * 0.1, 0.18, 0.46], 0.02, leg_, 0.006));
  }
  model.add(
    // The seam between the wing cases.
    at(part(box(0.012, 0.02, 0.6), sheen), 0, 0.39, -0.1),
    at(gloss(sized(lump(1), 0.17, 0.11, 0.12), shell, 0.05, 30), 0, 0.2, 0.22),
    at(gloss(sized(lump(1), 0.1, 0.08, 0.08), shell, 0.05, 30), 0, 0.17, 0.33),
    // A curved horn.
    limb([0, 0.2, 0.37], [0, 0.32, 0.45], 0.03, shell, 0.018),
    limb([0, 0.32, 0.45], [0, 0.4, 0.4], 0.018, shell, 0.004),
    at(shinyPart(lump(0.02), 0xc04020, 0.4), -0.07, 0.2, 0.35),
    at(shinyPart(lump(0.02), 0xc04020, 0.4), 0.07, 0.2, 0.35),
  );
  return model;
}

/** A scorpion: low and flat on eight legs, two big pincers forward, and a segmented tail curled high over its back. */
export function scorpionModel(): Group {
  const model = new Group();
  const shell = 0xa86a2c;
  const dark = 0x5a3414;
  model.add(
    at(part(sized(lump(1), 0.13, 0.07, 0.12), shell), 0, 0.12, 0.12),
    at(part(sized(lump(1), 0.14, 0.08, 0.17), shell), 0, 0.12, -0.06),
    at(part(lump(0.015), 0x101010), -0.03, 0.19, 0.17),
    at(part(lump(0.015), 0x101010), 0.03, 0.19, 0.17),
  );
  // The tail: segments round an arc rising from the back and curling forward.
  const segments: P[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = 0.35 + i * 0.52;
    segments.push([0, 0.32 - 0.21 * Math.cos(t), -0.15 - 0.21 * Math.sin(t)]);
  }
  segments.forEach((p, i) => {
    const r = 0.045 - i * 0.004;
    model.add(at(part(lump(r), i % 2 === 0 ? shell : dark), p[0], p[1], p[2]));
    const next = segments[i + 1];
    if (next) model.add(limb(p, next, r * 0.75, shell));
  });
  const end = segments[segments.length - 1] ?? [0, 0.5, -0.1];
  model.add(
    at(part(lump(0.04), dark), end[0], end[1], end[2] + 0.02),
    at(shinyPart(cone(0.016, 0.09, 4), 0x2a1a10, 0, 100), end[0], end[1] - 0.05, end[2] + 0.07, 2.3),
  );
  for (const s of SIDES) {
    // Arms and pincers.
    model.add(
      ...leg([s * 0.08, 0.12, 0.18], [s * 0.2, 0.13, 0.22], [s * 0.17, 0.12, 0.33], 0.025, shell),
      at(part(sized(lump(1), 0.06, 0.045, 0.08), shell), s * 0.16, 0.12, 0.37),
      at(part(cone(0.024, 0.12, 4), dark), s * 0.18, 0.12, 0.46, Math.PI / 2, 0, -s * 0.3),
      at(part(cone(0.018, 0.1, 4), dark), s * 0.12, 0.12, 0.44, Math.PI / 2, 0, s * 0.4),
    );
    for (const [z, reach] of [[0.08, 0.1], [0.0, 0.0], [-0.07, -0.08], [-0.14, -0.16]] as const) {
      model.add(...leg([s * 0.1, 0.1, z], [s * 0.22, 0.16, z + reach * 0.5], [s * 0.3, 0, z + reach], 0.014, dark));
    }
  }
  return model;
}

const GNOLL_FUR = 0xb89058;
const GNOLL_SPOT = 0x5a4028;
const GNOLL_MANE = 0x3a2a1c;
const GNOLL_LEATHER = 0x6a4428;
const BONE = 0xe8e0c8;
const IRON = 0x8a8f96;
const WOOD = 0x7a5432;

type GnollKind = 'warrior' | 'chieftain' | 'shaman';

function gnoll(kind: GnollKind): Group {
  const model = new Group();
  const fur = GNOLL_FUR;
  // Digitigrade legs, bent backwards at the hock.
  for (const s of SIDES) {
    model.add(
      limb([s * 0.07, 0.36, 0], [s * 0.08, 0.2, 0.06], 0.04, fur, 0.032),
      limb([s * 0.08, 0.2, 0.06], [s * 0.08, 0.05, -0.02], 0.03, GNOLL_SPOT, 0.025),
      at(part(box(0.06, 0.04, 0.11), GNOLL_SPOT), s * 0.08, 0.02, 0.03),
    );
  }
  model.add(
    // A lean body hunched forward, with dark spots and a mane down the neck.
    at(part(tube(0.12, 0.1, 0.28, 6), fur), 0, 0.5, 0.02, 0.35),
    at(part(tube(0.11, 0.11, 0.06, 6), GNOLL_LEATHER), 0, 0.38, -0.01),
    at(part(box(0.1, 0.13, 0.02), GNOLL_LEATHER), 0, 0.31, 0.1),
    at(part(box(0.04, 0.32, 0.02), GNOLL_LEATHER), 0, 0.52, 0.09, 0.35, 0, 0.6),
    at(part(lump(0.025), GNOLL_SPOT), -0.08, 0.5, 0.08),
    at(part(lump(0.022), GNOLL_SPOT), 0.07, 0.56, 0.07),
    at(part(lump(0.02), GNOLL_SPOT), 0.09, 0.45, 0.04),
    // The hyena head: broad skull, long dark muzzle, round ears.
    at(part(box(0.15, 0.13, 0.15), fur), 0, 0.71, 0.13),
    at(part(box(0.09, 0.08, 0.13), GNOLL_SPOT), 0, 0.68, 0.25),
    at(part(lump(0.025), 0x1a1410), 0, 0.7, 0.32),
    at(part(box(0.07, 0.025, 0.1), BONE), 0, 0.645, 0.26),
    at(shinyPart(lump(0.016), 0xffb020, 0.7), -0.045, 0.74, 0.205),
    at(shinyPart(lump(0.016), 0xffb020, 0.7), 0.045, 0.74, 0.205),
    at(sized(part(lump(0.045), GNOLL_SPOT), 1, 1.1, 0.5), -0.075, 0.8, 0.1),
    at(sized(part(lump(0.045), GNOLL_SPOT), 1, 1.1, 0.5), 0.075, 0.8, 0.1),
  );
  for (let i = 0; i < 4; i++) {
    model.add(at(part(cone(0.025, 0.08, 4), GNOLL_MANE), 0, 0.78 - i * 0.06, 0.06 - i * 0.04, -0.6));
  }
  // Arms.
  model.add(
    limb([-0.13, 0.6, 0.06], [-0.17, 0.4, 0.12], 0.035, fur, 0.03),
    limb([0.13, 0.6, 0.06], [0.17, 0.42, 0.16], 0.035, fur, 0.03),
    at(part(lump(0.035), GNOLL_SPOT), -0.17, 0.38, 0.13),
    at(part(lump(0.035), GNOLL_SPOT), 0.17, 0.4, 0.17),
  );
  if (kind === 'warrior') {
    // A spear held upright.
    model.add(
      at(part(tube(0.012, 0.012, 0.78, 4), WOOD), 0.17, 0.42, 0.17, 0.1),
      at(part(cone(0.03, 0.12, 4), IRON), 0.17, 0.86, 0.21, 0.1),
      at(part(tube(0.09, 0.09, 0.025, 7), GNOLL_LEATHER), -0.2, 0.42, 0.15, Math.PI / 2, 0, 0),
      at(part(lump(0.025), IRON), -0.2, 0.42, 0.17),
    );
  } else if (kind === 'chieftain') {
    model.add(
      // A red cloak, iron shoulders, a bone necklace and skulls on the belt.
      at(part(box(0.24, 0.42, 0.03), 0x8a2a22), 0, 0.46, -0.09, 0.25),
      at(part(sized(lump(0.06), 1, 0.7, 1), IRON), -0.13, 0.64, 0.05),
      at(part(sized(lump(0.06), 1, 0.7, 1), IRON), 0.13, 0.64, 0.05),
      at(part(cone(0.018, 0.06, 4), IRON), -0.14, 0.69, 0.05),
      at(part(cone(0.018, 0.06, 4), IRON), 0.14, 0.69, 0.05),
      at(part(lump(0.03), BONE), -0.07, 0.36, 0.1),
      at(part(lump(0.03), BONE), 0.07, 0.36, 0.1),
      at(part(lump(0.008), 0x1a1410), -0.08, 0.365, 0.128),
      at(part(lump(0.008), 0x1a1410), -0.06, 0.365, 0.128),
      at(part(lump(0.008), 0x1a1410), 0.06, 0.365, 0.128),
      at(part(lump(0.008), 0x1a1410), 0.08, 0.365, 0.128),
      // A great axe.
      at(part(tube(0.014, 0.014, 0.8, 4), WOOD), 0.17, 0.44, 0.17, 0.1),
      at(part(box(0.02, 0.16, 0.12), IRON), 0.17, 0.78, 0.27, 0.1),
      at(part(box(0.02, 0.1, 0.06), IRON), 0.17, 0.78, 0.13, 0.1),
    );
    for (let i = 0; i < 5; i++) {
      const a = -0.9 + (i / 4) * 1.8;
      model.add(at(part(cone(0.012, 0.045, 3), BONE), Math.sin(a) * 0.09, 0.6, 0.12 + Math.cos(a) * 0.03, Math.PI));
    }
  } else {
    model.add(
      // A ragged hide robe, a staff topped with a skull and a green light, and feather fetishes.
      at(part(tube(0.11, 0.16, 0.3, 6), 0x5a4a5a), 0, 0.2, 0.01),
      at(part(tube(0.013, 0.013, 0.86, 4), WOOD), 0.17, 0.45, 0.17, 0.08),
      at(part(lump(0.045), BONE), 0.17, 0.9, 0.21),
      at(part(lump(0.01), 0x1a1410), 0.155, 0.9, 0.25),
      at(part(lump(0.01), 0x1a1410), 0.185, 0.9, 0.25),
      at(shinyPart(lump(0.03), 0x60ff80, 1.0), 0.17, 0.96, 0.2),
      at(part(cone(0.012, 0.08, 3), 0x3a8ac0), 0.12, 0.8, 0.2, 0, 0, 0.3),
      at(part(cone(0.012, 0.08, 3), 0xd04020), 0.22, 0.8, 0.2, 0, 0, -0.3),
      at(part(cone(0.012, 0.08, 3), 0xe8c040), -0.1, 0.44, 0.12, Math.PI),
      at(part(cone(0.012, 0.08, 3), 0x3a8ac0), -0.05, 0.43, 0.13, Math.PI),
    );
    for (let i = 0; i < 5; i++) {
      const a = -0.9 + (i / 4) * 1.8;
      model.add(at(part(lump(0.014), i % 2 === 0 ? BONE : 0xc04020), Math.sin(a) * 0.09, 0.6, 0.12 + Math.cos(a) * 0.03));
    }
  }
  if (kind === 'chieftain') model.scale.setScalar(1.25);
  return model;
}

/** A gnoll: a lanky hyena-headed humanoid, spotted tan fur, a dark mane and bent dog legs, with a spear and a hide shield. */
export function gnollModel(): Group {
  return gnoll('warrior');
}

/** A gnoll chieftain: a bigger gnoll in a red cloak with spiked iron shoulders, skull trophies on the belt and a great axe. */
export function gnollChieftainModel(): Group {
  return gnoll('chieftain');
}

/** A gnoll shaman: a gnoll in a ragged robe with feather fetishes and a skull-topped staff that glows green. */
export function gnollShamanModel(): Group {
  return gnoll('shaman');
}

/** An owlbear: a great brown bear on its hind legs, with an owl's pale feathered face, round amber eyes, a hooked beak and ear tufts. */
export function owlbearModel(): Group {
  const model = new Group();
  const fur = 0x6a4a30;
  const feather = 0x9a7650;
  const face = 0xd8bc8a;
  const beak = 0x3a3228;
  const claw = 0xe8e0c8;
  model.add(
    // Thick legs and a big round body.
    limb([-0.14, 0.35, -0.02], [-0.16, 0.08, 0.03], 0.1, fur, 0.085),
    limb([0.14, 0.35, -0.02], [0.16, 0.08, 0.03], 0.1, fur, 0.085),
    at(part(box(0.16, 0.08, 0.2), fur), -0.16, 0.04, 0.06),
    at(part(box(0.16, 0.08, 0.2), fur), 0.16, 0.04, 0.06),
    at(part(sized(lump(1), 0.3, 0.34, 0.26), fur), 0, 0.56, 0, 0.15),
    at(part(sized(lump(1), 0.2, 0.24, 0.1), feather), 0, 0.58, 0.18, 0.15),
    // The owl head.
    at(part(sized(lump(1), 0.2, 0.18, 0.18), feather), 0, 0.9, 0.08),
    at(part(sized(lump(1), 0.16, 0.14, 0.05), face), 0, 0.9, 0.2),
    at(part(tube(0.055, 0.055, 0.02, 8), 0xf2e2c0), -0.07, 0.92, 0.245, Math.PI / 2 - 0.15),
    at(part(tube(0.055, 0.055, 0.02, 8), 0xf2e2c0), 0.07, 0.92, 0.245, Math.PI / 2 - 0.15),
    at(shinyPart(tube(0.04, 0.04, 0.02, 8), 0xffa020, 0.5), -0.07, 0.92, 0.255, Math.PI / 2 - 0.15),
    at(shinyPart(tube(0.04, 0.04, 0.02, 8), 0xffa020, 0.5), 0.07, 0.92, 0.255, Math.PI / 2 - 0.15),
    at(shinyPart(lump(0.02), 0x0a0a0a, 0, 150), -0.07, 0.925, 0.27),
    at(shinyPart(lump(0.02), 0x0a0a0a, 0, 150), 0.07, 0.925, 0.27),
    at(part(cone(0.04, 0.13, 4), beak), 0, 0.84, 0.27, 2.3),
    at(part(cone(0.04, 0.12, 4), feather), -0.12, 1.04, 0.06, -0.2, 0, 0.4),
    at(part(cone(0.04, 0.12, 4), feather), 0.12, 1.04, 0.06, -0.2, 0, -0.4),
  );
  // A ruff of feathers round the neck.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    model.add(at(part(cone(0.05, 0.11, 4), feather), Math.sin(a) * 0.17, 0.78, 0.07 + Math.cos(a) * 0.14, Math.cos(a) * 1.9, 0, -Math.sin(a) * 1.9));
  }
  // Big arms reaching forward, with pale claws.
  for (const s of SIDES) {
    model.add(
      limb([s * 0.27, 0.7, 0.02], [s * 0.34, 0.5, 0.18], 0.08, fur, 0.07),
      limb([s * 0.34, 0.5, 0.18], [s * 0.3, 0.48, 0.34], 0.07, fur, 0.065),
      at(part(lump(0.07), fur), s * 0.3, 0.48, 0.36),
    );
    for (const dx of [-0.035, 0, 0.035]) {
      model.add(at(part(cone(0.014, 0.07, 3), claw), s * 0.3 + dx, 0.44, 0.42, 2.2));
    }
  }
  return model;
}

/**
 * A gelatinous cube: a see-through green block that fills most of its
 * square, with a swallowed bone, a skull and a few coins hanging inside.
 */
export function gelatinousCubeModel(): Group {
  const model = new Group();
  model.add(
    at(part(tube(0.012, 0.012, 0.28, 5), BONE), 0.04, 0.25, 0.05, 0.4, 0.5, 1.2),
    at(part(lump(0.03), BONE), -0.1, 0.22, 0.0),
    at(part(lump(0.03), BONE), 0.15, 0.3, 0.1),
    at(part(lump(0.07), BONE), -0.12, 0.4, -0.1),
    at(part(lump(0.018), 0x2a2a20), -0.145, 0.41, -0.04),
    at(part(lump(0.018), 0x2a2a20), -0.095, 0.41, -0.04),
    at(shinyPart(tube(0.035, 0.035, 0.012, 8), 0xffc830, 0.3), 0.15, 0.16, -0.15, 0.5, 0, 0.3),
    at(shinyPart(tube(0.035, 0.035, 0.012, 8), 0xffc830, 0.3), 0.05, 0.5, -0.05, 1.2, 0, 0.2),
    at(shinyPart(tube(0.035, 0.035, 0.012, 8), 0xffc830, 0.3), -0.05, 0.1, 0.18, 0.2, 0, 0.8),
    at(seeThrough(shinyPart(box(0.68, 0.6, 0.68), 0x7fd07a, 0.15, 120), 0.55), 0, 0.3, 0),
  );
  return model;
}

// ---------------------------------------------------------------- the River Argand

const TROLL_SKIN = 0x6f8a6a;
const TROLL_WART = 0x4f6448;
const TROLL_HAIR = 0x2f3a2a;
const TROLL_CLOTH = 0x5a4630;

/**
 * A troll: tall and stooped, with long arms that nearly drag on the floor,
 * warty green-grey skin, a long drooping nose, big ears and a scrap of
 * loincloth. The kind that lives under the bridge.
 */
export function trollModel(): Group {
  const model = new Group();
  const skin = TROLL_SKIN;
  const wart = TROLL_WART;
  for (const s of SIDES) {
    model.add(
      limb([s * 0.12, 0.42, -0.04], [s * 0.15, 0.2, 0.05], 0.075, skin, 0.06),
      limb([s * 0.15, 0.2, 0.05], [s * 0.15, 0.05, 0.0], 0.06, skin, 0.05),
      at(part(box(0.12, 0.06, 0.2), wart), s * 0.15, 0.03, 0.05),
      // Long arms hanging forward, big hands near the floor.
      limb([s * 0.24, 0.92, 0.04], [s * 0.34, 0.55, 0.12], 0.065, skin, 0.055),
      limb([s * 0.34, 0.55, 0.12], [s * 0.33, 0.2, 0.2], 0.055, skin, 0.05),
      at(part(sized(lump(0.08), 1, 0.9, 1.2), skin), s * 0.33, 0.14, 0.22),
      at(part(cone(0.012, 0.05, 3), BONE), s * 0.33 - 0.03, 0.08, 0.3, 2.4),
      at(part(cone(0.012, 0.05, 3), BONE), s * 0.33 + 0.03, 0.08, 0.3, 2.4),
      // Big ears.
      at(part(cone(0.05, 0.14, 4), skin), s * 0.16, 1.07, 0.12, 0, 0, -s * 1.3),
    );
  }
  model.add(
    // Pot belly and a hunched back.
    at(part(sized(lump(1), 0.22, 0.24, 0.2), skin), 0, 0.55, 0.04),
    at(part(sized(lump(1), 0.25, 0.22, 0.22), skin), 0, 0.84, -0.02, 0.5),
    at(part(tube(0.2, 0.21, 0.1, 7), TROLL_CLOTH), 0, 0.42, 0.01),
    at(part(box(0.14, 0.16, 0.02), TROLL_CLOTH), 0, 0.32, 0.17, -0.1),
    // Small head pushed forward, a long nose, tusks and a tuft of hair.
    at(part(sized(lump(0.12), 1, 0.95, 1), skin), 0, 1.04, 0.18),
    at(part(cone(0.045, 0.17, 5), skin), 0, 1.0, 0.33, 2.0),
    at(part(box(0.16, 0.03, 0.05), wart), 0, 1.09, 0.27),
    at(shinyPart(lump(0.016), 0xffd040, 0.8), -0.05, 1.065, 0.285),
    at(shinyPart(lump(0.016), 0xffd040, 0.8), 0.05, 1.065, 0.285),
    at(part(cone(0.014, 0.05, 4), BONE), -0.05, 0.96, 0.27),
    at(part(cone(0.014, 0.05, 4), BONE), 0.05, 0.96, 0.27),
    at(part(cone(0.05, 0.12, 4), TROLL_HAIR), 0, 1.17, 0.14, -0.4),
    at(part(cone(0.04, 0.1, 4), TROLL_HAIR), 0.04, 1.15, 0.08, -0.7, 0, -0.3),
  );
  // Warts.
  for (const [x, y, z] of [[-0.12, 0.62, 0.18], [0.1, 0.5, 0.2], [0.05, 0.95, 0.17], [-0.14, 0.88, 0.12], [0.18, 0.9, 0.05], [0.07, 1.12, 0.2]] as const) {
    model.add(at(part(lump(0.025), wart), x, y, z));
  }
  return model;
}

/** A rock troll: the troll in stone greys and browns. */
export const ROCK_TROLL_SWAPS: readonly (readonly [number, number])[] = [
  [TROLL_SKIN, 0x8a8378],
  [TROLL_WART, 0x5f5a52],
  [TROLL_HAIR, 0x3a3530],
];

/** An ice troll: the troll in pale frosty blues with white hair. */
export const ICE_TROLL_SWAPS: readonly (readonly [number, number])[] = [
  [TROLL_SKIN, 0xb8d4e4],
  [TROLL_WART, 0x7fa4bc],
  [TROLL_HAIR, 0xf4faff],
  [TROLL_CLOTH, 0x6a6a7a],
];

/**
 * A giant eel: a long dark body arching up out of the water (the surface is
 * the floor, y = 0), a spined fin along its back and an open toothy mouth,
 * with ripples where it breaks the surface and a tail loop behind.
 */
export function giantEelModel(): Group {
  const model = new Group();
  const skin = 0x34483e;
  const belly = 0x8a9a6a;
  const fin = 0x5a7a5a;
  const ripple = 0xbfe0ee;
  const spine: P[] = [
    [0.05, -0.05, -0.36],
    [0.04, 0.03, -0.29],
    [0.0, 0.35, -0.16],
    [0.0, 0.55, 0.0],
    [0.0, 0.58, 0.14],
    [0.0, 0.52, 0.24],
  ];
  model.add(bend(spine, 0.075, skin, true));
  // A pale throat stripe under the arch and a fin along the top.
  model.add(bend([[0.0, 0.42, -0.09], [0.0, 0.49, 0.0], [0.0, 0.51, 0.12]], 0.05, belly));
  const curve = new CatmullRomCurve3(spine.map(v));
  for (let i = 2; i <= 8; i++) {
    const p = curve.getPoint(i / 12);
    model.add(at(part(cone(0.025, 0.09, 3), fin), p.x, p.y + 0.08, p.z, -0.4));
  }
  // The head: a blunt wedge with jaws open and teeth.
  const head = new Group();
  head.add(
    at(gloss(box(0.15, 0.08, 0.16), skin), 0, 0.03, 0.04),
    at(part(box(0.13, 0.04, 0.15), belly), 0, -0.05, 0.05, 0.35),
    at(shinyPart(lump(0.022), 0xe8e040, 0.7), -0.065, 0.06, 0.04),
    at(shinyPart(lump(0.022), 0xe8e040, 0.7), 0.065, 0.06, 0.04),
    at(part(box(0.14, 0.02, 0.02), 0x6a1a1a), 0, -0.01, 0.1),
  );
  for (const x of [-0.05, -0.017, 0.017, 0.05]) {
    head.add(at(part(cone(0.01, 0.035, 3), BONE), x, -0.015, 0.11, Math.PI));
  }
  head.position.set(0, 0.52, 0.27);
  head.rotation.x = 0.35;
  model.add(head);
  // The tail breaking the surface again to one side.
  model.add(
    bend([[0.3, -0.04, -0.14], [0.33, 0.12, -0.05], [0.32, 0.18, 0.05], [0.3, -0.04, 0.17]], 0.045, skin, true),
    at(part(cone(0.02, 0.07, 3), fin), 0.33, 0.22, 0.03, -0.2),
  );
  for (const [x, z, r] of [[0.045, -0.3, 0.12], [0.31, -0.11, 0.075], [0.3, 0.15, 0.07]] as const) {
    model.add(at(seeThrough(shinyPart(new TorusGeometry(r, 0.01, 3, 14), ripple, 0.3), 0.75), x, 0.005, z, Math.PI / 2));
  }
  model.scale.setScalar(1.3);
  model.position.z = 0.08;
  const holder = new Group();
  holder.add(model);
  return holder;
}

/** A river crab: a broad red-orange shell edged with spikes, eyes on stalks, six legs and two big claws held up. */
export function riverCrabModel(): Group {
  const model = new Group();
  const shell = 0xc0502a;
  const dark = 0x7a2a14;
  const pale = 0xe8c0a0;
  model.add(
    at(gloss(sized(lump(1), 0.27, 0.11, 0.2), shell), 0, 0.17, -0.02),
    at(part(sized(lump(1), 0.22, 0.05, 0.16), pale), 0, 0.1, -0.02),
  );
  for (let i = 0; i < 7; i++) {
    const a = -1.2 + (i / 6) * 2.4;
    model.add(at(part(cone(0.02, 0.05, 3), dark), Math.sin(a) * 0.26, 0.2, -0.02 + Math.cos(a) * 0.19, 1.2 * Math.cos(a), 0, -1.2 * Math.sin(a)));
  }
  for (const s of SIDES) {
    model.add(
      limb([s * 0.04, 0.22, 0.14], [s * 0.05, 0.3, 0.16], 0.01, dark),
      at(shinyPart(lump(0.022), 0x101010, 0, 140), s * 0.05, 0.31, 0.16),
      // Claw arm and a big pincer.
      ...leg([s * 0.18, 0.15, 0.1], [s * 0.3, 0.2, 0.18], [s * 0.24, 0.22, 0.28], 0.03, shell),
      at(gloss(sized(lump(1), 0.08, 0.06, 0.1), shell), s * 0.22, 0.24, 0.32),
      at(part(cone(0.03, 0.11, 4), dark), s * 0.2, 0.27, 0.42, 1.4, 0, s * 0.2),
      at(part(cone(0.022, 0.09, 4), dark), s * 0.25, 0.21, 0.41, 1.7, 0, -s * 0.2),
    );
    for (const [z, reach] of [[0.04, 0.08], [-0.04, -0.02], [-0.12, -0.12]] as const) {
      model.add(...leg([s * 0.2, 0.13, z], [s * 0.36, 0.2, z + reach * 0.5], [s * 0.44, 0, z + reach], 0.018, dark));
    }
  }
  return model;
}

/** A fog cloud: a few pale grey see-through lumps drifting together above the floor, with two dim eyes. */
export function fogCloudModel(): Group {
  const model = new Group();
  const grey = 0xc8ccd0;
  for (const [x, y, z, r, o] of [
    [0, 0.42, 0, 0.2, 0.6],
    [-0.2, 0.34, 0.06, 0.15, 0.5],
    [0.2, 0.38, -0.04, 0.16, 0.5],
    [0.06, 0.58, -0.08, 0.14, 0.45],
    [-0.1, 0.26, -0.16, 0.12, 0.4],
    [0.14, 0.24, 0.16, 0.1, 0.4],
  ] as const) {
    model.add(at(seeThrough(sized(shinyPart(lump(r), grey, 0.25, 10), 1, 0.75, 1), o), x, y, z, 0, x * 3));
  }
  model.add(
    at(shinyPart(lump(0.02), 0xd8f0ff, 0.8), -0.06, 0.45, 0.19),
    at(shinyPart(lump(0.02), 0xd8f0ff, 0.8), 0.06, 0.45, 0.19),
    shadow(0.3),
  );
  return model;
}

// ---------------------------------------------------------------- the Mushroom Forest

/**
 * A memory moth: a large pale moth hovering with its wings spread, a furry
 * body, feathery antennae and a softly glowing blue eye-spot on each wing.
 */
export function memoryMothModel(): Group {
  const model = new Group();
  const fur = 0xe8e0cc;
  const wing = 0xd4cab4;
  const edge = 0x9a8e7a;
  const ring = 0x3a3048;
  const glow = 0x8fd8ff;
  const body = new Group();
  body.add(
    at(part(sized(lump(1), 0.05, 0.05, 0.14), fur), 0, 0, -0.06),
    at(part(lump(0.05), fur), 0, 0.01, 0.06),
    at(part(lump(0.035), edge), 0, 0.0, 0.11),
    at(shinyPart(lump(0.016), 0x101018, 0, 140), -0.025, 0.01, 0.135),
    at(shinyPart(lump(0.016), 0x101018, 0, 140), 0.025, 0.01, 0.135),
  );
  for (const s of SIDES) {
    // Feathery antennae.
    body.add(limb([s * 0.015, 0.03, 0.13], [s * 0.07, 0.08, 0.24], 0.005, edge));
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      body.add(at(part(cone(0.008, 0.04, 3), edge), s * (0.015 + 0.055 * t), 0.03 + 0.05 * t, 0.13 + 0.11 * t, 0, 0, -s * 1.4));
    }
    // Fore and hind wings, each in its own tilted frame with an eye-spot.
    const fore = new Group();
    fore.add(
      at(part(sized(lump(1), 0.24, 0.015, 0.15), wing), s * 0.2, 0, 0),
      at(part(sized(lump(1), 0.08, 0.016, 0.05), edge), s * 0.36, 0.001, 0.04),
      at(part(tube(0.06, 0.06, 0.012, 10), ring), s * 0.22, 0.012, -0.01),
      at(shinyPart(tube(0.038, 0.038, 0.014, 10), glow, 0.9), s * 0.22, 0.016, -0.01),
      at(shinyPart(tube(0.015, 0.015, 0.016, 8), 0xffffff, 1.0), s * 0.225, 0.019, -0.005),
    );
    fore.position.set(s * 0.03, 0, 0.03);
    fore.rotation.set(0, s * 0.35, s * 0.18);
    const hind = new Group();
    hind.add(
      at(part(sized(lump(1), 0.16, 0.014, 0.12), wing), s * 0.14, 0, 0),
      at(part(tube(0.035, 0.035, 0.012, 8), ring), s * 0.15, 0.011, -0.01),
      at(shinyPart(tube(0.02, 0.02, 0.014, 8), glow, 0.9), s * 0.15, 0.014, -0.01),
    );
    hind.position.set(s * 0.03, -0.01, -0.08);
    hind.rotation.set(0, -s * 0.45, s * 0.12);
    body.add(fore, hind);
    for (const z of [0.06, 0.02, -0.02]) {
      body.add(limb([s * 0.02, -0.03, z], [s * 0.05, -0.1, z + 0.01], 0.006, edge));
    }
  }
  body.scale.setScalar(1.3);
  body.position.y = 0.45;
  model.add(body, shadow(0.2));
  return model;
}

/** A giant slug: a fat glossy ochre slug with dark mottling, two eye stalks and a shining slime trail. */
export function giantSlugModel(): Group {
  const model = new Group();
  const skin = 0x8a7236;
  const spot = 0x4a3c1c;
  const foot = 0xa89460;
  model.add(
    at(gloss(sized(lump(1), 0.19, 0.12, 0.36), skin, 0.04), 0, 0.1, -0.02),
    at(part(cone(0.1, 0.22, 6), skin), 0, 0.06, -0.38, -Math.PI / 2 - 0.12),
    at(gloss(sized(lump(1), 0.17, 0.12, 0.2), skin, 0.04), 0, 0.17, 0.06),
    at(part(sized(lump(1), 0.22, 0.03, 0.44), foot), 0, 0.025, -0.04),
    at(part(sized(lump(1), 0.12, 0.1, 0.1), skin), 0, 0.12, 0.3),
    at(seeThrough(shinyPart(box(0.2, 0.004, 0.16), 0xd8e8e0, 0.2, 150), 0.5), 0, 0.003, -0.5),
  );
  for (const [x, y, z, r] of [[-0.1, 0.2, -0.1, 0.035], [0.08, 0.2, -0.2, 0.03], [0.12, 0.17, 0.04, 0.025], [-0.06, 0.25, 0.08, 0.03], [0.0, 0.17, -0.3, 0.03], [-0.13, 0.13, -0.3, 0.022]] as const) {
    model.add(at(sized(part(lump(r), spot), 1, 0.5, 1), x, y, z));
  }
  for (const s of SIDES) {
    model.add(
      limb([s * 0.04, 0.18, 0.32], [s * 0.08, 0.36, 0.38], 0.016, skin, 0.01),
      at(shinyPart(lump(0.024), 0x1a1a14, 0, 140), s * 0.08, 0.37, 0.38),
      limb([s * 0.05, 0.07, 0.38], [s * 0.08, 0.05, 0.44], 0.012, skin, 0.006),
    );
  }
  return model;
}

/**
 * A violet fungus: a glowing violet mushroom cap on a stout pale stem, two
 * small eyes in the shade under the cap, and curling tendrils reaching out
 * to grab, with a few small mushrooms at its foot.
 */
export function violetFungusModel(): Group {
  const model = new Group();
  const cap = 0x8a4ac0;
  const capSpot = 0xe0c8f8;
  const stem = 0xd0bce0;
  const tendril = 0x6a3090;
  model.add(
    at(part(tube(0.1, 0.14, 0.42, 7), stem), 0, 0.21, 0),
    at(part(tube(0.17, 0.12, 0.05, 7), 0xa890c0), 0, 0.03, 0),
    at(glowCap(sized(lump(0.3), 1, 0.55, 1), cap), 0, 0.5, 0),
    at(part(tube(0.25, 0.25, 0.04, 10), 0x5a2a80), 0, 0.45, 0),
    at(shinyPart(lump(0.022), 0xf0ff80, 0.9), -0.045, 0.36, 0.11),
    at(shinyPart(lump(0.022), 0xf0ff80, 0.9), 0.045, 0.36, 0.11),
  );
  for (const [x, z, r] of [[0.1, 0.12, 0.04], [-0.14, 0.05, 0.035], [0.0, -0.15, 0.045], [0.16, -0.08, 0.035], [-0.08, 0.17, 0.03]] as const) {
    model.add(at(sized(shinyPart(lump(r), capSpot, 0.4), 1, 0.4, 1), x, 0.5 + 0.16 * Math.sqrt(1 - (x * x + z * z) / 0.09), z));
  }
  // Tendrils, curling out and up from the stem.
  const reaches: readonly P[] = [[0.42, 0.2, 0.25], [-0.42, 0.22, 0.25], [0.38, 0.1, -0.25], [-0.36, 0.12, -0.28], [0.05, 0.12, 0.45]];
  for (const [x, y, z] of reaches) {
    model.add(
      bend([[x * 0.2, 0.2, z * 0.2], [x * 0.6, y + 0.12, z * 0.6], [x, y, z], [x * 1.05, y - 0.08, z * 0.8]], 0.022, tendril),
      at(part(cone(0.018, 0.06, 4), tendril), x * 1.06, y - 0.12, z * 0.78, Math.PI),
    );
  }
  for (const [x, z, h] of [[-0.3, 0.32, 0.08], [0.34, 0.34, 0.06], [-0.32, -0.32, 0.07]] as const) {
    model.add(
      at(part(tube(0.015, 0.02, h, 5), stem), x, h / 2, z),
      at(shinyPart(sized(lump(0.05), 1, 0.5, 1), cap, 0.4), x, h, z),
    );
  }
  return model;
}
