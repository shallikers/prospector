import {
  BackSide,
  Color,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type ColorRepresentation,
} from 'three';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';

/**
 * Monsters of the Defences (levels 12–14) and the Darkness (levels 15–16).
 * The dwarves who built the stronghold under the river have gone bad on the
 * mushrooms that grow there, with ogres as their hired muscle. Below them the
 * Darkness is lit only by the lantern, a few glowing mushrooms and the eyes of
 * what lives there. Each model faces south (+z), stands on y = 0 and is
 * centred on its square.
 */

/** A rounder ball than `lump`, for glossy blobs. */
const blob = (radius: number): BufferGeometry => new IcosahedronGeometry(radius, 2);

/** A square bar running from one point to another, for legs and arms that bend. */
function strut(from: readonly [number, number, number], to: readonly [number, number, number], thickness: number, colour: ColorRepresentation, sides = 4): Mesh {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  const direction = b.clone().sub(a);
  const mesh = part(new CylinderGeometry(thickness * 0.8, thickness, direction.length(), sides), colour);
  mesh.position.copy(a.clone().add(b).multiplyScalar(0.5));
  mesh.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize()));
  return mesh;
}

/** A soft dark patch on the floor under something that hovers or hangs, to show which square it is over. */
function shadow(radius: number, stretch = 1): Mesh {
  const mesh = new Mesh(tube(radius, radius, 0.004, 12), new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  mesh.scale.z = stretch;
  mesh.position.y = 0.004;
  return mesh;
}

/** A glossy black surface with a soft, dim sheen rather than white glare. */
function gloss(geometry: BufferGeometry, colour: ColorRepresentation): Mesh {
  return new Mesh(geometry, new MeshPhongMaterial({ color: colour, specular: new Color(0x4a4a60), shininess: 40, flatShading: true }));
}

// ---------------------------------------------------------------------------
// The dwarves

/** Dwarf colours, shared so the fire dwarf can swap them. */
export const DWARF = {
  boots: 0x2e2218,
  tunic: 0x5c5a3a,
  belt: 0x3a2614,
  skin: 0xd8a07c,
  beard: 0x8a4a22,
  iron: 0x6e6a66,
  haft: 0x6a4a2a,
  blade: 0x9a9ea4,
} as const;

/** The odd, mushroom-dazed eyes: one violet, one green, each a little aglow. */
function dazedEyes(y: number, z: number): Mesh[] {
  return [
    at(shinyPart(lump(0.024), 0xc070ff, 0.7), -0.045, y, z),
    at(shinyPart(lump(0.02), 0x80ffb0, 0.7), 0.045, y + 0.008, z),
  ];
}

/** A small glowing mushroom: a pale stalk and a domed cap. */
function mushroom(cap: number, glow: number, size = 1): Group {
  const m = new Group();
  m.add(
    at(part(tube(0.014 * size, 0.02 * size, 0.07 * size, 5), 0xe8dcc4), 0, 0.035 * size, 0),
    at(shinyPart(cone(0.05 * size, 0.04 * size, 7), cap, glow), 0, 0.08 * size, 0),
  );
  return m;
}

/**
 * The shared dwarf: stocky, short legs, broad body, a big beard spilling over
 * the chest. Returns the body without helmet or weapons; `bare` gives skin
 * arms for the berserker.
 */
function dwarfBody(tunic: number, beard: number, bare = false): Group {
  const model = new Group();
  const arm = bare ? DWARF.skin : tunic;
  const beardCone = part(cone(0.13, 0.26, 6), beard);
  model.add(
    at(part(box(0.11, 0.13, 0.14), DWARF.boots), -0.08, 0.065, 0.01),
    at(part(box(0.11, 0.13, 0.14), DWARF.boots), 0.08, 0.065, 0.01),
    at(part(tube(0.17, 0.21, 0.25, 7), tunic), 0, 0.25, 0),
    at(part(tube(0.215, 0.215, 0.05, 7), DWARF.belt), 0, 0.17, 0),
    at(part(box(0.05, 0.04, 0.02), 0xc9a227), 0, 0.17, 0.21),
    at(part(box(0.09, 0.22, 0.09), arm), -0.23, 0.27, 0, 0, 0, -0.25),
    at(part(box(0.09, 0.22, 0.09), arm), 0.23, 0.27, 0, 0, 0, 0.25),
    at(part(lump(0.05), DWARF.skin), -0.27, 0.16, 0.02),
    at(part(lump(0.05), DWARF.skin), 0.27, 0.16, 0.02),
    at(part(lump(0.12), DWARF.skin), 0, 0.45, 0),
    at(beardCone, 0, 0.3, 0.1, Math.PI - 0.25),
    at(part(lump(0.075), beard), 0, 0.39, 0.08),
    at(part(lump(0.034), 0xc4805c), 0, 0.445, 0.12),
  );
  return model;
}

/** A pick held upright in the right hand, head up. */
function heldPick(): Group {
  const g = new Group();
  g.add(
    at(part(box(0.035, 0.52, 0.035), DWARF.haft), 0, 0.26, 0),
    at(part(cone(0.03, 0.2, 4), DWARF.blade), 0.1, 0.5, 0, 0, 0, -Math.PI / 2 - 0.25),
    at(part(cone(0.03, 0.2, 4), DWARF.blade), -0.1, 0.5, 0, 0, 0, Math.PI / 2 + 0.25),
  );
  g.position.set(0.29, 0.02, 0.06);
  g.rotation.z = -0.15;
  return g;
}

/** A one-bladed axe, built handle down, blade facing out to +x. */
function axe(blade: number = DWARF.blade, length = 0.42): Group {
  const g = new Group();
  const head = part(box(0.13, 0.12, 0.025), blade);
  g.add(
    at(part(box(0.03, length, 0.03), DWARF.haft), 0, length / 2, 0),
    at(head, 0.07, length - 0.05, 0),
    at(part(box(0.03, 0.17, 0.03), blade), 0.135, length - 0.05, 0),
  );
  return g;
}

/**
 * A dwarf gone bad: stocky, red-bearded, in a plain iron helmet with a pick.
 * Look for the odd eyes (one violet, one green) and the glowing mushroom
 * tucked in the belt.
 */
export function dwarfModel(): Group {
  const model = dwarfBody(DWARF.tunic, DWARF.beard);
  model.add(
    ...dazedEyes(0.47, 0.11),
    at(part(tube(0.1, 0.13, 0.09, 7), DWARF.iron), 0, 0.555, -0.01),
    at(part(tube(0.14, 0.14, 0.02, 7), DWARF.iron), 0, 0.515, -0.015),
    at(part(cone(0.03, 0.06, 4), DWARF.iron), 0, 0.63, -0.01),
    heldPick(),
  );
  const shroom = mushroom(0xb04ac0, 0.5);
  shroom.position.set(-0.15, 0.17, 0.16);
  shroom.rotation.z = 0.3;
  model.add(shroom);
  return model;
}

/** A dwarf captain: a steel breastplate and shoulder guards, a horned helm and a war hammer held upright. */
export function dwarfCaptainModel(): Group {
  const steel = 0x8a8e96;
  const horn = 0xe0d2b0;
  const model = dwarfBody(0x3e3a52, 0x5a3418);
  model.add(
    ...dazedEyes(0.475, 0.1),
    at(shinyPart(tube(0.18, 0.2, 0.16, 7), steel, 0, 50), 0, 0.29, 0),
    at(shinyPart(lump(0.08), steel, 0, 50), -0.2, 0.36, 0),
    at(shinyPart(lump(0.08), steel, 0, 50), 0.2, 0.36, 0),
    // The helm: a steel dome with a nose guard and two horns.
    at(shinyPart(tube(0.1, 0.14, 0.11, 7), steel, 0, 50), 0, 0.545, 0),
    at(shinyPart(cone(0.1, 0.06, 7), steel, 0, 50), 0, 0.63, 0),
    at(part(box(0.025, 0.09, 0.02), steel), 0, 0.48, 0.13),
    at(part(cone(0.035, 0.18, 5), horn), -0.17, 0.62, 0, 0, 0, 0.9),
    at(part(cone(0.035, 0.18, 5), horn), 0.17, 0.62, 0, 0, 0, -0.9),
  );
  // The war hammer, head up beside the right hand.
  const hammer = new Group();
  hammer.add(
    at(part(box(0.04, 0.6, 0.04), DWARF.haft), 0, 0.3, 0),
    at(shinyPart(box(0.12, 0.1, 0.22), steel, 0, 50), 0, 0.6, 0),
    at(part(box(0.13, 0.03, 0.23), 0x4a4a50), 0, 0.6, 0),
  );
  hammer.position.set(0.3, 0.02, 0.06);
  hammer.rotation.z = -0.12;
  model.add(hammer);
  return model;
}

/** A dwarf berserker: bare arms and chest strap, a wild bushy beard, hair in spikes, no helmet, and an axe raised in each hand. */
export function dwarfBerserkerModel(): Group {
  const beard = 0xb0501c;
  const model = dwarfBody(0x6a4a30, beard, true);
  model.add(
    // A fur kilt and a strap across the bare chest.
    at(part(tube(0.22, 0.24, 0.08, 7), 0x8a7a62), 0, 0.15, 0),
    at(part(box(0.06, 0.34, 0.02), DWARF.belt), 0, 0.29, 0.17, 0, 0, 0.6),
    // A wilder beard and spiky hair.
    at(part(lump(0.1), beard), -0.07, 0.36, 0.08),
    at(part(lump(0.1), beard), 0.07, 0.36, 0.08),
    at(part(cone(0.045, 0.14, 4), beard), 0, 0.6, -0.02),
    at(part(cone(0.04, 0.13, 4), beard), -0.08, 0.57, -0.02, 0, 0, 0.6),
    at(part(cone(0.04, 0.13, 4), beard), 0.08, 0.57, -0.02, 0, 0, -0.6),
    at(part(cone(0.04, 0.12, 4), beard), 0, 0.56, -0.1, -0.7),
    at(shinyPart(lump(0.024), 0xff4a2a, 0.8), -0.045, 0.475, 0.1),
    at(shinyPart(lump(0.024), 0xff4a2a, 0.8), 0.045, 0.475, 0.1),
  );
  const left = axe();
  left.position.set(-0.3, 0.2, 0.04);
  left.rotation.set(0, Math.PI, 0.5);
  const right = axe();
  right.position.set(0.3, 0.2, 0.04);
  right.rotation.set(0, 0, -0.5);
  model.add(left, right);
  return model;
}

/**
 * A stray dwarf, lost in the Mushroom Forest: hunched, bare-headed with a
 * dirty grey beard, rags hanging from the hem, holding out a glowing mushroom
 * like a lamp.
 */
export function strayDwarfModel(): Group {
  const rags = 0x6a6450;
  const beard = 0x8a8478;
  const model = new Group();
  const body = dwarfBody(rags, beard);
  body.rotation.x = 0.18;
  body.add(
    ...dazedEyes(0.475, 0.1),
    // Torn hem and a patched shoulder.
    at(part(cone(0.04, 0.1, 3), rags), -0.12, 0.09, 0.12, Math.PI),
    at(part(cone(0.04, 0.08, 3), rags), 0.06, 0.1, 0.16, Math.PI),
    at(part(cone(0.04, 0.11, 3), rags), 0.16, 0.09, -0.06, Math.PI),
    at(part(cone(0.04, 0.09, 3), rags), -0.1, 0.1, -0.14, Math.PI),
    at(part(box(0.08, 0.08, 0.02), 0x4a4434), -0.2, 0.34, 0.06),
    // A battered cloth cap, askew.
    at(part(tube(0.07, 0.12, 0.07, 6), 0x4a4434), 0.02, 0.55, -0.02, -0.2, 0, 0.25),
  );
  model.add(body);
  // The mushroom, held out in front on the right.
  const shroom = mushroom(0x7affd8, 0.9, 1.8);
  shroom.position.set(0.18, 0.27, 0.26);
  model.add(shroom, at(part(lump(0.05), DWARF.skin), 0.18, 0.25, 0.24));
  return model;
}

/** Ember colours for the fire dwarf, swapped over the dwarf's own. */
export const FIRE_DWARF_SWAPS: readonly (readonly [number, number])[] = [
  [DWARF.tunic, 0x8a2a14],
  [DWARF.beard, 0xff7a1a],
  [DWARF.iron, 0x5a1e10],
  [DWARF.belt, 0x2a120a],
];

// ---------------------------------------------------------------------------
// The ogres

const OGRE = {
  skin: 0x9a8f5e,
  dark: 0x6e6644,
  hide: 0x5a3e22,
  wood: 0x5e4026,
  iron: 0x4e4e54,
} as const;

/** The shared ogre: short thick legs, a great belly, long arms and a small head with an underbite. */
function ogreBody(lord: boolean): Group {
  const model = new Group();
  const belly = part(lump(0.3), OGRE.skin);
  belly.scale.set(1.05, 0.95, 1.0);
  const chest = part(lump(0.3), OGRE.skin);
  chest.scale.set(1.15, 0.75, 0.85);
  model.add(
    at(part(box(0.15, 0.26, 0.17), OGRE.dark), -0.13, 0.13, 0),
    at(part(box(0.15, 0.26, 0.17), OGRE.dark), 0.13, 0.13, 0),
    at(part(box(0.17, 0.06, 0.22), OGRE.hide), -0.13, 0.03, 0.02),
    at(part(box(0.17, 0.06, 0.22), OGRE.hide), 0.13, 0.03, 0.02),
    at(belly, 0, 0.47, 0.05),
    at(chest, 0, 0.74, -0.02),
    // A hide loincloth under the belly.
    at(part(tube(0.25, 0.28, 0.12, 7), OGRE.hide), 0, 0.3, 0),
    at(part(box(0.16, 0.16, 0.03), OGRE.hide), 0, 0.2, 0.22),
    // Long arms, hanging low.
    at(part(lump(0.1), OGRE.skin), -0.33, 0.78, 0),
    at(part(lump(0.1), OGRE.skin), 0.33, 0.78, 0),
    at(part(box(0.12, 0.38, 0.12), OGRE.skin), -0.38, 0.56, 0.02, 0, 0, -0.15),
    at(part(box(0.12, 0.38, 0.12), OGRE.skin), 0.38, 0.56, 0.02, 0, 0, 0.15),
    at(part(lump(0.08), OGRE.dark), -0.41, 0.33, 0.04),
    at(part(lump(0.08), OGRE.dark), 0.41, 0.33, 0.06),
    // The head: small, low on the shoulders, heavy jaw and two tusks.
    at(part(box(0.22, 0.16, 0.2), OGRE.skin), 0, 0.93, 0.06),
    at(part(box(0.24, 0.08, 0.2), OGRE.dark), 0, 0.84, 0.09),
    at(part(cone(0.02, 0.07, 4), 0xe8dcc0), -0.07, 0.9, 0.19),
    at(part(cone(0.02, 0.07, 4), 0xe8dcc0), 0.07, 0.9, 0.19),
    at(part(box(0.2, 0.04, 0.05), OGRE.dark), 0, 0.98, 0.16),
    at(shinyPart(lump(0.02), 0xffc040, 0.4), -0.05, 0.96, 0.17),
    at(shinyPart(lump(0.02), 0xffc040, 0.4), 0.05, 0.96, 0.17),
    at(part(lump(0.035), OGRE.dark), 0, 0.92, 0.18),
  );
  if (!lord) {
    model.add(at(part(lump(0.05), OGRE.dark), 0.11, 1.02, 0.02), at(part(lump(0.05), OGRE.dark), -0.08, 1.03, -0.02));
  }
  // The club: a knotted log held in the right hand, its heavy end on the ground ahead.
  const club = new Group();
  club.add(
    at(part(tube(0.11, 0.045, 0.62, 6), OGRE.wood), 0, 0.31, 0),
    at(part(lump(0.05), OGRE.hide), 0.08, 0.5, 0),
    at(part(lump(0.045), OGRE.hide), -0.08, 0.42, 0.03),
  );
  if (lord) {
    club.add(
      at(part(tube(0.12, 0.12, 0.04, 6), OGRE.iron), 0, 0.54, 0),
      at(part(tube(0.11, 0.11, 0.04, 6), OGRE.iron), 0, 0.38, 0),
    );
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const y = i % 2 === 0 ? 0.46 : 0.58;
      club.add(at(shinyPart(cone(0.025, 0.1, 4), 0xa8acb2, 0, 50), Math.cos(a) * 0.13, y, Math.sin(a) * 0.13, Math.sin(a) * (Math.PI / 2), 0, -Math.cos(a) * (Math.PI / 2)));
    }
  }
  // Held upright in the right fist, heavy end up beside the head.
  club.rotation.set(0.2, 0, -0.3);
  club.position.set(0.42, 0.26, 0.08);
  model.add(club);
  return model;
}

