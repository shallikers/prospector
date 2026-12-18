import MAP from '../../../data/levels/sanctuary.json';
import type { BiomeGenerator } from '../generate';
import type { LevelBuilder, LevelId } from '../level';
import { buildHandMap } from './temple';

/**
 * The Not-for-Profit Oracle's sanctuary, visited once per dive after
 * levels 4, 8, 12 and 16. A fixed, hand-made map in
 * data/levels/sanctuary.json: a small, calm temple of modest rooms joined
 * by walled passages. A dug tunnel leads in from the stairs up to the
 * porch, where the attendant waits. The Oracle's tripod is set over a
 * fissure where vapours rise; there is the finest shop in the dungeon,
 * with a collection box for the temple roof; a fountain court with a
 * lantern tree; two cells; and the half-finished extension, past which a
 * dug tunnel runs to the way on. Lit throughout, and no monsters.
 */
export const generator: BiomeGenerator = {
  biome: 'sanctuary',
  variants: ['the sanctuary'],
  populated: false,
  build(_level: LevelId, _variant: string, seed: number): LevelBuilder {
    const b = buildHandMap(MAP, seed);
    b.notes.push(
      "The Not-for-Profit Oracle's sanctuary: the same on every visit. Safe: no monsters come here.",
      'The Oracle sits by the tripod over the fissure. The shop sells the finest goods in the dungeon, at prices that help fund the temple.',
      'A collection box by the shop door asks for gems towards the temple roof. The extension the way on runs through is still half built.',
      'A dug tunnel leads in from the stairs up. Small rooms are joined by narrow stone passages, with two loops round the Oracle.',
    );
    return b;
  },
};
