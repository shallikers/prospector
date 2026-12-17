import { Group, TorusGeometry, type Mesh } from 'three';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';

/**
 * The friendly people of the dungeon, generated in code: the Oracle, the
 * gnome shopkeeper, the rescuer and the sanctuary attendant. Each faces south
 * (towards +z), stands on y = 0 and is centred on its square, at the
 * prospector's scale.
 */

/** Scale a mesh and return it, to keep model code short. */
function sized<T extends Mesh>(mesh: T, x: number, y: number, z: number): T {
  mesh.scale.set(x, y, z);
  return mesh;
}

/**
 * The Not-for-Profit Oracle: a serene seer in a cream robe and gold circlet,
 * eyes closed, hands spread over a bronze tripod from which pale vapour
 * rises. A collection bowl with a gem or two sits at the front: the oracle
 * charges a little extra, to keep the temple going.
 */
export function oracleModel(): Group {
  const model = new Group();
  const robe = 0xece4cc;
  const sash = 0x3f8a8a;
  const skin = 0xc89870;
  const bronze = 0xb07a34;
  const vapour = 0xcfe0ff;
  model.add(
    // The seer, standing behind the tripod.
    at(part(tube(0.13, 0.22, 0.46, 8), robe), 0, 0.23, -0.14),
    at(part(tube(0.135, 0.15, 0.05, 8), sash), 0, 0.38, -0.14),
    at(part(box(0.05, 0.3, 0.02), sash), 0.05, 0.22, -0.03, -0.3),
    at(part(tube(0.11, 0.15, 0.12, 8), robe), 0, 0.5, -0.14),
    at(part(lump(0.105), skin), 0, 0.64, -0.13),
    // A hood draped back and a gold circlet with a blue stone.
    at(sized(part(lump(0.13), robe), 1, 1, 1), 0, 0.67, -0.18),
    at(shinyPart(tube(0.108, 0.108, 0.02, 8), 0xd8b040, 0.2, 120), 0, 0.69, -0.12),
    at(shinyPart(lump(0.022), 0x5ab0ff, 0.8, 160), 0, 0.69, -0.02),
    // Closed eyes: two calm dark lines.
    at(part(box(0.035, 0.008, 0.01), 0x3a2a20), -0.04, 0.65, -0.03),
    at(part(box(0.035, 0.008, 0.01), 0x3a2a20), 0.04, 0.65, -0.03),
    // Wide sleeves, hands held out over the vapour.
    at(part(tube(0.04, 0.06, 0.24, 6), robe), -0.15, 0.48, 0.0, 1.2, 0, -0.3),
    at(part(tube(0.04, 0.06, 0.24, 6), robe), 0.15, 0.48, 0.0, 1.2, 0, 0.3),
    at(part(lump(0.03), skin), -0.11, 0.46, 0.11),
    at(part(lump(0.03), skin), 0.11, 0.46, 0.11),
    // The tripod and its bowl.
    at(part(tube(0.008, 0.012, 0.36, 4), bronze), -0.07, 0.17, 0.2, 0.2, 0, -0.25),
    at(part(tube(0.008, 0.012, 0.36, 4), bronze), 0.07, 0.17, 0.2, 0.2, 0, 0.25),
    at(part(tube(0.008, 0.012, 0.36, 4), bronze), 0, 0.17, 0.08, -0.3),
    at(shinyPart(tube(0.1, 0.05, 0.06, 8), bronze, 0.1, 90), 0, 0.36, 0.17),
    at(shinyPart(tube(0.08, 0.08, 0.01, 8), 0xffc070, 0.8), 0, 0.39, 0.17),
    // Vapour, rising and drifting in soft lumps.
    at(sized(shinyPart(lump(0.06), vapour, 0.6, 10), 1.2, 0.8, 1.2), 0, 0.46, 0.17),
    at(sized(shinyPart(lump(0.05), vapour, 0.6, 10), 1.2, 0.8, 1.2), 0.03, 0.56, 0.15),
    at(sized(shinyPart(lump(0.045), vapour, 0.6, 10), 1.2, 0.8, 1.2), -0.02, 0.66, 0.18),
    at(sized(shinyPart(lump(0.035), vapour, 0.6, 10), 1.2, 0.8, 1.2), 0.04, 0.75, 0.2),
    // The collection bowl at the front, with a couple of gems in it.
    at(part(tube(0.08, 0.05, 0.05, 8), bronze), 0.27, 0.025, 0.3),
    at(shinyPart(lump(0.03), 0xff2f6a, 0.3, 220), 0.25, 0.06, 0.3),
    at(shinyPart(lump(0.025), 0x3fd080, 0.3, 220), 0.3, 0.055, 0.32),
  );
  return model;
}

