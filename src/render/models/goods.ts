import { Color, CylinderGeometry, Group, TorusGeometry, type BufferGeometry, type ColorRepresentation } from 'three';
import type { Palette } from '../../lab/lookSettings';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';

/**
 * The other finds, the traps and the shop furniture, generated in code.
 * Items lie small on the floor, centred on their square. Traps fill their
 * square, with the floor's top at y = 0, in the palette's stone colours.
 */

// ---------------------------------------------------------------- shared

/** A ring lying flat, such as a finger ring, a chain loop or a coil of rope. */
const flatRing = (radius: number, thickness: number, sides = 4, round = 10): BufferGeometry => {
  const geometry = new TorusGeometry(radius, thickness, sides, round);
  geometry.rotateX(Math.PI / 2);
  return geometry;
};

/** A three-sided block lying on a long face: a wedge, such as cheese. */
const wedge = (radius: number, length: number): BufferGeometry => new CylinderGeometry(radius, radius, length, 3);

const CORK = 0x8a6a40;
const GLASS = 0xcfe8ff;
const BRASS = 0xc9a227;
const GOLD = 0xf2c230;
const SILVER = 0xd8dde2;
const IRON = 0x6e737a;
const DARK_IRON = 0x34373c;
const WOOD = 0x8a6036;
const DARK_WOOD = 0x5a3a20;
const PAPER = 0xe8dcb8;
const INK = 0x3a2e28;

// ---------------------------------------------------------------- potions

/** The liquid colour every potion shape is built in, swapped for each unidentified look. */
export const POTION_LIQUID = 0x3fa0ff;
const LIQUID_GLOW = 0.4;

/** A round flask: a ball of glowing liquid with a short glass neck and a cork. */
export function roundFlaskModel(): Group {
  const model = new Group();
  const body = shinyPart(lump(0.1), POTION_LIQUID, LIQUID_GLOW, 90);
  body.scale.set(1, 0.95, 1);
  model.add(
    at(body, 0, 0.1, 0),
    at(shinyPart(tube(0.03, 0.04, 0.08, 6), GLASS, 0.1, 90), 0, 0.22, 0),
    at(part(tube(0.036, 0.03, 0.045, 6), CORK), 0, 0.28, 0),
  );
  return model;
}

/** A tall thin vial with a lip and a cork: reads as a stick of colour. */
export function tallVialModel(): Group {
  const model = new Group();
  model.add(
    at(shinyPart(tube(0.045, 0.04, 0.22, 6), POTION_LIQUID, LIQUID_GLOW, 90), 0, 0.11, 0),
    at(shinyPart(tube(0.045, 0.045, 0.05, 6), GLASS, 0.1, 90), 0, 0.245, 0),
    at(shinyPart(tube(0.056, 0.056, 0.015, 6), GLASS, 0.1, 90), 0, 0.272, 0),
    at(part(tube(0.034, 0.028, 0.05, 6), CORK), 0, 0.3, 0),
  );
  return model;
}

/** A square bottle with sloping shoulders, a neck and a cork. */
export function squareBottleModel(): Group {
  const model = new Group();
  const shoulders = shinyPart(tube(0.035, 0.1, 0.05, 4), POTION_LIQUID, LIQUID_GLOW, 90);
  model.add(
    at(shinyPart(box(0.14, 0.15, 0.14), POTION_LIQUID, LIQUID_GLOW, 90), 0, 0.075, 0),
    at(shoulders, 0, 0.175, 0, 0, Math.PI / 4),
    at(shinyPart(tube(0.028, 0.028, 0.06, 6), GLASS, 0.1, 90), 0, 0.225, 0),
    at(part(box(0.06, 0.04, 0.06), CORK), 0, 0.27, 0),
  );
  model.rotation.y = 0.3;
  return model;
}

/** A squat glass jug with a loop handle and a stopper on a wide mouth. */
export function stopperedJugModel(): Group {
  const model = new Group();
  model.add(
    at(shinyPart(tube(0.1, 0.085, 0.1, 8), POTION_LIQUID, LIQUID_GLOW, 90), 0, 0.05, 0),
    at(shinyPart(tube(0.055, 0.1, 0.07, 8), POTION_LIQUID, LIQUID_GLOW, 90), 0, 0.135, 0),
    at(shinyPart(tube(0.045, 0.05, 0.04, 8), GLASS, 0.1, 90), 0, 0.19, 0),
    at(part(tube(0.05, 0.04, 0.035, 6), CORK), 0, 0.225, 0),
    at(part(lump(0.03), CORK), 0, 0.255, 0),
    // The handle: a flat loop on the right side.
    at(shinyPart(new TorusGeometry(0.05, 0.013, 4, 8, Math.PI), GLASS, 0.1, 90), 0.09, 0.12, 0, 0, 0, -Math.PI / 2),
  );
  model.rotation.y = -0.5;
  return model;
}

// ---------------------------------------------------------------- scrolls

/** The seal colour of the base scroll, swapped for each label. */
export const SCROLL_SEAL = 0xb03030;
/** The ribbon colour of the base scroll, swapped for each label. */
export const SCROLL_RIBBON = 0x8a2020;

