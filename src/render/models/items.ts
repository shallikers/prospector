import { Group } from 'three';
import { at, box, cone, lump, part, shinyPart, tube } from './parts';

/**
 * Batch 1 items, generated in code: simple, readable shapes lying on the
 * floor, centred on their square.
 */

/** A round glass flask of glowing liquid, with a cork. */
export function potionModel(): Group {
  const model = new Group();
  const flask = shinyPart(lump(0.1), 0x3fa0ff, 0.45, 90);
  flask.scale.set(1, 0.95, 1);
  model.add(
    at(flask, 0, 0.1, 0),
    at(shinyPart(tube(0.03, 0.04, 0.08, 6), 0xcfe8ff, 0.1, 90), 0, 0.22, 0),
    at(part(tube(0.036, 0.03, 0.045, 6), 0x8a6a40), 0, 0.28, 0),
  );
  return model;
}

/** A rolled scroll with a red ribbon. */
export function scrollModel(): Group {
  const model = new Group();
  model.add(
    at(part(tube(0.05, 0.05, 0.3, 6), 0xe8dcb8), 0, 0.05, 0, 0, 0.4, Math.PI / 2),
    at(part(tube(0.056, 0.056, 0.035, 6), 0xb03030), 0, 0.05, 0, 0, 0.4, Math.PI / 2),
  );
  return model;
}

/** A pick lying on the floor: a wooden haft and an iron head pointed at both ends. */
export function pickModel(): Group {
  const model = new Group();
  const iron = 0x8a8f96;
  model.add(
    at(part(box(0.035, 0.035, 0.44), 0x8a6036), 0, 0.03, 0),
    at(part(box(0.05, 0.05, 0.06), iron), 0, 0.035, 0.2),
    at(part(cone(0.028, 0.17, 4), iron), 0.11, 0.035, 0.2, 0, 0, -Math.PI / 2),
    at(part(cone(0.028, 0.17, 4), iron), -0.11, 0.035, 0.2, 0, 0, Math.PI / 2),
  );
  model.rotation.y = 0.6;
  return model;
}

/**
 * A cut gem: a flat table on top, a crown of sloping facets, and a pointed
 * pavilion below, eight facets round. It is the best-looking thing on
 * screen, so it is large for an item, very shiny, tilted so its facets
 * catch the light, and glows a little of its own colour.
 */
export function gemModel(): Group {
  const model = new Group();
  const colour = 0xff2f6a;
  const table = shinyPart(tube(0.1, 0.1, 0.012, 8), 0xff8fb0, 0.25, 220);
  const crown = shinyPart(tube(0.1, 0.18, 0.08, 8), colour, 0.16, 220);
  const pavilion = shinyPart(cone(0.18, 0.22, 8), 0xd41850, 0.12, 220);
  model.add(at(table, 0, 0.086, 0), at(crown, 0, 0.04, 0), at(pavilion, 0, -0.11, 0, Math.PI));
  model.rotation.x = 0.35;
  return model;
}

/** The model for an item kind from the data file. */
export function itemModel(kind: string): Group {
  if (kind === 'potion') return potionModel();
  if (kind === 'scroll') return scrollModel();
  if (kind === 'pick') return pickModel();
  if (kind === 'gem') return gemModel();
  throw new Error(`No model yet for the item ${kind}`);
}
