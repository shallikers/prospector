import { Group } from 'three';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';

/**
 * The fallen hero of the Maze. A hero came down long ago to kill the
 * minotaur and never came back. Their remains lie somewhere in the Maze, and
 * with them the hero's spear, which is especially deadly against the
 * minotaur.
 */

const ASH = 0x8a6a44;
const GOLD = 0xd4a838;
const BRONZE = 0xb8783a;
const TASSEL = 0xa8322a;
const BONE = 0xd8cdb4;
const CLOAK = 0x6a2c2a;

/**
 * The hero's spear: longer than a plain spear, with a broad bronze leaf
 * blade, a crossbar to stop a charging beast, gold bands on the shaft and a
 * red tassel. It glows faintly, so it stands out where it lies.
 */
export function heroSpearModel(): Group {
  const model = new Group();
  const shaft = part(tube(0.018, 0.018, 0.86, 6), ASH);
  shaft.rotation.x = Math.PI / 2;
  model.add(
    shaft,
    at(part(tube(0.024, 0.024, 0.03, 6), GOLD), 0, 0, -0.2, Math.PI / 2),
    at(part(tube(0.024, 0.024, 0.03, 6), GOLD), 0, 0, 0.1, Math.PI / 2),
    at(part(tube(0.022, 0.026, 0.05, 6), GOLD), 0, 0, -0.43, Math.PI / 2),
    // The socket, the crossbar and the broad leaf blade.
    at(part(tube(0.02, 0.026, 0.07, 6), BRONZE), 0, 0, 0.46, Math.PI / 2),
    at(shinyPart(box(0.16, 0.022, 0.024), BRONZE, 0.15, 90), 0, 0, 0.5),
    at(shinyPart(cone(0.055, 0.06, 4).rotateX(-Math.PI / 2).scale(1, 0.22, 1), BRONZE, 0.25, 110), 0, 0, 0.55),
    at(shinyPart(cone(0.055, 0.2, 4).rotateX(Math.PI / 2).scale(1, 0.22, 1), BRONZE, 0.25, 110), 0, 0, 0.68),
    // A red tassel tied below the blade.
    at(part(cone(0.03, 0.09, 5), TASSEL), 0.02, -0.04, 0.42, 0.3, 0, 0.2),
  );
  // Lie on the floor, a little raised at the butt so its shape reads from above.
  model.rotation.y = 0.5;
  model.rotation.x = -0.06;
  model.position.y = 0.04;
  const holder = new Group();
  holder.add(model);
  // Sized like the other weapons: about three quarters of a square long.
  holder.scale.setScalar(0.62);
  return holder;
}

/**
 * The fallen hero: what is left of the hero, slumped against nothing in the
 * middle of a passage. A dented bronze helmet with a red crest, a cracked
 * round shield, a torn cloak and a few bones. Not undead: just remains.
 */
export function fallenHeroModel(): Group {
  const model = new Group();
  const cloak = part(box(0.42, 0.03, 0.34), CLOAK);
  cloak.rotation.y = 0.3;
  const shield = part(tube(0.17, 0.17, 0.03, 10), BRONZE);
  shield.rotation.set(-0.25, 0, 0.15);
  const skull = part(lump(0.07), BONE);
  skull.scale.set(1, 0.9, 1.1);
  model.add(
    at(cloak, 0, 0.015, -0.02),
    at(shield, -0.2, 0.07, 0.12),
    at(shinyPart(lump(0.04), GOLD, 0.1), -0.2, 0.1, 0.13),
    // The crack across the shield.
    at(part(box(0.02, 0.01, 0.2), 0x3a2a1e), -0.17, 0.11, 0.1, -0.25, 0.6, 0.15),
    // The helmet, on its side, with its crest.
    at(shinyPart(tube(0.08, 0.1, 0.12, 8), BRONZE, 0.05, 70), 0.17, 0.09, 0.02, 0, 0, 1.3),
    at(part(box(0.03, 0.06, 0.16), TASSEL), 0.24, 0.1, 0.02, 0, 0, 1.3),
    at(skull, 0.02, 0.06, -0.12),
    // Long bones scattered on the cloak.
    at(part(tube(0.015, 0.015, 0.22, 5), BONE), 0.06, 0.04, 0.12, Math.PI / 2, 0.9, 0),
    at(part(tube(0.015, 0.015, 0.2, 5), BONE), -0.04, 0.04, -0.2, Math.PI / 2, -0.4, 0),
    at(part(tube(0.012, 0.012, 0.16, 5), BONE), 0.18, 0.03, -0.16, Math.PI / 2, 1.6, 0),
  );
  return model;
}
