import { Group, Mesh } from 'three';
import { gemHeapModel } from './gear';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';

/**
 * Landmarks with words carved in them, the main home of the culture nods.
 *
 * - A boulder marked XYZZY stands in the Old Mine. Reading a scroll of
 *   XYZZY takes the prospector back to it, with flashing lights.
 * - A scroll of PLOVER, found in an artifact room, takes the prospector to
 *   the treasure vault, where a PLOVER monolith stands and another scroll
 *   of PLOVER waits to take them back.
 * - An obelisk stands in each artifact room. Reading its runes teaches a skill.
 *
 * Both nod to the old text adventure's magic words. The letters are cut as
 * strokes, like chisel cuts, not drawn as pixels.
 */

const STONE = 0x7d7770;
const DARK_STONE = 0x3e3b40;
const GOLD = 0xe0b040;
const PAPER = 0xe8dcb8;
const XYZZY_GLOW = 0x9cffb0;
const PLOVER_GLOW = 0x7fe0c8;
const EMERALD = 0x2fd27a;
const OAK = 0x6e4a2a;
const IRON = 0x55585e;
const RUNE_GLOW = 0x9fd8ff;

type Stroke = readonly [number, number, number, number];

/** Each letter as chisel strokes on a box 1 wide and 1.5 tall, from its bottom-left corner. */
const LETTERS: Readonly<Record<string, readonly Stroke[]>> = {
  X: [[0, 0, 1, 1.5], [1, 0, 0, 1.5]],
  Y: [[0, 1.5, 0.5, 0.75], [1, 1.5, 0.5, 0.75], [0.5, 0.75, 0.5, 0]],
  Z: [[0, 1.5, 1, 1.5], [1, 1.5, 0, 0], [0, 0, 1, 0]],
  P: [[0, 0, 0, 1.5], [0, 1.5, 0.8, 1.5], [0.8, 1.5, 1, 1.3], [1, 1.3, 1, 0.95], [1, 0.95, 0.8, 0.75], [0.8, 0.75, 0, 0.75]],
  L: [[0, 1.5, 0, 0], [0, 0, 1, 0]],
  O: [[0.2, 0, 0.8, 0], [0.8, 0, 1, 0.2], [1, 0.2, 1, 1.3], [1, 1.3, 0.8, 1.5], [0.8, 1.5, 0.2, 1.5], [0.2, 1.5, 0, 1.3], [0, 1.3, 0, 0.2], [0, 0.2, 0.2, 0]],
  V: [[0, 1.5, 0.5, 0], [0.5, 0, 1, 1.5]],
  E: [[1, 1.5, 0, 1.5], [0, 1.5, 0, 0], [0, 0, 1, 0], [0, 0.75, 0.75, 0.75]],
  R: [[0, 0, 0, 1.5], [0, 1.5, 0.8, 1.5], [0.8, 1.5, 1, 1.3], [1, 1.3, 1, 0.95], [1, 0.95, 0.8, 0.75], [0.8, 0.75, 0, 0.75], [0.4, 0.75, 1, 0]],
};

/**
 * A word cut into a face, centred on x = 0, standing in the x-y plane and
 * facing south. Each letter is `size` wide. The cuts glow faintly, so the
 * word can be read in the lantern light.
 */
export function carvedWord(word: string, size: number, colour: number, glow: number): Group {
  const group = new Group();
  const gap = size * 0.45;
  const width = word.length * size + (word.length - 1) * gap;
  const thick = size * 0.16;
  let left = -width / 2;
  for (const letter of word) {
    for (const [x1, y1, x2, y2] of LETTERS[letter] ?? []) {
      const ax = left + x1 * size;
      const ay = y1 * size;
      const bx = left + x2 * size;
      const by = y2 * size;
      const length = Math.hypot(bx - ax, by - ay) + thick;
      const cut: Mesh = shinyPart(box(length, thick, thick * 0.6), colour, glow, 30);
      cut.position.set((ax + bx) / 2, (ay + by) / 2, 0);
      cut.rotation.z = Math.atan2(by - ay, bx - ax);
      group.add(cut);
    }
    left += size + gap;
  }
  return group;
}

