import { Group } from 'three';
import { DEFAULT_LOOK, paletteFor, type Palette } from '../../lab/lookSettings';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';
import { GOLD } from './scenery';

/**
 * Pieces for the deep levels (17 to 20). For now, the Temple of Yoblled's
 * great arch: the temple door, three squares wide.
 */

const DEFAULT_PALETTE = paletteFor(DEFAULT_LOOK);

/** Gold that catches the light. */
const gold = (geometry: Parameters<typeof part>[0]) => shinyPart(geometry, GOLD, 0.08, 110);

/**
 * The temple's great arch, three squares wide and centred on the middle
 * square, its front to the south. Two gold-banded piers carry a low arch of
 * dressed stones with a golden keystone, a cornice with a golden frieze for
 * Yoblled's motto, and a stepped crest crowned by a golden sun.
 */
export function templeGreatArchModel(palette: Palette = DEFAULT_PALETTE): Group {
  const model = new Group();
  const light = palette.wallTop;
  const dark = palette.roomWall;
  const trim = palette.trim;
  const pier = 1.32;
  for (const side of [-1, 1]) {
    const x = side * pier;
    model.add(
      at(part(box(0.4, 0.14, 0.52), dark), x, 0.07, 0),
      at(part(box(0.3, 1.0, 0.42), light), x, 0.64, 0),
      at(gold(box(0.32, 0.06, 0.44)), x, 0.2, 0),
      at(gold(box(0.32, 0.06, 0.44)), x, 0.5, 0),
      at(gold(box(0.32, 0.06, 0.44)), x, 0.8, 0),
      at(gold(box(0.4, 0.08, 0.5)), x, 1.18, 0),
      // Spandrel: the stone between the arch's foot and the cornice.
      at(part(box(0.34, 0.5, 0.38), light), side * 1.02, 1.12, 0),
      // A golden urn on the cornice above each pier.
      at(gold(tube(0.07, 0.1, 0.12, 6)), x, 1.62, 0),
      at(gold(cone(0.07, 0.14, 6)), x, 1.75, 0),
    );
  }
  // The arch: dressed stones on a low curve, a golden keystone at the crown.
  const half = 1.17;
  const spring = 0.8;
  const rise = 0.42;
  const stones = 11;
  for (let i = 0; i < stones; i++) {
    const t = Math.PI * (1 - (i + 0.5) / stones);
    const x = half * Math.cos(t);
    const y = spring + rise * Math.sin(t);
    const slope = Math.atan2(rise * Math.cos(t), -half * Math.sin(t));
    const key = i === Math.floor(stones / 2);
    const stone = key ? gold(box(0.22, 0.26, 0.44)) : i % 2 === 0 ? gold(box(0.22, 0.17, 0.4)) : part(box(0.22, 0.17, 0.38), light);
    model.add(at(stone, x, y + (key ? 0.04 : 0), 0, 0, 0, slope + Math.PI));
  }
  // Cornice, frieze and the motto's plate.
  model.add(
    at(part(box(3.0, 0.2, 0.48), trim), 0, 1.46, 0),
    at(gold(box(2.9, 0.1, 0.02)), 0, 1.47, 0.245),
    at(gold(box(2.9, 0.1, 0.02)), 0, 1.47, -0.245),
    at(part(box(1.2, 0.09, 0.03), trim), 0, 1.47, 0.255),
  );
  // The stepped crest and the golden sun of Yoblled.
  model.add(
    at(part(box(2.2, 0.14, 0.42), light), 0, 1.63, 0),
    at(part(box(1.4, 0.14, 0.38), trim), 0, 1.77, 0),
    at(part(box(0.7, 0.14, 0.34), light), 0, 1.91, 0),
    at(gold(tube(0.2, 0.2, 0.05, 12)), 0, 2.12, 0, Math.PI / 2),
    at(shinyPart(lump(0.06), 0x50e0ff, 0.7), 0, 2.12, 0.05),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    model.add(at(gold(box(0.04, 0.12, 0.03)), Math.sin(a) * 0.27, 2.12 + Math.cos(a) * 0.27, 0, 0, 0, -a));
  }
  return model;
}
