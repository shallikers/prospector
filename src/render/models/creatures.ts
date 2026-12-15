import { Group } from 'three';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';

/**
 * Batch 1 creatures, generated in code. Each faces south (towards +z), stands
 * on y = 0 and is centred on its square. Scale follows the Kenney Mini
 * Dungeon reference: a chunky figure about two thirds of a square tall.
 * Each is meant to be recognisable from its outline alone.
 */

/** The prospector: a stocky miner in a brass helmet, with a lantern in hand and a pick on the back. */
export function prospectorModel(): Group {
  const model = new Group();
  const boots = 0x3a2a1e;
  const smock = 0x3f6f8f;
  const skin = 0xe0b48c;
  const brass = 0xc9a227;
  model.add(
    at(part(box(0.1, 0.18, 0.12), boots), -0.075, 0.09, 0),
    at(part(box(0.1, 0.18, 0.12), boots), 0.075, 0.09, 0),
    at(part(tube(0.15, 0.19, 0.3, 6), smock), 0, 0.33, 0),
    at(part(tube(0.195, 0.195, 0.045, 6), 0x5a3a20), 0, 0.22, 0),
    at(part(box(0.075, 0.24, 0.075), smock), -0.21, 0.34, 0, 0, 0, -0.15),
    at(part(box(0.075, 0.24, 0.075), smock), 0.21, 0.34, 0, 0, 0, 0.15),
    at(part(lump(0.125), skin), 0, 0.58, 0),
    // The helmet and its brim.
    at(part(tube(0.11, 0.14, 0.09, 6), brass), 0, 0.68, 0),
    at(part(tube(0.18, 0.18, 0.02, 6), brass), 0, 0.635, 0.01),
    // The pick, slung across the back.
    at(part(box(0.03, 0.46, 0.03), 0x8a6036), 0, 0.4, -0.19, 0, 0, 0.55),
    at(part(cone(0.03, 0.16, 4), 0x8a8f96), 0.17, 0.64, -0.19, 0, 0, -1.0),
    at(part(cone(0.03, 0.16, 4), 0x8a8f96), 0.04, 0.55, -0.19, 0, 0, 2.1),
  );
  // The lantern, in the right hand: a dark frame round a glowing core.
  const lantern = new Group();
  lantern.add(
    at(part(box(0.1, 0.02, 0.1), 0x2a2420), 0, 0.06, 0),
    at(part(box(0.1, 0.02, 0.1), 0x2a2420), 0, -0.06, 0),
    at(shinyPart(box(0.07, 0.1, 0.07), 0xffd27a, 1.0), 0, 0, 0),
  );
  lantern.position.set(-0.26, 0.2, 0.07);
  model.add(lantern);
  return model;
}

/** A rat: low and long, with a pointed head, round ears and a long bare tail. */
export function ratModel(): Group {
  const model = new Group();
  const fur = 0x6e655c;
  const pink = 0xc99a8a;
  const body = part(lump(0.13), fur);
  body.scale.set(0.85, 0.7, 1.4);
  model.add(
    at(body, 0, 0.11, -0.02),
    at(part(cone(0.085, 0.2, 5), fur), 0, 0.12, 0.22, Math.PI / 2),
    at(part(lump(0.025), 0x2a1c1c), 0, 0.12, 0.32),
    at(part(lump(0.045), pink), -0.06, 0.2, 0.14),
    at(part(lump(0.045), pink), 0.06, 0.2, 0.14),
    at(part(tube(0.012, 0.022, 0.38, 4), pink), 0.04, 0.06, -0.34, Math.PI / 2 + 0.2, 0, -0.25),
  );
  return model;
}

/** A jackal: a lean, sandy dog with tall pointed ears, a long snout and a brush tail. */
export function jackalModel(): Group {
  const model = new Group();
  const coat = 0xb08a54;
  const dark = 0x7a5c36;
  model.add(
    at(part(box(0.17, 0.17, 0.42), coat), 0, 0.31, 0),
    at(part(box(0.05, 0.24, 0.05), dark), -0.06, 0.12, 0.15),
    at(part(box(0.05, 0.24, 0.05), dark), 0.06, 0.12, 0.15),
    at(part(box(0.05, 0.24, 0.05), dark), -0.06, 0.12, -0.15),
    at(part(box(0.05, 0.24, 0.05), dark), 0.06, 0.12, -0.15),
    at(part(box(0.1, 0.14, 0.1), coat), 0, 0.42, 0.2, -0.5),
    at(part(box(0.14, 0.13, 0.15), coat), 0, 0.5, 0.27),
    at(part(cone(0.05, 0.17, 4), coat), 0, 0.47, 0.42, Math.PI / 2, Math.PI / 4),
    at(part(lump(0.022), 0x1c1410), 0, 0.47, 0.5),
    at(part(cone(0.035, 0.13, 4), dark), -0.045, 0.62, 0.25),
    at(part(cone(0.035, 0.13, 4), dark), 0.045, 0.62, 0.25),
    at(part(cone(0.05, 0.28, 5), dark), 0, 0.27, -0.33, -Math.PI / 2 - 0.6),
  );
  return model;
}

/** The model for a creature kind from the data file. */
export function creatureModel(kind: string): Group {
  if (kind === 'rat') return ratModel();
  if (kind === 'jackal') return jackalModel();
  throw new Error(`No model yet for the creature ${kind}`);
}
