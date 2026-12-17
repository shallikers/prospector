import type { Group } from 'three';
import { recoloured, type CatalogueSection } from '../catalogue';
import {
  DRAGON_BELLY,
  DRAGON_SCALE,
  DRAGON_WING,
  GIANT_BOULDER,
  GIANT_CLOTH,
  GIANT_HAIR,
  GIANT_SKIN,
  collectorModel,
  elderDragonModel,
  ettinModel,
  fireImpConjurerModel,
  fireImpModel,
  gemGolemModel,
  hellHoundModel,
  ironGolemModel,
  jabberwockModel,
  minotaurModel,
  purpleWormModel,
  salamanderModel,
  stoneGiantModel,
  wumpusModel,
  youngDragonModel,
} from '../fireMonsters';

/** The Fire Deep (levels 17–18), the Maze (level 19) and the guardians of the Temple of Yoblled (level 20). */
export const section: CatalogueSection = {
  title: 'Monsters 17–20: the Fire Deep, the Maze and the Temple',
  order: 40,
  category: 'creature',
  entries: [
    { id: 'salamander', name: 'salamander', letter: ':', note: 'A lizard with glowing flame frills. Fire Deep and the Maze, levels 17–19', build: salamanderModel },
    { id: 'fire-imp', name: 'fire imp', letter: 'i', note: 'Small horned imp holding a ball of fire. Fire Deep and the Maze, levels 17–19', build: fireImpModel },
    { id: 'fire-imp-conjurer', name: 'fire imp conjurer', letter: 'i', note: 'Robed imp with a burning staff in a summoning circle: calls up more imps', build: fireImpConjurerModel },
    { id: 'hell-hound', name: 'hell hound', letter: 'd', note: 'Last of the jackal family: black, ember eyes, furnace mouth. Hunts in packs', build: hellHoundModel },
    { id: 'stone-giant', name: 'stone giant', letter: 'H', note: 'Grey giant with a boulder on its shoulder to throw', build: stoneGiantModel },
    {
      id: 'fire-giant',
      name: 'fire giant',
      letter: 'H',
      note: 'Fire variant of the stone giant: red-black, flaming hair, a molten boulder',
      build: recoloured(
        stoneGiantModel,
        [
          [GIANT_SKIN, 0xa8301c],
          [GIANT_CLOTH, 0x241414],
          [GIANT_HAIR, 0xff7a1a],
          [GIANT_BOULDER, 0xff6a20],
        ],
        0.35,
      ),
    },
    {
      id: 'frost-giant',
      name: 'frost giant',
      letter: 'H',
      note: 'Cold variant of the stone giant: pale blue, white beard, a block of ice',
      build: recoloured(stoneGiantModel, [
        [GIANT_SKIN, 0xb4d4e8],
        [GIANT_CLOTH, 0x46668a],
        [GIANT_HAIR, 0xf4fbff],
        [GIANT_BOULDER, 0xd8f0ff],
      ]),
    },
    { id: 'iron-golem', name: 'iron golem', letter: "'", note: 'Slow, riveted, hits hardest of all. Furnace glows in its chest', build: ironGolemModel },
    { id: 'young-red-dragon', name: 'young red dragon', letter: 'D', note: 'Wings folded, about 1.4 squares long. Breathes fire; guards a gem hoard', build: youngDragonModel },
    {
      id: 'young-white-dragon',
      name: 'young white dragon',
      letter: 'D',
      note: 'White variant: breathes cold',
      build: recoloured(youngDragonModel, [
        [DRAGON_SCALE, 0xe4ecf2],
        [DRAGON_BELLY, 0xa8c4da],
        [DRAGON_WING, 0x9ab4c8],
      ]),
    },
    {
      id: 'young-blue-dragon',
      name: 'young blue dragon',
      letter: 'D',
      note: 'Blue variant: breathes lightning',
      build: recoloured(youngDragonModel, [
        [DRAGON_SCALE, 0x2a5ab8],
        [DRAGON_BELLY, 0x9cd0f0],
        [DRAGON_WING, 0x1a3478],
      ]),
    },
    { id: 'purple-worm', name: 'purple worm', letter: 'w', note: 'Rears out of a hole in the floor: waits below and swallows prey whole', build: purpleWormModel },
    { id: 'ettin', name: 'ettin', letter: 'H', note: 'Two heads, so never surprised. Drags a great club', build: ettinModel },
    { id: 'jabberwock', name: 'Jabberwock', letter: 'J', note: 'Fast and devastating: eyes of flame, whiskered fish head, bat wings. A Lewis Carroll nod', build: jabberwockModel },
    { id: 'minotaur', name: 'minotaur', letter: 'H', note: 'The Maze, level 19: bull-headed, huge, great axe. Wanders the maze', build: minotaurModel },
    { id: 'wumpus', name: 'wumpus', letter: 'q', note: 'The Maze: a squat, shaggy beast on suckered feet. A nod to an old cave hunt', build: () => grown(wumpusModel(), 1.25) },
    { id: 'gem-golem', name: 'gem golem', letter: "'", note: 'Temple guardian: built of crystals, ruby heart, carries a great gem', build: gemGolemModel },
    { id: 'elder-dragon', name: 'elder dragon', letter: 'D', note: 'Temple guardian: huge, gold and bronze, wings half spread over its hoard', build: elderDragonModel },
    { id: 'the-collector', name: 'the Collector', letter: '@', note: 'Temple guardian: comic hoarder with monocle, sack and cabinet of curios. Wants the Amulet', build: collectorModel },
  ],
};

/** A model made bigger all over, keeping its feet on the floor. */
function grown(model: Group, factor: number): Group {
  model.scale.multiplyScalar(factor);
  return model;
}