/** A rolled scroll lying on the floor, tied with a ribbon and closed with a wax seal on top. */
export function rolledScrollModel(): Group {
  const model = new Group();
  const seal = part(tube(0.04, 0.045, 0.02, 7), SCROLL_SEAL);
  model.add(
    at(part(tube(0.055, 0.055, 0.32, 6), PAPER), 0, 0.055, 0, 0, 0, Math.PI / 2),
    at(part(tube(0.04, 0.04, 0.33, 6), 0xc8b890), 0, 0.055, 0, 0, 0, Math.PI / 2),
    at(part(tube(0.06, 0.06, 0.035, 6), SCROLL_RIBBON), 0, 0.055, 0, 0, 0, Math.PI / 2),
    at(part(box(0.025, 0.01, 0.09), SCROLL_RIBBON), 0.02, 0.005, 0.08, 0, 0.3),
    at(seal, 0, 0.115, 0.01),
  );
  model.rotation.y = 0.4;
  return model;
}

/** An open scroll: a flat sheet with lines of writing, its ends curled into rolls. */
export function openScrollModel(): Group {
  const model = new Group();
  model.add(
    at(part(box(0.26, 0.008, 0.3), PAPER), 0, 0.012, 0),
    at(part(tube(0.035, 0.035, 0.3, 6), PAPER), 0, 0.035, -0.17, 0, 0, Math.PI / 2),
    at(part(tube(0.03, 0.03, 0.3, 6), PAPER), 0, 0.03, 0.165, 0, 0, Math.PI / 2),
    at(part(box(0.05, 0.004, 0.05), SCROLL_SEAL), 0.085, 0.018, 0.1),
  );
  for (let i = 0; i < 5; i++) {
    const width = i === 4 ? 0.1 : 0.18 - (i % 2) * 0.03;
    model.add(at(part(box(width, 0.004, 0.014), INK), -0.02 - (0.18 - width) / 2, 0.018, -0.1 + i * 0.045));
  }
  model.rotation.y = 0.5;
  return model;
}

// ---------------------------------------------------------------- wands

/** What a wand is made of, and the shape and colour of its tip. */
export interface WandLook {
  readonly shaft: number;
  /** Metal and crystal shafts shine. */
  readonly shiny: boolean;
  readonly band: number;
  readonly tip: number;
  readonly tipShape: 'orb' | 'crystal' | 'knob';
}

/** The ten unidentified wand looks, one per wand type. */
export const WAND_LOOKS: Readonly<Record<string, WandLook>> = {
  oak: { shaft: 0x9a6a3a, shiny: false, band: BRASS, tip: 0xffb347, tipShape: 'orb' },
  ebony: { shaft: 0x2a2220, shiny: false, band: SILVER, tip: 0xe8f4ff, tipShape: 'crystal' },
  iron: { shaft: IRON, shiny: true, band: DARK_IRON, tip: 0xff4030, tipShape: 'knob' },
  copper: { shaft: 0xb8693a, shiny: true, band: 0x6fb898, tip: 0x5cff9a, tipShape: 'crystal' },
  crystal: { shaft: 0xbfe8ff, shiny: true, band: SILVER, tip: 0x9fd8ff, tipShape: 'crystal' },
  bone: { shaft: 0xe8dcc0, shiny: false, band: 0x6a4a30, tip: 0xb060ff, tipShape: 'orb' },
  silver: { shaft: 0xd0d6dc, shiny: true, band: GOLD, tip: 0x3f7dff, tipShape: 'crystal' },
  brass: { shaft: BRASS, shiny: true, band: DARK_WOOD, tip: 0x30e0d0, tipShape: 'orb' },
  jade: { shaft: 0x4f9f6f, shiny: true, band: GOLD, tip: 0xfff07a, tipShape: 'knob' },
  yew: { shaft: 0x7a3a22, shiny: false, band: IRON, tip: 0xff3a8a, tipShape: 'crystal' },
};

/**
 * A wand lying on the floor: a tapering rod with a band at the grip and a
 * glowing tip. Look for the colour of the rod and the shape of the tip.
 */
export function wandModel(look: WandLook): Group {
  const model = new Group();
  const make = (geometry: BufferGeometry, colour: number): ReturnType<typeof part> =>
    look.shiny ? shinyPart(geometry, colour, look.shaft === 0xbfe8ff ? 0.25 : 0, 70) : part(geometry, colour);
  // Built along x, the grip to the west and the tip to the east.
  model.add(
    at(make(tube(0.018, 0.026, 0.42, 6), look.shaft), 0, 0.028, 0, 0, 0, Math.PI / 2),
    at(shinyPart(tube(0.031, 0.031, 0.04, 6), look.band, 0, 60), -0.13, 0.028, 0, 0, 0, Math.PI / 2),
    at(shinyPart(tube(0.031, 0.031, 0.02, 6), look.band, 0, 60), -0.2, 0.028, 0, 0, 0, Math.PI / 2),
  );
  if (look.tipShape === 'orb') {
    model.add(at(shinyPart(lump(0.04), look.tip, 0.7, 120), 0.23, 0.04, 0));
  } else if (look.tipShape === 'crystal') {
    model.add(at(shinyPart(cone(0.03, 0.1, 5), look.tip, 0.7, 120), 0.25, 0.028, 0, 0, 0, -Math.PI / 2));
  } else {
    model.add(
      at(shinyPart(tube(0.034, 0.024, 0.04, 6), look.band, 0, 60), 0.215, 0.032, 0, 0, 0, Math.PI / 2),
      at(shinyPart(lump(0.028), look.tip, 0.7, 120), 0.245, 0.034, 0),
    );
  }
  model.rotation.y = 0.55;
  return model;
}

// ---------------------------------------------------------------- rings

/** What a ring is made of, and its stone, if it has one. */
export interface RingLook {
  readonly metal: number;
  readonly stone?: number;
}