/** The shopkeeper: a small gnome trader with a white beard, red cap and apron, beside a balance scale for weighing gems. */
export function shopkeeperModel(): Group {
  const model = new Group();
  const shirt = 0x3f6a8a;
  const apron = 0xd8c8a0;
  const skin = 0xe0b48c;
  const brass = 0xc9a227;
  model.add(
    at(part(box(0.07, 0.1, 0.09), 0x3a2a1e), -0.15, 0.05, 0.0),
    at(part(box(0.07, 0.1, 0.09), 0x3a2a1e), -0.05, 0.05, 0.0),
    at(part(tube(0.1, 0.14, 0.2, 6), shirt), -0.1, 0.19, 0),
    at(part(box(0.15, 0.2, 0.02), apron), -0.1, 0.18, 0.12, -0.1),
    at(part(lump(0.1), skin), -0.1, 0.36, 0.01),
    at(part(lump(0.03), 0xd89070), -0.1, 0.35, 0.11),
    at(part(cone(0.08, 0.14, 4), 0xece6dc), -0.1, 0.26, 0.08, Math.PI + 0.3, Math.PI / 4),
    at(part(lump(0.014), 0x1a1010), -0.135, 0.39, 0.09),
    at(part(lump(0.014), 0x1a1010), -0.065, 0.39, 0.09),
    at(part(cone(0.1, 0.2, 6), 0xa83a2a), -0.1, 0.52, -0.01, -0.15),
    // Arms: one points to the scale.
    at(part(box(0.045, 0.14, 0.045), shirt), -0.21, 0.2, 0.02, 0, 0, -0.2),
    at(part(box(0.045, 0.14, 0.045), shirt), 0.01, 0.25, 0.05, 0.4, 0, 1.1),
    // The scale stands on a small crate.
    at(part(box(0.18, 0.14, 0.16), 0x8a6036), 0.2, 0.07, 0.08),
    at(part(tube(0.012, 0.016, 0.24, 5), brass), 0.2, 0.26, 0.08),
    at(part(box(0.24, 0.015, 0.015), brass), 0.2, 0.38, 0.08, 0, 0, 0.12),
  );
  // Two pans on strings; the gem side sits lower.
  for (const [x, y] of [
    [0.09, 0.27],
    [0.31, 0.31],
  ] as const) {
    model.add(at(part(tube(0.004, 0.004, 0.38 - y - 0.01, 3), 0x5a4a3a), x, (0.38 + y) / 2 - (x > 0.2 ? 0.01 : -0.01), 0.08));
    model.add(at(shinyPart(tube(0.05, 0.03, 0.02, 8), brass, 0.1, 90), x, y, 0.08));
  }
  model.add(at(shinyPart(lump(0.035), 0x3fa0ff, 0.3, 220), 0.09, 0.3, 0.08));
  return model;
}

/**
 * The rescuer: a sturdy figure in a bright orange coat and white helmet, with
 * a coil of rope over one shoulder, a big glowing lamp in hand and a folded
 * stretcher on the back, come down to fetch a fallen prospector.
 */