/** A big grey boulder with XYZZY cut across its south face, glowing pale green. */
export function xyzzyBoulderModel(): Group {
  const model = new Group();
  const body = part(lump(0.4), STONE);
  body.scale.set(1.15, 0.85, 0.75);
  const shoulder = part(lump(0.22), 0x6c6761);
  shoulder.scale.set(1.2, 0.8, 1);
  model.add(at(body, 0, 0.32, 0, 0.2, 0.3, 0.1), at(shoulder, -0.28, 0.16, -0.12, 0.5, 0.2, 0));
  // A flat face for the word, cut back into the stone.
  model.add(at(part(box(0.56, 0.17, 0.08), 0x857f78), 0, 0.3, 0.29, -0.25));
  const word = carvedWord('XYZZY', 0.075, XYZZY_GLOW, 1);
  word.position.set(0, 0.24, 0.35);
  word.rotation.x = -0.25;
  model.add(word);
  // Pebbles knocked off it lie at its foot.
  model.add(at(part(lump(0.05), STONE), 0.34, 0.04, 0.28), at(part(lump(0.04), STONE), -0.36, 0.03, 0.3));
  return model;
}

/**
 * A tall dark monolith, tapering a little, with PLOVER cut down its face in
 * sea-green and an emerald set near the top, a nod to the emerald the old
 * adventure kept in its plover room.
 */
export function ploverMonolithModel(): Group {
  const model = new Group();
  const slab = part(tube(0.17, 0.22, 1.3, 4), DARK_STONE);
  slab.rotation.y = Math.PI / 4;
  slab.scale.set(1.25, 1, 0.55);
  model.add(at(slab, 0, 0.65, 0));
  model.add(at(part(box(0.62, 0.08, 0.36), 0x55525a), 0, 0.04, 0));
  // The word runs down the face, one letter above another.
  const letters = 'PLOVER';
  for (let i = 0; i < letters.length; i++) {
    const letter = carvedWord(letters[i] ?? '', 0.075, PLOVER_GLOW, 0.8);
    letter.position.set(0, 0.98 - i * 0.14, 0.135 + i * 0.004);
    model.add(letter);
  }
  model.add(at(shinyPart(lump(0.045), EMERALD, 0.6, 120), 0, 1.16, 0.12));
  return model;
}

/** A plain monolith with an engraving of lines: reading one the first time teaches a skill. */
export function monolithModel(): Group {
  const model = new Group();
  const slab = part(tube(0.15, 0.2, 1.1, 4), 0x6a655f);
  slab.rotation.y = Math.PI / 4;
  slab.scale.set(1.2, 1, 0.55);
  model.add(at(slab, 0, 0.55, 0), at(part(box(0.56, 0.07, 0.34), 0x58544e), 0, 0.035, 0));
  for (let i = 0; i < 6; i++) {
    const width = i % 3 === 2 ? 0.12 : 0.2;
    model.add(at(shinyPart(box(width, 0.02, 0.02), GOLD, 0.3, 40), -0.01, 0.92 - i * 0.09, 0.12));
  }
  return model;
}

/**
 * The obelisk at the heart of an artifact room: a tall tapered stone needle
 * with a pyramid tip, on a stepped plinth. A band of carved runes rings it
 * at eye height and glows faintly. Reading the runes teaches a skill.
 */