/** A finger ring lying flat: a thick band with a raised stone in a setting. Small, but the stone glints. */
export function ringModel(look: RingLook): Group {
  const model = new Group();
  model.add(at(shinyPart(flatRing(0.055, 0.016, 5, 10), look.metal, 0, 90), 0, 0.016, 0));
  if (look.stone !== undefined) {
    model.add(
      at(shinyPart(tube(0.03, 0.022, 0.025, 6), look.metal, 0, 90), 0, 0.03, 0.055),
      at(shinyPart(lump(0.026), look.stone, 0.35, 160), 0, 0.052, 0.055),
    );
  } else {
    // A plain band is shown thicker, with a ridge round it.
    model.add(at(shinyPart(flatRing(0.055, 0.009, 4, 10), look.metal, 0, 90), 0, 0.032, 0));
  }
  // Drawn a little over life size, so it reads on the floor.
  model.scale.setScalar(1.3);
  return model;
}

// ---------------------------------------------------------------- books

/** The cover colour of the base book, swapped for variants. */
export const BOOK_COVER = 0x8a2a2a;
const PAGES = 0xf0e6cc;

/** A closed book lying flat: a coloured cover, cream page edges and a gold band on the spine. */
export function closedBookModel(): Group {
  const model = new Group();
  model.add(
    at(part(box(0.22, 0.016, 0.28), BOOK_COVER), 0, 0.008, 0),
    at(part(box(0.2, 0.04, 0.26), PAGES), 0.008, 0.036, 0),
    at(part(box(0.22, 0.016, 0.28), BOOK_COVER), 0, 0.064, 0),
    at(part(box(0.024, 0.072, 0.28), BOOK_COVER), -0.105, 0.036, 0),
    at(shinyPart(box(0.12, 0.004, 0.04), GOLD, 0.1, 90), 0.01, 0.074, -0.04),
  );
  model.rotation.y = 0.35;
  return model;
}

/** A thick old tome: a deep book with brass corners and a clasp across the pages. */
export function thickTomeModel(): Group {
  const model = new Group();
  const leather = 0x3a2a4a;
  model.add(
    at(part(box(0.26, 0.022, 0.32), leather), 0, 0.011, 0),
    at(part(box(0.24, 0.1, 0.3), PAGES), 0.008, 0.072, 0),
    at(part(box(0.26, 0.022, 0.32), leather), 0, 0.133, 0),
    at(part(box(0.03, 0.144, 0.32), leather), -0.125, 0.072, 0),
    // The clasp, from the top cover over the page edge.
    at(shinyPart(box(0.05, 0.008, 0.05), BRASS, 0, 90), 0.11, 0.146, 0),
    at(shinyPart(box(0.012, 0.09, 0.05), BRASS, 0, 90), 0.136, 0.1, 0),
    at(shinyPart(lump(0.025), 0xd02040, 0.3, 140), 0, 0.15, 0),
  );
  for (const [x, z] of [[0.11, 0.14], [0.11, -0.14], [-0.11, 0.14], [-0.11, -0.14]] as const) {
    model.add(at(shinyPart(box(0.05, 0.03, 0.05), BRASS, 0, 90), x, 0.135, z));
  }
  model.rotation.y = -0.3;
  return model;
}

/** An open book lying flat: two fanned page blocks on a spread cover, with lines of writing. */
export function openBookModel(): Group {
  const model = new Group();
  model.add(at(part(box(0.42, 0.014, 0.28), BOOK_COVER), 0, 0.007, 0));
  for (const side of [-1, 1] as const) {
    model.add(at(part(box(0.19, 0.03, 0.26), PAGES), side * 0.1, 0.028, 0, 0, 0, side * -0.12));
    for (let i = 0; i < 4; i++) {
      model.add(at(part(box(0.13, 0.004, 0.012), INK), side * 0.1, 0.051, -0.08 + i * 0.05, 0, 0, side * -0.12));
    }
  }
  model.add(at(part(box(0.012, 0.004, 0.2), 0xb03030), 0.02, 0.018, 0.1, 0, 0.2));
  model.rotation.y = 0.15;
  return model;
}

// ---------------------------------------------------------------- the touchstone and kit

/** The touchstone: a smooth, flat, near-black stone with a bright streak of gold rubbed across its top. */
export function touchstoneModel(): Group {
  const model = new Group();
  const stone = 0x24262c;
  const body = shinyPart(tube(0.13, 0.14, 0.05, 8), stone, 0, 40);
  body.scale.set(1, 1, 0.75);
  const top = shinyPart(tube(0.1, 0.13, 0.025, 8), stone, 0, 40);
  top.scale.set(1, 1, 0.75);
  model.add(at(body, 0, 0.025, 0), at(top, 0, 0.0625, 0));
  // Three short rubs of gold, as if a gem had been tried on it.
  model.add(
    at(shinyPart(box(0.1, 0.006, 0.018), GOLD, 0.35, 120), -0.01, 0.077, -0.015, 0, 0.35),
    at(shinyPart(box(0.07, 0.006, 0.014), GOLD, 0.35, 120), 0.02, 0.077, 0.02, 0, 0.25),
    at(shinyPart(box(0.04, 0.006, 0.01), 0xfff0a0, 0.35, 120), -0.035, 0.077, 0.04, 0, 0.4),
  );
  model.rotation.y = 0.3;
  return model;
}