/** An ogre: big, pot-bellied, sallow, with a small tusked head and a crude log club. About 1.1 tall. */
export function ogreModel(): Group {
  return ogreBody(false);
}

/** An ogre lord: a bigger ogre in an iron pot helmet with a nasal, swinging a club banded and spiked with iron. */
export function ogreLordModel(): Group {
  const model = ogreBody(true);
  model.add(
    at(shinyPart(tube(0.13, 0.15, 0.12, 7), OGRE.iron, 0, 40), 0, 1.04, 0.05),
    at(shinyPart(cone(0.13, 0.1, 7), OGRE.iron, 0, 40), 0, 1.15, 0.05),
    at(part(tube(0.17, 0.17, 0.025, 7), 0x3a3a40), 0, 0.99, 0.05),
    at(part(box(0.03, 0.08, 0.02), OGRE.iron), 0, 0.93, 0.18),
    // A rough iron collar on the shoulders.
    at(part(tube(0.24, 0.3, 0.06, 7), 0x3a3a40), 0, 0.86, -0.02),
  );
  model.scale.setScalar(1.15);
  return model;
}

// ---------------------------------------------------------------------------
// The Darkness

/**
 * A spider's eight legs: each rises from the body to a high knee, then drops
 * to the floor. `spread` is how far from the centre the feet land.
 */
