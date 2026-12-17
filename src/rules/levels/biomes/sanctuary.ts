import MAP from '../../../data/levels/sanctuary.json';
import type { BiomeGenerator } from '../generate';
import type { LevelBuilder, LevelId } from '../level';
import { buildHandMap } from './temple';

/**
 * The Not-for-Profit Oracle's sanctuary, visited once per dive after
 * levels 4, 8, 12 and 16. A fixed, hand-made map in
 * data/levels/sanctuary.json: a small, calm temple above a fissure where
 * vapours rise, the Oracle's tripod set over it; the finest shop in the
 * dungeon, with a collection box for the temple roof; a fountain, benches
 * and a lantern tree; and the half-finished extension the way on runs
 * through. Lit throughout, and no monsters.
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
    );
    return b;
  },
};