/** A spare lantern standing on the floor: an iron frame round a glowing core, with a cap and a carrying ring. */
export function lanternModel(): Group {
  const model = new Group();
  const frame = 0x2a2420;
  model.add(
    at(part(box(0.15, 0.03, 0.15), frame), 0, 0.015, 0),
    at(shinyPart(box(0.11, 0.14, 0.11), 0xffd27a, 1.0), 0, 0.1, 0),
    at(part(box(0.15, 0.025, 0.15), frame), 0, 0.18, 0),
    at(part(tube(0.02, 0.09, 0.06, 4), frame), 0, 0.22, 0, 0, Math.PI / 4),
    at(part(new TorusGeometry(0.035, 0.008, 4, 8), frame), 0, 0.275, 0),
  );
  for (const [x, z] of [[-0.065, -0.065], [0.065, -0.065], [-0.065, 0.065], [0.065, 0.065]] as const) {
    model.add(at(part(box(0.02, 0.14, 0.02), frame), x, 0.1, z));
  }
  model.rotation.y = 0.4;
  return model;
}

/** A flask of lantern oil: a tin can with a long spout and an amber window showing the oil inside. */
export function oilFlaskModel(): Group {
  const model = new Group();
  const tin = 0x9aa0a6;
  model.add(
    at(shinyPart(tube(0.08, 0.08, 0.14, 8), tin, 0, 50), 0, 0.07, 0),
    at(shinyPart(tube(0.03, 0.08, 0.04, 8), tin, 0, 50), 0, 0.16, 0),
    at(shinyPart(box(0.08, 0.07, 0.02), 0xe09a20, 0.45, 110), 0, 0.075, 0.072),
    at(shinyPart(tube(0.01, 0.016, 0.14, 5), tin, 0, 50), 0.06, 0.2, 0, 0, 0, -0.9),
    at(part(tube(0.03, 0.03, 0.02, 6), DARK_IRON), 0, 0.19, 0),
    // The handle, over the top.
    at(part(new TorusGeometry(0.05, 0.01, 4, 8, Math.PI), DARK_IRON), -0.03, 0.17, 0, 0, Math.PI / 2, 0),
  );
  return model;
}

/** Rations: a round loaf, a wedge of cheese and a small tied sack. */
export function rationsModel(): Group {
  const model = new Group();
  const loaf = part(lump(0.1), 0xb87a3a);
  loaf.scale.set(1.3, 0.65, 0.9);
  const sack = part(lump(0.08), 0xb8a070);
  sack.scale.set(1, 1.15, 1);
  model.add(
    at(loaf, -0.08, 0.06, 0.05),
    at(part(box(0.1, 0.012, 0.02), 0x8a5426), -0.08, 0.12, 0.05, 0, 0.6),
    at(part(box(0.1, 0.012, 0.02), 0x8a5426), -0.04, 0.115, 0.08, 0, 0.6),
    at(part(wedge(0.065, 0.08), 0xf0c840), 0.11, 0.0325, 0.11, 0, 0.5, Math.PI / 2),
    at(sack, 0.08, 0.085, -0.1),
    at(part(tube(0.025, 0.035, 0.04, 6), 0xb8a070), 0.08, 0.19, -0.1),
    at(part(tube(0.04, 0.04, 0.015, 6), 0x6a4a30), 0.08, 0.175, -0.1),
  );
  return model;
}

/** A leather pouch of gems: a drawstring bag, open at the neck, with bright stones spilling out. */
export function gemPouchModel(): Group {
  const model = new Group();
  const leather = 0x7a4a2a;
  const bag = part(lump(0.1), leather);
  bag.scale.set(1.1, 0.85, 1);
  model.add(
    at(bag, 0, 0.085, 0),
    at(part(tube(0.06, 0.045, 0.05, 7), leather), 0.02, 0.17, 0, 0, 0, -0.5),
    at(part(tube(0.05, 0.05, 0.015, 7), 0xd8c090), 0.008, 0.155, 0, 0, 0, -0.5),
    at(shinyPart(lump(0.03), 0xff2f6a, 0.3, 200), 0.12, 0.025, 0.06),
    at(shinyPart(lump(0.026), 0x2fd0ff, 0.3, 200), 0.16, 0.022, -0.02),
    at(shinyPart(lump(0.024), 0x50ff80, 0.3, 200), 0.09, 0.02, 0.12),
  );
  return model;
}

/** An iron key lying flat: a round bow, a long shank and a toothed bit. */
export function keyModel(): Group {
  const model = new Group();
  model.add(
    at(shinyPart(flatRing(0.045, 0.014, 4, 8), IRON, 0, 50), -0.13, 0.014, 0),
    at(shinyPart(box(0.2, 0.024, 0.024), IRON, 0, 50), 0, 0.014, 0),
    at(shinyPart(box(0.02, 0.03, 0.03), IRON, 0, 50), -0.075, 0.016, 0),
    at(shinyPart(box(0.03, 0.022, 0.06), IRON, 0, 50), 0.085, 0.013, 0.035),
    at(shinyPart(box(0.018, 0.022, 0.04), IRON, 0, 50), 0.05, 0.013, 0.025),
  );
  model.rotation.y = -0.5;
  model.scale.setScalar(1.4);
  return model;
}

/** A coil of rope lying flat, its loose end trailing off across the floor. */
export function ropeCoilModel(): Group {
  const model = new Group();
  const rope = 0xc8a46a;
  const darker = 0xa8844a;
  for (let i = 0; i < 4; i++) {
    model.add(at(part(flatRing(0.14 - i * 0.008, 0.026, 5, 12), i % 2 === 0 ? rope : darker), 0, 0.026 + i * 0.042, 0, 0, i * 0.4));
  }
  model.add(
    // The loose end, lying on the floor and running off to the south-east.
    at(part(tube(0.024, 0.024, 0.2, 5), rope), 0.16, 0.024, 0.16, Math.PI / 2, 0, -Math.PI / 4),
    at(part(lump(0.03), darker), 0.23, 0.026, 0.23),
  );
  return model;
}