function spiderLegs(bodyY: number, kneeY: number, kneeOut: number, spread: number, thickness: number, colour: ColorRepresentation, joint?: ColorRepresentation): Group {
  const legs = new Group();
  const angles = [0.45, 0.95, 1.45, 2.0];
  for (const side of [-1, 1]) {
    for (const angle of angles) {
      const dx = Math.sin(angle) * side;
      const dz = Math.cos(angle);
      const hip = [dx * 0.05, bodyY, dz * 0.05 + 0.02] as const;
      const knee = [dx * kneeOut, kneeY, dz * kneeOut] as const;
      const foot = [dx * spread, 0.005, dz * spread * 1.05] as const;
      legs.add(strut(hip, knee, thickness, colour), strut(knee, foot, thickness * 0.75, colour));
      if (joint !== undefined) legs.add(at(part(lump(thickness * 1.3), joint), ...knee));
    }
  }
  return legs;
}

/** A web weaver: a slim, pale, long-legged spider with dim red eyes, trailing a silk thread up into the dark. */
export function webWeaverModel(): Group {
  const pale = 0xd8d2c0;
  const leg = 0xa89f8a;
  const model = new Group();
  const abdomen = part(lump(0.1), pale);
  abdomen.scale.set(0.8, 0.75, 1.4);
  const mark = part(box(0.03, 0.01, 0.14), 0x8a7f6a);
  model.add(
    spiderLegs(0.16, 0.3, 0.22, 0.4, 0.014, leg),
    at(abdomen, 0, 0.19, -0.13, -0.25),
    at(mark, 0, 0.265, -0.13, -0.25),
    at(part(lump(0.065), pale), 0, 0.16, 0.05),
    at(shinyPart(lump(0.014), 0xff4a3a, 0.7), -0.025, 0.19, 0.1),
    at(shinyPart(lump(0.014), 0xff4a3a, 0.7), 0.025, 0.19, 0.1),
    at(shinyPart(lump(0.01), 0xff4a3a, 0.7), -0.012, 0.205, 0.105),
    at(shinyPart(lump(0.01), 0xff4a3a, 0.7), 0.012, 0.205, 0.105),
    // The thread, from the spinnerets up into the dark, and a little web strung behind.
    at(shinyPart(tube(0.004, 0.004, 0.9, 3), 0xf0f0ff, 0.5), 0, 0.68, -0.27),
  );
  const web = new Group();
  const centre = [0, 0.55, -0.4] as const;
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    web.add(strut(centre, [Math.cos(a) * 0.28, 0.55 + Math.sin(a) * 0.28, -0.4], 0.003, 0xd8d8e8));
  }
  for (const r of [0.1, 0.19, 0.27]) {
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const b = ((i + 1) / 6) * Math.PI * 2;
      web.add(strut([Math.cos(a) * r, 0.55 + Math.sin(a) * r, -0.4], [Math.cos(b) * r, 0.55 + Math.sin(b) * r, -0.4], 0.003, 0xd8d8e8));
    }
  }
  web.traverse((child) => {
    if (child instanceof Mesh) child.material = new MeshPhongMaterial({ color: 0xd8d8e8, emissive: new Color(0x50506a), flatShading: true });
  });
  model.add(web);
  return model;
}