export function rescuerModel(): Group {
  const model = new Group();
  const coat = 0xe0701a;
  const trousers = 0x2a3a5a;
  const skin = 0xd8a880;
  const rope = 0xc8a870;
  model.add(
    at(part(box(0.11, 0.2, 0.13), 0x2a2018), -0.08, 0.1, 0),
    at(part(box(0.11, 0.2, 0.13), 0x2a2018), 0.08, 0.1, 0),
    at(part(tube(0.16, 0.18, 0.12, 6), trousers), 0, 0.24, 0),
    at(part(tube(0.17, 0.2, 0.28, 6), coat), 0, 0.42, 0),
    at(part(box(0.3, 0.035, 0.02), 0xf0f0e0), 0, 0.45, 0.17),
    at(part(lump(0.12), skin), 0, 0.64, 0.01),
    at(part(lump(0.015), 0x1a1010), -0.04, 0.65, 0.11),
    at(part(lump(0.015), 0x1a1010), 0.04, 0.65, 0.11),
    // A white helmet with a red cross band.
    at(part(tube(0.11, 0.14, 0.1, 6), 0xf0f0ec), 0, 0.74, 0),
    at(part(tube(0.17, 0.17, 0.02, 6), 0xf0f0ec), 0, 0.69, 0.01),
    at(part(box(0.04, 0.03, 0.3), 0xc0281e), 0, 0.79, 0),
    // Arms.
    at(part(box(0.08, 0.26, 0.08), coat), -0.22, 0.43, 0, 0, 0, -0.15),
    at(part(box(0.08, 0.26, 0.08), coat), 0.22, 0.45, 0.06, 0.5, 0, 0.15),
    // A coil of rope at the left hip, its strap across the chest.
    at(part(new TorusGeometry(0.11, 0.035, 4, 12), rope), -0.27, 0.42, 0.08, 0, 0.7, 0.2),
    at(part(new TorusGeometry(0.09, 0.03, 4, 12), rope), -0.28, 0.42, 0.09, 0, 0.7, 0.2),
    at(part(box(0.04, 0.4, 0.03), rope), -0.08, 0.5, 0.17, -0.1, 0, 0.75),
    // The folded stretcher on the back: two poles and a roll of canvas.
    at(part(tube(0.015, 0.015, 0.7, 5), 0x8a6036), -0.08, 0.5, -0.2, 0.05),
    at(part(tube(0.015, 0.015, 0.7, 5), 0x8a6036), 0.08, 0.5, -0.2, 0.05),
    at(part(tube(0.06, 0.06, 0.24, 6), 0x6a7a4a), 0, 0.55, -0.22, 0, 0, Math.PI / 2),
    at(part(box(0.22, 0.03, 0.03), 0x3a2a1e), 0, 0.82, -0.18),
  );
  // The big lamp, held out in the right hand.
  const lamp = new Group();
  lamp.add(
    at(part(box(0.14, 0.025, 0.14), 0x2a2420), 0, 0.085, 0),
    at(part(box(0.14, 0.025, 0.14), 0x2a2420), 0, -0.085, 0),
    at(shinyPart(box(0.11, 0.15, 0.11), 0xffd27a, 1.0), 0, 0, 0),
    at(part(new TorusGeometry(0.05, 0.008, 4, 8), 0x2a2420), 0, 0.14, 0),
  );
  lamp.position.set(0.25, 0.3, 0.2);
  model.add(lamp);
  return model;
}

/**
 * The sanctuary attendant: a tall, slender, serene figure with long silver
 * hair and pointed ears, in pale green robes with silver trim, holding a
 * silver staff topped with a softly glowing leaf.
 */
export function sanctuaryAttendantModel(): Group {
  const model = new Group();
  const robe = 0x9ccaa4;
  const deep = 0x5f9a72;
  const silver = 0xc8d0d8;
  const skin = 0xeedcc4;
  model.add(
    at(part(tube(0.11, 0.2, 0.52, 8), robe), 0, 0.26, 0),
    at(shinyPart(tube(0.205, 0.205, 0.03, 8), silver, 0.1, 120), 0, 0.02, 0),
    at(part(box(0.08, 0.5, 0.02), deep), 0, 0.27, 0.15, -0.17),
    at(shinyPart(tube(0.115, 0.115, 0.03, 8), silver, 0.1, 120), 0, 0.46, 0),
    at(part(tube(0.1, 0.12, 0.14, 8), robe), 0, 0.57, 0),
    // A narrow face, long silver hair and pointed ears.
    at(sized(part(lump(0.09), skin), 0.9, 1.1, 1), 0, 0.72, 0.01),
    at(sized(shinyPart(lump(0.1), silver, 0.1, 60), 1, 1, 1), 0, 0.75, -0.03),
    at(shinyPart(box(0.16, 0.3, 0.05), silver, 0.1, 60), 0, 0.6, -0.09),
    at(part(cone(0.02, 0.09, 3), skin), -0.085, 0.75, 0.02, 0, 0, 1.1),
    at(part(cone(0.02, 0.09, 3), skin), 0.085, 0.75, 0.02, 0, 0, -1.1),
    at(part(lump(0.013), 0x2a4a3a), -0.03, 0.72, 0.09),
    at(part(lump(0.013), 0x2a4a3a), 0.03, 0.72, 0.09),
    at(shinyPart(tube(0.095, 0.095, 0.015, 8), silver, 0.2, 160), 0, 0.8, 0.0),
    // Hands folded in front; one also holds the staff.
    at(part(tube(0.035, 0.05, 0.22, 6), robe), -0.1, 0.5, 0.06, 0.6, 0, 0.6),
    at(part(tube(0.035, 0.05, 0.22, 6), robe), 0.12, 0.5, 0.06, 0.6, 0, -0.4),
    at(part(lump(0.03), skin), 0.18, 0.44, 0.12),
    at(shinyPart(tube(0.012, 0.012, 0.9, 5), silver, 0.1, 160), 0.18, 0.45, 0.12),
    at(sized(shinyPart(lump(0.06), 0xb8f0c0, 0.8, 60), 0.6, 1.4, 0.3), 0.18, 0.96, 0.12),
  );
  return model;
}