// ---------------------------------------------------------------- the amulet

/**
 * The Amulet of Yoblled, fortune itself: a golden sunburst pendant with a
 * glowing heart-shaped gem, ringed by small stones, lying tilted on its coiled
 * chain. The most precious thing in the game, so it is bright, golden and
 * glows of its own.
 */
export function amuletModel(): Group {
  const model = new Group();
  const gold = 0xffc830;
  const heart = 0xff2a5a;
  // The chain, coiled loosely on the floor behind the pendant, and rising to its bail.
  model.add(
    at(shinyPart(flatRing(0.13, 0.012, 4, 14), gold, 0.2, 120), -0.02, 0.012, -0.24),
    at(shinyPart(flatRing(0.1, 0.012, 4, 14), gold, 0.2, 120), 0.05, 0.03, -0.22),
    at(shinyPart(tube(0.01, 0.01, 0.24, 4), gold, 0.2, 120), 0, 0.122, -0.158, 0.36),
  );
  // The pendant, built standing in the x-y plane, then tipped back to face the camera.
  const pendant = new Group();
  const disc = shinyPart(tube(0.15, 0.15, 0.035, 12), gold, 0.3, 140);
  const inner = shinyPart(tube(0.11, 0.12, 0.02, 12), 0xffe070, 0.35, 160);
  pendant.add(at(disc, 0, 0, 0, Math.PI / 2), at(inner, 0, 0, 0.022, Math.PI / 2));
  // The sunburst: twelve rays round the rim, long and short in turn.
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const length = i % 2 === 0 ? 0.08 : 0.05;
    const reach = 0.15 + length / 2 - 0.005;
    pendant.add(at(shinyPart(cone(0.025, length, 4), gold, 0.3, 140), Math.sin(angle) * reach, Math.cos(angle) * reach, 0, 0, 0, -angle));
  }
  // Six small stones round the inner ring.
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
    pendant.add(at(shinyPart(lump(0.018), i % 2 === 0 ? 0x40e0ff : 0x60ff90, 0.6, 200), Math.sin(angle) * 0.125, Math.cos(angle) * 0.125, 0.028));
  }
  // The heart gem: two round lobes over a point, standing proud and glowing hard.
  const lobe = (x: number): ReturnType<typeof shinyPart> => {
    const ball = shinyPart(lump(0.045), heart, 0.85, 220);
    ball.scale.set(1, 1, 0.8);
    return at(ball, x, 0.025, 0.05);
  };
  pendant.add(lobe(-0.035), lobe(0.035), at(shinyPart(cone(0.065, 0.09, 4), heart, 0.85, 220), 0, -0.035, 0.05, 0, Math.PI / 4, Math.PI));
  pendant.children.at(-1)?.scale.set(1.1, 1, 0.65);
  // The bail, where the chain goes through.
  pendant.add(at(shinyPart(new TorusGeometry(0.03, 0.012, 4, 8), gold, 0.3, 140), 0, 0.21, 0, 0, Math.PI / 2));
  const tilt = 1.0;
  pendant.rotation.x = -tilt;
  pendant.position.set(0, 0.23 * Math.cos(tilt) * 0.72 + 0.03, 0.06);
  model.add(pendant);
  return model;
}

// ---------------------------------------------------------------- mushrooms

/** One mushroom: a stem and a domed cap. */
function mushroom(stem: ColorRepresentation, cap: ColorRepresentation, height: number, width: number, glow: number): Group {
  const model = new Group();
  model.add(
    at(part(tube(width * 0.22, width * 0.3, height, 6), stem), 0, height / 2, 0),
    at(shinyPart(tube(width * 0.35, width, width * 0.45, 7), cap, glow, 60), 0, height + width * 0.15, 0),
    at(shinyPart(tube(0.001, width * 0.35, width * 0.2, 7), cap, glow, 60), 0, height + width * 0.47, 0),
  );
  return model;
}

/** A cluster of glowing mushrooms on a clump of dark earth: pale stems and pale green caps that give light. */
export function glowingMushroomModel(): Group {
  const model = new Group();
  const stem = 0xe0f0e0;
  const cap = 0x7fffc8;
  const soil = part(lump(0.12), 0x3a3028);
  soil.scale.set(1.3, 0.35, 1.1);
  model.add(at(soil, 0, 0.02, 0));
  const big = mushroom(stem, cap, 0.18, 0.09, 0.9);
  const mid = mushroom(stem, cap, 0.12, 0.07, 0.9);
  const small = mushroom(stem, cap, 0.07, 0.05, 0.9);
  const tiny = mushroom(stem, cap, 0.05, 0.035, 0.9);
  big.position.set(-0.03, 0.02, -0.03);
  mid.position.set(0.08, 0.02, 0.03);
  mid.rotation.z = -0.2;
  small.position.set(-0.08, 0.02, 0.07);
  small.rotation.z = 0.25;
  tiny.position.set(0.03, 0.02, 0.1);
  model.add(big, mid, small, tiny);
  return model;
}

/**
 * The castle mushroom: one tall mushroom whose purple cap rises in stepped
 * tiers like a turret, dotted with teal spots, with a ragged skirt on its
 * stem. Eating it brings on visions.
 */