/**
 * The great spider, at the heart of the lair: a huge black spider spreading
 * over about one and a half squares, a pale mark on its back, a cluster of
 * glowing eyes and pale fangs.
 */
export function greatSpiderModel(): Group {
  const black = 0x18171c;
  const joint = 0x2c2a32;
  const pale = 0xd8ccb0;
  const model = new Group();
  const abdomen = part(lump(0.3), black);
  abdomen.scale.set(0.95, 0.75, 1.15);
  const head = part(lump(0.17), black);
  head.scale.set(1, 0.8, 1.05);
  model.add(
    spiderLegs(0.35, 0.68, 0.48, 0.78, 0.035, black, joint),
    at(abdomen, 0, 0.45, -0.3, -0.2),
    at(head, 0, 0.34, 0.08),
    // The pale mark on its back: an hourglass of two diamonds, and spots down the sides.
    at(part(box(0.11, 0.02, 0.11), pale), 0, 0.665, -0.22, -0.15, Math.PI / 4),
    at(part(box(0.08, 0.02, 0.08), pale), 0, 0.64, -0.38, -0.4, Math.PI / 4),
    at(part(lump(0.03), pale), -0.2, 0.56, -0.3),
    at(part(lump(0.03), pale), 0.2, 0.56, -0.3),
    at(part(lump(0.025), pale), -0.16, 0.52, -0.48),
    at(part(lump(0.025), pale), 0.16, 0.52, -0.48),
    // Fangs.
    at(part(cone(0.03, 0.13, 4), pale), -0.05, 0.2, 0.22, Math.PI - 0.3),
    at(part(cone(0.03, 0.13, 4), pale), 0.05, 0.2, 0.22, Math.PI - 0.3),
  );
  const eye = 0xff3a1c;
  const eyes: [number, number, number, number][] = [
    [-0.045, 0.44, 0.22, 0.032],
    [0.045, 0.44, 0.22, 0.032],
    [-0.105, 0.42, 0.19, 0.022],
    [0.105, 0.42, 0.19, 0.022],
    [-0.03, 0.4, 0.24, 0.018],
    [0.03, 0.4, 0.24, 0.018],
    [-0.07, 0.47, 0.18, 0.016],
    [0.07, 0.47, 0.18, 0.016],
  ];
  for (const [x, y, z, r] of eyes) model.add(at(shinyPart(lump(r), eye, 1.0), x, y, z));
  return model;
}

