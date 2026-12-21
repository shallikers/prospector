import feedback from '../data/feedback.json';
import type { Monster } from '../rules/game/monster';

/**
 * Halos: the one lasting sign on the map that a monster has a condition.
 * Conditions fall into a few families, each with a colour. The colour shows
 * at once; what it means is learned by looking, as an unknown potion is
 * learned by drinking. This holds no DOM, so it is tested like the rules;
 * the families and colours live in feedback.json.
 */

export interface Halo {
  readonly id: string;
  readonly colour: string;
  readonly colourName: string;
  readonly meaning: string;
}

export const HALOS: readonly Halo[] = feedback.halos;

/** The monster's conditions in words, family by family, in the order the halos are listed. */
function conditionsByFamily(m: Monster): Readonly<Record<string, readonly string[]>> {
  const c = m.conditions;
  const of = (pairs: [boolean, string][]): string[] => pairs.filter(([on]) => on).map(([, w]) => w);
  return {
    // Stunned is blue: a stunned creature loses its turns (Steve, 20 Dec).
    still: of([[c.asleep > 0, 'asleep'], [c.paralysed > 0, 'paralysed'], [c.stunned > 0, 'stunned']]),
    wild: of([[c.confused > 0, 'confused'], [c.blind > 0, 'blind'], [c.hallucinating > 0, 'seeing things']]),
    stuck: of([[c.heldBy !== null, 'held'], [c.inPit > 0, 'stuck in a pit']]),
    hurting: of([[c.bleeds.length > 0, 'bleeding']]),
    fleeing: of([[c.fleeing > 0, 'running away']]),
  };
}

/** The halo a monster shows: the first family it has a condition in, or none. */
export function haloOf(m: Monster): Halo | null {
  const families = conditionsByFamily(m);
  return HALOS.find((h) => (families[h.id]?.length ?? 0) > 0) ?? null;
}

/** Every condition a monster has, in words, such as ["asleep", "bleeding"]. */
export function conditionWords(m: Monster): string[] {
  return Object.values(conditionsByFamily(m)).flat();
}

/**
 * The first time a halo colour is looked at this run, what the colour
 * means, such as "Blue halo: it cannot act." Null once it is known. The
 * look itself names the conditions. Learned colours are added to the set.
 */
export function haloLesson(m: Monster, learned: Set<string>): string | null {
  const halo = haloOf(m);
  if (!halo || learned.has(halo.id)) return null;
  learned.add(halo.id);
  return `${halo.colourName} halo: ${halo.meaning}.`;
}