export function castleMushroomModel(): Group {
  const model = new Group();
  const stem = 0xe8e0f0;
  const cap = 0x7a2aa8;
  const spot = 0x30e0c8;
  model.add(
    at(part(tube(0.035, 0.05, 0.2, 6), stem), 0, 0.1, 0),
    at(part(tube(0.05, 0.065, 0.025, 7), 0xb8a8d0), 0, 0.15, 0),
    at(shinyPart(tube(0.1, 0.13, 0.06, 8), cap, 0.15, 50), 0, 0.23, 0),
    at(shinyPart(tube(0.065, 0.09, 0.06, 8), cap, 0.15, 50), 0, 0.29, 0),
    at(shinyPart(tube(0.03, 0.055, 0.05, 8), cap, 0.15, 50), 0, 0.345, 0),
    at(shinyPart(cone(0.035, 0.06, 8), cap, 0.15, 50), 0, 0.4, 0),
  );
  const spots: [number, number, number][] = [
    [0.115, 0.23, 0.0], [0.115, 0.23, 2.1], [0.115, 0.23, 4.2],
    [0.08, 0.29, 1.0], [0.08, 0.29, 3.1], [0.08, 0.29, 5.2],
    [0.045, 0.345, 0.3], [0.045, 0.345, 2.6],
  ];
  for (const [radius, y, angle] of spots) {
    model.add(at(shinyPart(lump(0.018), spot, 0.6, 120), Math.sin(angle) * radius, y, Math.cos(angle) * radius));
  }
  model.rotation.z = 0.05;
  return model;
}

// ---------------------------------------------------------------- shop furniture

/** Shop shelves for small finds: a wooden case with two shelves of potions, scrolls and books. Stands at the back of its square. */
export function shopShelvesModel(): Group {
  const model = new Group();
  const z = -0.32;
  model.add(
    at(part(box(0.06, 0.85, 0.3), DARK_WOOD), -0.42, 0.425, z),
    at(part(box(0.06, 0.85, 0.3), DARK_WOOD), 0.42, 0.425, z),
    at(part(box(0.9, 0.85, 0.03), 0x4a3020), 0, 0.425, z - 0.135),
    at(part(box(0.9, 0.05, 0.32), DARK_WOOD), 0, 0.875, z),
  );
  for (const y of [0.04, 0.32, 0.6]) model.add(at(part(box(0.8, 0.04, 0.28), WOOD), 0, y, z));
  // Bottles on the top shelf.
  const colours = [0xd81a3a, 0x3fa0ff, 0x1fbf5f, 0xffd040, 0x8a3ad8];
  colours.forEach((colour, i) => {
    const tall = i % 2 === 0;
    model.add(
      at(shinyPart(tube(0.04, 0.045, tall ? 0.13 : 0.09, 6), colour, 0.4, 90), -0.3 + i * 0.15, 0.62 + (tall ? 0.065 : 0.045), z),
      at(part(tube(0.018, 0.018, 0.03, 5), CORK), -0.3 + i * 0.15, 0.62 + (tall ? 0.145 : 0.105), z),
    );
  });
  // Scrolls and books on the middle shelf.
  for (let i = 0; i < 3; i++) model.add(at(part(tube(0.04, 0.04, 0.24, 6), PAPER), -0.2, 0.38 + i * 0.07 - (i === 2 ? 0.035 : 0), z + (i === 2 ? 0 : (i - 0.5) * 0.085), Math.PI / 2));
  for (const [x, colour, lean] of [[0.12, 0x8a2a2a, 0], [0.19, 0x2a4a8a, 0], [0.26, 0x2a6a3a, 0], [0.34, 0x6a4a2a, -0.35]] as const) {
    model.add(at(part(box(0.06, 0.2, 0.18), colour), x, 0.44, z, 0, 0, lean));
  }
  // A few wands laid on the bottom shelf.
  for (const [x, colour] of [[-0.25, 0x9a6a3a], [0, 0xd0d6dc], [0.25, 0x2a2220]] as const) {
    model.add(at(part(tube(0.015, 0.02, 0.22, 5), colour), x, 0.08, z, Math.PI / 2));
  }
  return model;
}

/** A shop counter with a glass-topped case, rings and gems on dark cloth beneath the glass, and a small bell. */
export function displayCounterModel(): Group {
  const model = new Group();
  const cloth = 0x3a1a3a;
  model.add(
    at(part(box(0.9, 0.42, 0.42), DARK_WOOD), 0, 0.21, 0),
    at(part(box(0.94, 0.04, 0.46), WOOD), 0, 0.44, 0),
    at(part(box(0.8, 0.01, 0.36), cloth), 0, 0.465, 0),
    at(part(box(0.84, 0.1, 0.03), WOOD), 0, 0.51, 0.19),
    at(part(box(0.84, 0.1, 0.03), WOOD), 0, 0.51, -0.19),
    at(part(box(0.03, 0.1, 0.4), WOOD), -0.41, 0.51, 0),
    at(part(box(0.03, 0.1, 0.4), WOOD), 0.41, 0.51, 0),
    at(part(box(0.86, 0.04, 0.06), 0x6a4a2a), 0, 0.08, 0.2),
  );
  const glass = shinyPart(box(0.8, 0.01, 0.36), 0xd8f0ff, 0.05, 140);
  const material = glass.material;
  if (!Array.isArray(material)) {
    material.transparent = true;
    material.opacity = 0.3;
  }
  model.add(at(glass, 0, 0.56, 0));
  // Rings and gems in the case.
  for (const [x, z, metal] of [[-0.3, 0.05, GOLD], [-0.15, -0.06, SILVER], [0.25, 0.08, GOLD]] as const) {
    model.add(at(shinyPart(flatRing(0.035, 0.01, 4, 8), metal, 0.1, 90), x, 0.48, z));
  }
  for (const [x, z, colour] of [[0, 0.04, 0xff2f6a], [0.1, -0.07, 0x2fd0ff], [0.33, -0.08, 0x50ff80], [-0.02, -0.1, 0xffd040]] as const) {
    model.add(at(shinyPart(lump(0.03), colour, 0.35, 200), x, 0.49, z));
  }
  return model;
}