/**
 * A lamp-eater: a fat, dusky moth drawn to light, hovering on wide dark wings
 * with pale eye spots, its gaping maw glowing with the light it has eaten.
 * It dims the lantern.
 */
export function lampEaterModel(): Group {
  const body = 0x2a2430;
  const wing = 0x3a3044;
  const fur = 0x4a4050;
  const maw = 0xffc860;
  const model = new Group();
  const thorax = part(lump(0.11), fur);
  thorax.scale.set(1, 0.9, 1.1);
  const abdomen = part(lump(0.1), body);
  abdomen.scale.set(0.85, 0.8, 1.6);
  model.add(
    at(thorax, 0, 0.55, 0.02),
    at(abdomen, 0, 0.5, -0.17, 0.2),
    // The maw: a ring of dark lips round a glowing throat, opened wide at the front.
    at(part(tube(0.11, 0.08, 0.08, 7), body), 0, 0.56, 0.14, Math.PI / 2 - 0.5),
    at(shinyPart(tube(0.085, 0.04, 0.082, 7), maw, 1.0), 0, 0.565, 0.145, Math.PI / 2 - 0.5),
    at(part(cone(0.014, 0.05, 3), 0xe8e0d0), -0.05, 0.62, 0.17, Math.PI - 0.5),
    at(part(cone(0.014, 0.05, 3), 0xe8e0d0), 0.05, 0.62, 0.17, Math.PI - 0.5),
    at(part(cone(0.014, 0.05, 3), 0xe8e0d0), 0, 0.5, 0.2, -0.5),
    shadow(0.3, 0.7),
    // Feathery antennae.
    at(part(box(0.012, 0.2, 0.05), fur), -0.06, 0.71, 0.08, 0.5, 0, 0.4),
    at(part(box(0.012, 0.2, 0.05), fur), 0.06, 0.71, 0.08, 0.5, 0, -0.4),
  );
  for (const side of [-1, 1]) {
    const w = new Group();
    w.add(
      at(part(box(0.38, 0.015, 0.26), wing), 0.2, 0, 0.02, 0, 0.2, 0),
      at(part(box(0.24, 0.015, 0.18), body), 0.15, 0, -0.16, 0, -0.3, 0),
      at(shinyPart(tube(0.045, 0.045, 0.02, 7), 0xb8b0a0, 0.15), 0.24, 0.006, 0.03),
      at(part(tube(0.02, 0.02, 0.025, 7), body), 0.24, 0.008, 0.03),
    );
    w.position.set(side * 0.06, 0.58, 0);
    w.rotation.set(0, 0, side * 0.35);
    w.scale.x = side;
    model.add(w);
  }
  return model;
}

