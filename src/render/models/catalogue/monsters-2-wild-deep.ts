import { recoloured, type CatalogueSection } from '../catalogue';
import {
  ICE_TROLL_SWAPS,
  ROCK_TROLL_SWAPS,
  caveOrcModel,
  gelatinousCubeModel,
  giantBeetleModel,
  giantEelModel,
  giantSlugModel,
  giantSpiderModel,
  gnollChieftainModel,
  gnollModel,
  gnollShamanModel,
  fogCloudModel,
  killerBeeModel,
  memoryMothModel,
  nymphModel,
  owlbearModel,
  queenBeeModel,
  riverCrabModel,
  rustMonsterModel,
  scorpionModel,
  soldierAntModel,
  trollModel,
  violetFungusModel,
} from '../wildMonsters';

/** The monsters of levels 6 to 11: the Wild Deep, the River Argand and the Mushroom Forest. */
export const section: CatalogueSection = {
  title: 'Monsters 6–11: the Wild Deep, the River and the Mushroom Forest',
  order: 20,
  category: 'creature',
  entries: [
    { id: 'killer-bee', name: 'killer bee', letter: 'a', note: 'Small, striped and hovering. The Wild Deep, levels 6–9', build: killerBeeModel },
    { id: 'queen-bee', name: 'queen bee', letter: 'a', note: 'Bigger and darker gold, with a little crown', build: queenBeeModel },
    { id: 'soldier-ant', name: 'soldier ant', letter: 'a', note: 'Red-brown, big head and crossed mandibles', build: soldierAntModel },
    { id: 'rust-monster', name: 'rust monster', letter: 'R', note: 'Banded like an armadillo; feathery antennae taste metal', build: rustMonsterModel },
    { id: 'nymph', name: 'nymph', letter: 'n', note: 'A fey thief in a leaf gown, holding a stolen mirror', build: nymphModel },
    { id: 'cave-orc', name: 'cave orc', letter: 'o', note: 'Hunched, grey-green, red eyes for the dark, scrap armour', build: caveOrcModel },
    { id: 'giant-spider', name: 'giant spider', letter: 's', note: 'Hairy brown body on eight high-kneed legs, red eyes', build: giantSpiderModel },
    { id: 'giant-beetle', name: 'giant beetle', letter: 'a', note: 'Glossy black shell and a curved horn', build: giantBeetleModel },
    { id: 'scorpion', name: 'scorpion', letter: 's', note: 'Pincers forward, tail curled over its back', build: scorpionModel },
    { id: 'gnoll', name: 'gnoll', letter: 'g', note: 'Hyena-headed, spotted fur, spear', build: gnollModel },
    { id: 'gnoll-chieftain', name: 'gnoll chieftain', letter: 'g', note: 'Bigger, red cloak, skull trophies, great axe', build: gnollChieftainModel },
    { id: 'gnoll-shaman', name: 'gnoll shaman', letter: 'g', note: 'Robe, feather fetishes, skull staff with a green light', build: gnollShamanModel },
    { id: 'troll', name: 'troll', letter: 'T', note: 'Tall, stooped, long arms, warty. Lives under the bridge. The River Argand, level 10', build: trollModel },
    { id: 'rock-troll', name: 'rock troll', letter: 'T', note: 'Stone-grey variant. The Defences', build: recoloured(trollModel, ROCK_TROLL_SWAPS) },
    { id: 'ice-troll', name: 'ice troll', letter: 'T', note: 'Frosty blue variant with white hair, a touch bigger. The Twisting Caves', build: recoloured(ice(), ICE_TROLL_SWAPS) },
    { id: 'giant-eel', name: 'giant eel', letter: ';', note: 'Arching out of the water; the floor is the surface', build: giantEelModel },
    { id: 'river-crab', name: 'river crab', letter: 'c', note: 'Broad spiked shell, big claws held up', build: riverCrabModel },
    { id: 'fog-cloud', name: 'fog cloud', letter: 'v', note: 'Pale see-through lumps drifting, two dim eyes', build: fogCloudModel },
    { id: 'memory-moth', name: 'memory moth', letter: 'B', note: 'Large pale moth with softly glowing eye-spots. The Mushroom Forest, level 11', build: memoryMothModel },
    { id: 'owlbear', name: 'owlbear', letter: 'Y', note: 'A bear on its hind legs with an owl face and beak', build: owlbearModel },
    { id: 'gelatinous-cube', name: 'gelatinous cube', letter: 'b', note: 'See-through green block with a skull, a bone and coins inside', build: gelatinousCubeModel },
    { id: 'giant-slug', name: 'giant slug', letter: 'w', note: 'Fat and glossy, eye stalks, slime trail', build: giantSlugModel },
    { id: 'violet-fungus', name: 'violet fungus', letter: 'F', note: 'Glowing violet mushroom whose tendrils hold on to you', build: violetFungusModel },
  ],
};

/** The ice troll is a touch bigger than the others. */
function ice(): () => ReturnType<typeof trollModel> {
  return () => {
    const model = trollModel();
    model.scale.setScalar(1.08);
    return model;
  };
}