/** A wand stand: a squat iron-banded barrel holding a bunch of wands upright, their tips glowing. */
export function wandStandModel(): Group {
  const model = new Group();
  model.add(
    at(part(tube(0.17, 0.15, 0.32, 8), WOOD), 0, 0.16, 0),
    at(part(tube(0.175, 0.175, 0.03, 8), DARK_IRON), 0, 0.05, 0),
    at(part(tube(0.18, 0.18, 0.03, 8), DARK_IRON), 0, 0.28, 0),
    at(part(tube(0.15, 0.15, 0.01, 8), 0x1a1410), 0, 0.322, 0),
  );
  const looks = Object.values(WAND_LOOKS).slice(0, 7);
  looks.forEach((look, i) => {
    const angle = (i / looks.length) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.08;
    const x = Math.sin(angle) * r;
    const z = Math.cos(angle) * r;
    const lean = i === 0 ? 0 : 0.15;
    const wand = new Group();
    wand.add(
      at(look.shiny ? shinyPart(tube(0.016, 0.02, 0.42, 5), look.shaft, 0, 60) : part(tube(0.016, 0.02, 0.42, 5), look.shaft), 0, 0.21, 0),
      at(shinyPart(lump(0.03), look.tip, 0.8, 120), 0, 0.43, 0),
    );
    wand.position.set(x, 0.15, z);
    wand.rotation.set(Math.cos(angle) * lean, 0, -Math.sin(angle) * lean);
    model.add(wand);
  });
  return model;
}

// ---------------------------------------------------------------- traps

/** A colour from the palette, made lighter or darker. */
const shade = (colour: string, by: number): Color => new Color(colour).multiplyScalar(by);

/**
 * An open pit: a dark square hole in a raised stone rim, with the far wall
 * of the shaft showing and a glimpse of spikes at the bottom.
 */
export function pitTrapModel(palette: Palette): Group {
  const model = new Group();
  const rim = shade(palette.floorAlt, 0.9);
  const inner = 0.66;
  const side = (1 - inner) / 2 - 0.04;
  const offset = inner / 2 + side / 2;
  model.add(
    at(part(box(0.92, 0.04, side), rim), 0, 0.02, -offset),
    at(part(box(0.92, 0.04, side), rim), 0, 0.02, offset),
    at(part(box(side, 0.04, inner), rim), -offset, 0.02, 0),
    at(part(box(side, 0.04, inner), rim), offset, 0.02, 0),
    // The hole, and the shaft's far wall and sides, seen from above.
    at(part(box(inner, 0.01, inner), 0x0a0808), 0, 0.006, 0),
    at(part(box(inner, 0.012, 0.16), shade(palette.wallSide, 0.45)), 0, 0.008, -inner / 2 + 0.08),
    at(part(box(0.08, 0.012, inner - 0.16), shade(palette.wallSide, 0.3)), -inner / 2 + 0.04, 0.008, 0.08),
    at(part(box(0.08, 0.012, inner - 0.16), shade(palette.wallSide, 0.3)), inner / 2 - 0.04, 0.008, 0.08),
  );
  // Broken stones at the lip.
  model.add(
    at(part(box(0.12, 0.05, 0.08), rim), -0.2, 0.025, inner / 2 - 0.01, 0, 0.3),
    at(part(box(0.09, 0.05, 0.08), rim), 0.25, 0.025, -inner / 2 + 0.01, 0, -0.2),
  );
  // Spikes at the bottom, dim in the dark.
  for (const [x, z] of [[-0.12, -0.02], [0.05, 0.1], [0.14, -0.08], [-0.04, 0.18]] as const) {
    model.add(at(part(cone(0.025, 0.06, 4), 0x3a3a40), x, 0.04, z));
  }
  return model;
}

/** A hidden pit: a floor slab a shade off from its neighbours, sitting a little proud, with cracks across it. */
export function hiddenPitModel(palette: Palette): Group {
  const model = new Group();
  const crack = shade(palette.floor, 0.35);
  model.add(at(part(box(0.84, 0.024, 0.84), shade(palette.floor, 1.07)), 0, 0.012, 0));
  const cracks: [number, number, number, number][] = [
    [-0.24, -0.1, 0.22, 0.5],
    [-0.06, -0.02, 0.18, -0.4],
    [0.1, 0.04, 0.2, 0.6],
    [0.28, 0.14, 0.14, -0.2],
    [0.0, 0.22, 0.2, 1.3],
    [-0.14, -0.26, 0.18, 1.1],
  ];
  for (const [x, z, length, turn] of cracks) model.add(at(part(box(length, 0.004, 0.014), crack), x, 0.025, z, 0, turn));
  return model;
}