/**
 * The Gloam: a shapeless darkness that lives only in total dark, near-black
 * and heaped like smoke, with a faint cold edge and two small pale eyes.
 */
export function gloamModel(): Group {
  const dark = 0x050507;
  const edge = 0x2a2c48;
  const model = new Group();
  const heaps: [number, number, number, number, number][] = [
    [0, 0.3, 0, 0.3, 1.0],
    [-0.2, 0.18, 0.05, 0.2, 0.8],
    [0.21, 0.2, -0.02, 0.21, 0.85],
    [0.05, 0.5, -0.05, 0.2, 1.0],
    [-0.1, 0.12, 0.2, 0.15, 0.6],
    [0.14, 0.1, 0.22, 0.13, 0.55],
    [-0.05, 0.14, -0.22, 0.18, 0.7],
    [0.3, 0.07, 0.18, 0.09, 0.6],
    [-0.32, 0.06, -0.1, 0.1, 0.55],
  ];
  const rim = new MeshPhongMaterial({ color: edge, emissive: new Color(0x181a30), side: BackSide, flatShading: true });
  for (const [x, y, z, r, squash] of heaps) {
    const inner = part(blob(r), dark);
    inner.scale.set(1, squash, 1);
    const shell = new Mesh(blob(r * 1.07), rim);
    shell.scale.set(1, squash, 1);
    model.add(at(inner, x, y, z), at(shell, x, y, z));
  }
  // Two small pale eyes, narrowed.
  for (const side of [-1, 1]) {
    const eye = shinyPart(lump(0.028), 0xdde4ee, 0.85);
    eye.scale.set(1.3, 0.55, 0.6);
    model.add(at(eye, side * 0.075, 0.38, 0.31, 0, 0, side * -0.25));
  }
  return model;
}

/** A vampire bat swarm: six small dark bats with red eyes, hovering in a ragged ring round a centre. */
export function batSwarmModel(): Group {
  const fur = 0x2e2228;
  const wing = 0x40262e;
  const model = new Group();
  const bats: [number, number, number, number, number][] = [
    [0, 0.62, 0.05, 0.1, 0.4],
    [-0.24, 0.48, 0.12, 0.6, -0.5],
    [0.25, 0.52, 0.1, -0.5, 0.2],
    [-0.16, 0.74, -0.2, 2.4, 0.6],
    [0.18, 0.78, -0.18, -2.3, -0.3],
    [0.02, 0.4, 0.28, 0.0, -0.1],
    [-0.02, 0.88, -0.02, 3.0, 0.5],
  ];
  for (const [x, y, z, turn, flap] of bats) {
    const bat = new Group();
    const body = part(lump(0.04), fur);
    body.scale.set(0.9, 0.9, 1.2);
    bat.add(
      body,
      at(part(lump(0.028), fur), 0, 0.02, 0.045),
      at(part(cone(0.012, 0.035, 3), fur), -0.015, 0.05, 0.045),
      at(part(cone(0.012, 0.035, 3), fur), 0.015, 0.05, 0.045),
      at(shinyPart(lump(0.007), 0xff2a1a, 1.0), -0.011, 0.025, 0.07),
      at(shinyPart(lump(0.007), 0xff2a1a, 1.0), 0.011, 0.025, 0.07),
    );
    for (const side of [-1, 1]) {
      const w = new Group();
      w.add(
        at(part(box(0.09, 0.008, 0.07), wing), side * 0.045, 0, 0),
        at(part(cone(0.035, 0.08, 3), wing), side * 0.11, 0, -0.01, 0, 0, side * (Math.PI / 2)),
      );
      w.rotation.z = side * flap;
      bat.add(w);
    }
    bat.position.set(x, y, z);
    bat.rotation.y = turn;
    bat.scale.setScalar(1.3);
    model.add(bat);
  }
  model.add(shadow(0.3));
  return model;
}

/** A piercer: a stony cone hanging point down from the ceiling, high above the floor, one half-lidded yellow eye peering out. */
export function piercerModel(): Group {
  const stone = 0x5e5850;
  const darker = 0x47423c;
  const model = new Group();
  model.add(
    at(part(cone(0.17, 0.5, 6), stone), 0, 1.05, 0, Math.PI),
    at(part(cone(0.12, 0.28, 6), darker), 0.03, 0.88, 0.02, Math.PI, 0.5),
    at(part(tube(0.2, 0.17, 0.12, 6), darker), 0, 1.33, 0),
    at(part(lump(0.1), stone), 0.12, 1.38, -0.05),
    at(part(lump(0.08), darker), -0.12, 1.37, 0.06),
    // The eye, with a stony lid over it.
    at(shinyPart(lump(0.035), 0xe8d040, 0.7), 0, 1.13, 0.125),
    at(part(box(0.09, 0.03, 0.05), darker), 0, 1.16, 0.125, 0.3),
    shadow(0.14),
  );
  return model;
}

/**
 * A lurker above: a flat, ray-like creature clinging to the ceiling, hung
 * high. Broad wings droop at their tips, a pale belly fringe and feelers hang
 * from the front edge round a long red mouth, and a whip tail trails behind.
 */