export function obeliskModel(): Group {
  const model = new Group();
  const stone = 0x8a847b;
  // The stepped plinth: three square steps, each smaller than the one below.
  model.add(
    at(part(box(0.78, 0.08, 0.78), 0x6c6760), 0, 0.04, 0),
    at(part(box(0.6, 0.08, 0.6), 0x77726a), 0, 0.12, 0),
    at(part(box(0.44, 0.07, 0.44), 0x827c74), 0, 0.195, 0),
  );
  // The needle: four-sided, tapering from the plinth to the tip.
  const shaft = part(tube(0.085, 0.15, 1.5, 4), stone);
  shaft.rotation.y = Math.PI / 4;
  model.add(at(shaft, 0, 0.98, 0));
  const tip = part(cone(0.085 * Math.SQRT2 * 0.72, 0.18, 4), 0x9c968c);
  tip.rotation.y = Math.PI / 4;
  model.add(at(tip, 0, 1.82, 0));
  // The rune band: two thin raised collars round the needle, and glowing rune cuts on each face between them.
  model.add(at(part(box(0.205, 0.025, 0.205), 0x6e6961), 0, 0.95, 0), at(part(box(0.215, 0.025, 0.215), 0x6e6961), 0, 0.63, 0));
  for (let face = 0; face < 4; face++) {
    const runes = new Group();
    for (let i = 0; i < 3; i++) {
      const x = -0.055 + i * 0.055;
      const tall = (face + i) % 2 === 0;
      runes.add(at(shinyPart(box(0.016, tall ? 0.16 : 0.11, 0.012), RUNE_GLOW, 1, 30), x, 0.79, 0.093, 0, 0, tall ? 0 : 0.5));
      runes.add(at(shinyPart(box(0.036, 0.014, 0.012), RUNE_GLOW, 1, 30), x + 0.008, tall ? 0.74 : 0.84, 0.093));
    }
    runes.rotation.y = (face * Math.PI) / 2;
    model.add(runes);
  }
  return model;
}

/** A rolled scroll whose ribbon and seal glow in the colour of its word. */
function wordScroll(glow: number): Group {
  const model = new Group();
  model.add(
    at(part(tube(0.05, 0.05, 0.3, 6), PAPER), 0, 0.05, 0, 0, 0.4, Math.PI / 2),
    at(shinyPart(tube(0.056, 0.056, 0.035, 6), glow, 0.7, 60), 0, 0.05, 0, 0, 0.4, Math.PI / 2),
    at(shinyPart(lump(0.03), glow, 0.9, 60), 0.02, 0.1, 0.01),
  );
  return model;
}

/** The scroll of XYZZY: reading it takes the prospector back to the boulder. */
export const xyzzyScrollModel = (): Group => wordScroll(XYZZY_GLOW);

/** The scroll of PLOVER: it takes the prospector to the vault, and the vault's own takes them back. */
export const ploverScrollModel = (): Group => wordScroll(PLOVER_GLOW);

/** An open, iron-bound treasure chest, heaped with gems. */
export function treasureChestModel(): Group {
  const model = new Group();
  model.add(
    at(part(box(0.5, 0.26, 0.32), OAK), 0, 0.13, 0),
    at(part(box(0.52, 0.04, 0.34), IRON), 0, 0.24, 0),
    at(part(box(0.04, 0.27, 0.34), IRON), -0.17, 0.135, 0),
    at(part(box(0.04, 0.27, 0.34), IRON), 0.17, 0.135, 0),
    at(shinyPart(box(0.07, 0.08, 0.02), GOLD, 0.2), 0, 0.2, 0.17),
  );
  // The lid stands open behind.
  const lid = new Group();
  lid.add(at(part(box(0.5, 0.04, 0.3), OAK), 0, 0, 0.15), at(part(box(0.52, 0.05, 0.04), IRON), 0, 0.005, 0.28));
  lid.position.set(0, 0.26, -0.16);
  lid.rotation.x = -1.9;
  model.add(lid);
  const heap = gemHeapModel();
  heap.scale.set(1.05, 0.8, 0.85);
  heap.position.set(0, 0.2, 0.01);
  model.add(heap);
  return model;
}

/** The vault's hoard: a chest, spilled gems and gold, the reward at the end of the PLOVER jump. */
export function vaultHoardModel(): Group {
  const model = new Group();
  const chest = treasureChestModel();
  chest.position.set(0.05, 0, -0.12);
  chest.rotation.y = -0.2;
  model.add(chest);
  const spill = gemHeapModel();
  spill.position.set(-0.22, 0, 0.22);
  model.add(spill);
  const bars: readonly (readonly [number, number, number])[] = [[0.25, 0.03, 0.25], [0.3, 0.03, 0.15], [0.27, 0.07, 0.2]];
  for (const [x, y, z] of bars) model.add(at(shinyPart(box(0.14, 0.05, 0.07), GOLD, 0.15, 90), x, y, z, 0, 0.5));
  return model;
}