/** A dart trap: a pressure plate on the floor and an iron plate on the far wall, its row of dark holes facing the square. */
export function dartTrapModel(palette: Palette): Group {
  const model = new Group();
  const plate = shade(palette.trim, 0.9);
  // The pressure plate, slightly raised, with a groove round it.
  model.add(
    at(part(box(0.46, 0.012, 0.46), shade(palette.floor, 0.4)), 0, 0.006, 0.08),
    at(part(box(0.4, 0.03, 0.4), plate), 0, 0.015, 0.08),
    at(part(box(0.28, 0.006, 0.28), shade(palette.trim, 0.75)), 0, 0.033, 0.08),
  );
  // The wall plate, standing against the north edge.
  model.add(
    at(shinyPart(box(0.7, 0.4, 0.06), IRON, 0, 30), 0, 0.3, -0.45),
    at(part(box(0.76, 0.05, 0.08), DARK_IRON), 0, 0.5, -0.45),
    at(part(box(0.76, 0.05, 0.08), DARK_IRON), 0, 0.1, -0.45),
  );
  for (let i = 0; i < 4; i++) {
    model.add(at(part(tube(0.025, 0.025, 0.02, 6), 0x0a0808), -0.225 + i * 0.15, 0.3, -0.415, Math.PI / 2));
  }
  // A spent dart on the floor.
  model.add(
    at(part(box(0.16, 0.012, 0.012), 0x5a4030), 0.22, 0.008, 0.38, 0, 0.5),
    at(part(cone(0.012, 0.04, 4), IRON), 0.29, 0.008, 0.34, 0, 0.5, -Math.PI / 2),
    at(part(box(0.03, 0.004, 0.03), 0xd0c8b0), 0.15, 0.012, 0.42, 0, 0.5 + Math.PI / 4),
  );
  return model;
}

/** An alarm trap: a taut tripwire across the square between two wooden pegs, with a brass bell on one peg. */
export function alarmTrapModel(palette: Palette): Group {
  const model = new Group();
  const peg = 0x7a5432;
  model.add(
    at(part(tube(0.025, 0.035, 0.18, 5), peg), -0.36, 0.09, 0.05),
    at(part(tube(0.025, 0.035, 0.24, 5), peg), 0.36, 0.12, -0.05),
    at(part(tube(0.04, 0.05, 0.02, 5), shade(palette.floor, 0.5)), -0.36, 0.01, 0.05),
    at(part(tube(0.04, 0.05, 0.02, 5), shade(palette.floor, 0.5)), 0.36, 0.01, -0.05),
    at(shinyPart(box(0.72, 0.008, 0.008), 0xd8d0c0, 0.2, 60), 0, 0.12, 0, 0, Math.atan2(0.1, 0.72)),
    // The bell on its arm, hanging from the taller peg.
    at(part(box(0.1, 0.015, 0.015), peg), 0.31, 0.22, -0.05),
    at(shinyPart(tube(0.012, 0.045, 0.06, 7), BRASS, 0.1, 100), 0.27, 0.17, -0.05),
    at(shinyPart(lump(0.012), BRASS, 0.1, 100), 0.27, 0.13, -0.05),
  );
  return model;
}

/** A teleport trap: a faintly glowing rune circle on the floor, two rings with runes between them and a star in the middle. */
export function teleportTrapModel(): Group {
  const model = new Group();
  const glow = 0x8a6aff;
  model.add(
    at(shinyPart(tube(0.36, 0.36, 0.004, 16), 0x2a2050, 0.2, 40), 0, 0.003, 0),
    at(shinyPart(flatRing(0.37, 0.014, 3, 20), glow, 0.7, 80), 0, 0.008, 0),
    at(shinyPart(flatRing(0.27, 0.01, 3, 20), glow, 0.7, 80), 0, 0.008, 0),
  );
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const rune = new Group();
    rune.add(
      at(shinyPart(box(0.012, 0.006, 0.06), 0xb8a0ff, 0.8, 80), 0, 0, 0),
      at(shinyPart(box(0.04, 0.006, 0.012), 0xb8a0ff, 0.8, 80), i % 2 === 0 ? 0.015 : -0.015, 0, i % 3 === 0 ? 0.02 : -0.015),
    );
    rune.position.set(Math.sin(angle) * 0.32, 0.008, Math.cos(angle) * 0.32);
    rune.rotation.y = angle;
    model.add(rune);
  }
  // A six-pointed star of three crossed bars.
  for (let i = 0; i < 3; i++) {
    model.add(at(shinyPart(box(0.36, 0.006, 0.014), glow, 0.7, 80), 0, 0.008, 0, 0, (i * Math.PI) / 3));
  }
  model.add(at(shinyPart(lump(0.03), 0xd8c8ff, 0.9, 120), 0, 0.02, 0));
  return model;
}

/** A trapdoor: a plank hatch set in a stone frame, with iron straps, hinges and a ring to pull. */
export function trapdoorModel(palette: Palette): Group {
  const model = new Group();
  const frame = shade(palette.trim, 0.9);
  model.add(
    at(part(box(0.86, 0.03, 0.08), frame), 0, 0.015, -0.39),
    at(part(box(0.86, 0.03, 0.08), frame), 0, 0.015, 0.39),
    at(part(box(0.08, 0.03, 0.7), frame), -0.39, 0.015, 0),
    at(part(box(0.08, 0.03, 0.7), frame), 0.39, 0.015, 0),
  );
  for (let i = 0; i < 4; i++) {
    model.add(at(part(box(0.165, 0.024, 0.68), i % 2 === 0 ? palette.door : shade(palette.door, 0.88)), -0.255 + i * 0.17, 0.012, 0));
  }
  for (const z of [-0.22, 0.22]) {
    model.add(at(part(box(0.66, 0.008, 0.05), DARK_IRON), 0.02, 0.028, z));
    model.add(at(part(box(0.08, 0.012, 0.07), DARK_IRON), -0.33, 0.03, z));
  }
  model.add(
    at(part(box(0.04, 0.012, 0.03), DARK_IRON), 0.27, 0.03, 0),
    at(shinyPart(flatRing(0.045, 0.01, 4, 8), IRON, 0, 50), 0.27, 0.034, 0.045),
  );
  return model;
}