export function lurkerAboveModel(): Group {
  const top = 0x3a3632;
  const mottle = 0x4c4640;
  const belly = 0x8a7e70;
  const model = new Group();
  const body = part(lump(0.32), top);
  body.scale.set(1.0, 0.18, 1.05);
  const under = part(lump(0.3), belly);
  under.scale.set(0.95, 0.12, 1.0);
  model.add(at(body, 0, 1.2, 0), at(under, 0, 1.17, 0.01));
  // Wings: flattened cones out to each side, drooping at the tips.
  for (const side of [-1, 1]) {
    const wing = part(cone(0.22, 0.32, 4), top);
    wing.scale.set(1, 1, 0.2);
    model.add(at(wing, side * 0.38, 1.15, 0, Math.PI / 2, 0, side * (-Math.PI / 2 + 0.35)));
    const fold = part(cone(0.18, 0.26, 4), belly);
    fold.scale.set(1, 1, 0.12);
    model.add(at(fold, side * 0.36, 1.13, 0, Math.PI / 2, 0, side * (-Math.PI / 2 + 0.35)));
  }
  // Mottled spots on the back and two dull eyes.
  model.add(
    at(part(lump(0.05), mottle), -0.12, 1.25, -0.1),
    at(part(lump(0.04), mottle), 0.14, 1.25, -0.14),
    at(part(lump(0.035), mottle), 0.03, 1.255, -0.2),
    at(shinyPart(lump(0.028), 0xd0e070, 0.6), -0.1, 1.25, 0.2),
    at(shinyPart(lump(0.028), 0xd0e070, 0.6), 0.1, 1.25, 0.2),
  );
  // The hanging front edge: a pale fringe, feelers and the mouth.
  model.add(
    at(part(box(0.44, 0.1, 0.03), belly), 0, 1.11, 0.3, -0.25),
    at(part(box(0.36, 0.035, 0.02), 0x6a1a1c), 0, 1.09, 0.32, -0.25),
  );
  for (let i = 0; i < 5; i += 1) {
    const x = -0.2 + i * 0.1;
    model.add(at(part(cone(0.016, 0.2 - Math.abs(x) * 0.3, 4), belly), x, 0.98, 0.3 + Math.abs(x) * -0.1, Math.PI + 0.15));
  }
  model.add(strut([0, 1.19, -0.32], [0.08, 1.1, -0.62], 0.025, top), at(part(cone(0.03, 0.08, 4), top), 0.1, 1.06, -0.66, 0, 0, Math.PI - 0.6), shadow(0.4, 0.8));
  return model;
}

/**
 * A trapper: lies flat like a floor slab, in the floor's own colour, a little
 * raised, with a faint lip of a mouth along its front edge and teeth just
 * showing. `floor` is the floor colour of the place it lies in.
 */
export function trapperModel(floor: ColorRepresentation = 0x6f7a86): Group {
  const model = new Group();
  const base = new Color(floor);
  const shade = base.clone().multiplyScalar(0.8);
  const half = (0.92 * Math.SQRT2) / 2;
  const slab = part(new CylinderGeometry(half * 0.88, half, 0.06, 4, 1), base);
  slab.rotation.y = Math.PI / 4;
  const hump = part(new CylinderGeometry(half * 0.55, half * 0.8, 0.03, 4, 1), base);
  hump.rotation.y = Math.PI / 4;
  slab.position.y = 0.03;
  hump.position.y = 0.075;
  model.add(slab, hump);
  // The mouth: a dark seam just in from the front edge, with small teeth.
  model.add(
    at(part(box(0.7, 0.012, 0.025), 0x2a1416), 0, 0.058, 0.36),
    at(part(box(0.7, 0.02, 0.02), shade), 0, 0.06, 0.385),
  );
  for (let i = 0; i < 9; i += 1) {
    model.add(at(part(cone(0.012, 0.03, 3), 0xd8ccb0), -0.32 + i * 0.08, 0.072, 0.365));
  }
  // Two faint slits for eyes.
  model.add(
    at(shinyPart(box(0.06, 0.006, 0.012), 0xb0a070, 0.3), -0.14, 0.091, 0.14),
    at(shinyPart(box(0.06, 0.006, 0.012), 0xb0a070, 0.3), 0.14, 0.091, 0.14),
  );
  return model;
}

/** A black pudding: a glossy black blob, heaped and spreading, with a few bubbles rising from it. */
export function blackPuddingModel(): Group {
  const black = 0x0c0c12;
  const sheen = 0x24242e;
  const model = new Group();
  const heaps: [number, number, number, number, number][] = [
    [0, 0.17, 0, 0.3, 0.6],
    [0.06, 0.3, -0.04, 0.18, 0.9],
    [-0.24, 0.07, 0.12, 0.14, 0.5],
    [0.27, 0.06, 0.08, 0.13, 0.5],
    [0.05, 0.05, 0.3, 0.12, 0.45],
    [-0.15, 0.06, -0.24, 0.13, 0.5],
  ];
  for (const [x, y, z, r, squash] of heaps) {
    const m = gloss(blob(r), black);
    m.scale.set(1, squash, 1);
    model.add(at(m, x, y, z));
  }
  const bubbles: [number, number, number, number][] = [
    [-0.1, 0.33, 0.1, 0.035],
    [0.12, 0.44, 0.04, 0.025],
    [0.17, 0.25, 0.16, 0.03],
    [-0.02, 0.56, -0.02, 0.018],
  ];
  for (const [x, y, z, r] of bubbles) model.add(at(gloss(blob(r), sheen), x, y, z));
  return model;
}

/**
 * A xorn: a stony barrel on three stubby legs, three clawed arms round its
 * middle, three eyes, and a toothed mouth on top. It walks through rock and
 * eats gems: one is held in a claw.
 */
export function xornModel(): Group {
  const stone = 0x7a6e5e;
  const band = 0x5e5446;
  const model = new Group();
  model.add(
    at(part(tube(0.22, 0.24, 0.42, 9), stone), 0, 0.33, 0),
    at(part(tube(0.245, 0.245, 0.05, 9), band), 0, 0.24, 0),
    at(part(tube(0.235, 0.235, 0.05, 9), band), 0, 0.44, 0),
    at(part(tube(0.18, 0.22, 0.06, 9), band), 0, 0.57, 0),
    // The mouth on top: a dark pit ringed with teeth.
    at(part(tube(0.13, 0.13, 0.02, 9), 0x1e1612), 0, 0.6, 0),
  );
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2;
    model.add(at(part(cone(0.025, 0.07, 3), 0xe0d8c4), Math.sin(a) * 0.14, 0.62, Math.cos(a) * 0.14, -Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6));
  }
  // Three legs, three arms and three eyes, a third of a turn apart, one arm facing south.
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    const s = Math.sin(a);
    const c = Math.cos(a);
    const legA = a + Math.PI / 3;
    model.add(at(part(box(0.1, 0.14, 0.1), band), Math.sin(legA) * 0.15, 0.07, Math.cos(legA) * 0.15, 0, legA));
    const shoulder = [s * 0.22, 0.4, c * 0.22] as const;
    const elbow = [s * 0.36, 0.32, c * 0.36] as const;
    const hand = [s * 0.4, 0.2, c * 0.4] as const;
    model.add(
      at(part(lump(0.05), band), ...shoulder),
      strut(shoulder, elbow, 0.04, stone),
      strut(elbow, hand, 0.035, stone),
      at(part(cone(0.02, 0.08, 3), 0xd8ccb0), hand[0] - c * 0.03 + s * 0.02, hand[1] - 0.04, hand[2] + s * 0.03 + c * 0.02, Math.PI),
      at(part(cone(0.02, 0.08, 3), 0xd8ccb0), hand[0] + c * 0.03 + s * 0.02, hand[1] - 0.04, hand[2] - s * 0.03 + c * 0.02, Math.PI),
    );
    const eyeA = a + Math.PI / 3;
    model.add(at(shinyPart(lump(0.03), 0xf0a030, 0.6), Math.sin(eyeA) * 0.22, 0.52, Math.cos(eyeA) * 0.22));
  }
  model.add(at(shinyPart(lump(0.05), 0x3aa0ff, 0.4), 0, 0.17, 0.45));
  return model;
}

/** A mimic, posing as a treasure chest: iron-banded wood with a brass lock, but the lid is just open on a row of teeth and a glint of eyes. */
export function mimicModel(): Group {
  const wood = 0x6a4424;
  const iron = 0x3a3a40;
  const brass = 0xc9a227;
  const tooth = 0xe8e0cc;
  const model = new Group();
  model.add(
    at(part(box(0.5, 0.22, 0.34), wood), 0, 0.11, 0),
    at(part(box(0.52, 0.03, 0.36), iron), 0, 0.03, 0),
    at(part(box(0.04, 0.23, 0.355), iron), -0.17, 0.115, 0),
    at(part(box(0.04, 0.23, 0.355), iron), 0.17, 0.115, 0),
    // The dark inside, with a red glint of eyes.
    at(part(box(0.46, 0.02, 0.3), 0x1a0c0c), 0, 0.225, 0),
    at(shinyPart(lump(0.018), 0xff3020, 1.0), -0.08, 0.235, 0.05),
    at(shinyPart(lump(0.018), 0xff3020, 1.0), 0.08, 0.235, 0.05),
  );
  // Lower teeth along the front rim.
  for (let i = 0; i < 8; i += 1) model.add(at(part(cone(0.018, 0.05, 3), tooth), -0.2 + i * 0.057, 0.245, 0.16));
  // The lid, hinged at the back and lifted a little, with upper teeth hanging from its edge.
  const lid = new Group();
  const top = part(new CylinderGeometry(0.17, 0.17, 0.5, 6, 1, false, 0, Math.PI), wood);
  top.rotation.set(0, Math.PI / 2, Math.PI / 2);
  lid.add(
    at(part(box(0.5, 0.02, 0.34), wood), 0, 0.01, 0.17),
    at(top, 0, 0.0, 0.17),
    at(part(box(0.04, 0.02, 0.36), iron), -0.17, 0.012, 0.17),
    at(part(box(0.04, 0.02, 0.36), iron), 0.17, 0.012, 0.17),
    at(shinyPart(box(0.07, 0.08, 0.03), brass, 0.1), 0, -0.02, 0.345),
    at(part(box(0.02, 0.03, 0.01), 0x1a1208), 0, -0.03, 0.362),
  );
  top.scale.set(1, 1, 1);
  for (let i = 0; i < 7; i += 1) lid.add(at(part(cone(0.018, 0.06, 3), tooth), -0.17 + i * 0.057, -0.03, 0.32, Math.PI));
  lid.position.set(0, 0.22, -0.17);
  lid.rotation.x = -0.3;
  model.add(lid);
  return model;
}
