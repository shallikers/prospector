import type { CatalogueSection, ModelEntry } from '../catalogue';
import { recoloured } from '../catalogue';
import {
  BOOK_COVER,
  POTION_LIQUID,
  SCROLL_RIBBON,
  SCROLL_SEAL,
  WAND_LOOKS,
  amuletModel,
  castleMushroomModel,
  closedBookModel,
  displayCounterModel,
  gemPouchModel,
  glowingMushroomModel,
  keyModel,
  lanternModel,
  oilFlaskModel,
  openBookModel,
  openScrollModel,
  rationsModel,
  ringModel,
  rolledScrollModel,
  ropeCoilModel,
  roundFlaskModel,
  shopShelvesModel,
  squareBottleModel,
  stopperedJugModel,
  tallVialModel,
  thickTomeModel,
  touchstoneModel,
  wandModel,
  wandStandModel,
} from '../goods';

/** The potion shapes, used in turn for the fourteen unidentified looks. */
const flasks = [roundFlaskModel, tallVialModel, squareBottleModel, stopperedJugModel] as const;
const flaskNames = ['round flask', 'tall vial', 'square bottle', 'stoppered jug'] as const;

/** One look per potion type (about 14 in the requirements): a word for the liquid and its colour. */
const potionLooks: readonly (readonly [word: string, colour: number])[] = [
  ['fizzy blue', POTION_LIQUID],
  ['ruby', 0xd81a3a],
  ['murky', 0x5a5a32],
  ['emerald', 0x1fbf5f],
  ['amber', 0xf0a020],
  ['milky', 0xeeeae0],
  ['violet', 0x8a3ad8],
  ['golden', 0xffd040],
  ['inky', 0x22224a],
  ['pink', 0xff7ab0],
  ['smoky', 0x8a8a90],
  ['orange', 0xff6a1a],
  ['bubbly green', 0x9ae03a],
  ['silvery', 0xc8d8e8],
];

const potions: ModelEntry[] = potionLooks.map(([word, colour], i) => {
  const shape = i % flasks.length;
  const flask = flasks[shape] ?? roundFlaskModel;
  return {
    id: `${word.replace(/ /g, '-')}-potion`,
    name: `${word} potion`,
    note: `Unidentified look, in a ${flaskNames[shape] ?? 'flask'}`,
    build: colour === POTION_LIQUID ? flask : recoloured(flask, [[POTION_LIQUID, colour]], 0.4),
  };
});

/** Scroll labels, each with its own seal and ribbon. */
const scrollLooks: readonly (readonly [label: string, seal: number, ribbon: number])[] = [
  ['XOR FEB', SCROLL_SEAL, SCROLL_RIBBON],
  ['PLINK OWA', 0x2a5ab0, 0x1a3a80],
  ['MOR TUZZ', 0x2a8a3a, 0x1a6a2a],
  ['ISK VARRO', 0x2a2228, 0x4a3a48],
  ['DUB NEMI', 0xe0b020, 0x8a2a8a],
];

const scrolls: ModelEntry[] = scrollLooks.map(([label, seal, ribbon]) => ({
  id: `scroll-${label.toLowerCase().replace(/ /g, '-')}`,
  name: `scroll labelled ${label}`,
  note: 'Unidentified look: rolled, with a wax seal and ribbon',
  build: seal === SCROLL_SEAL ? rolledScrollModel : recoloured(rolledScrollModel, [[SCROLL_SEAL, seal], [SCROLL_RIBBON, ribbon]]),
}));

const wands: ModelEntry[] = Object.entries(WAND_LOOKS).map(([material, look]) => ({
  id: `${material}-wand`,
  name: `${material} wand`,
  note: `Unidentified look, one of ten. Tip: ${look.tipShape}`,
  build: () => wandModel(look),
}));

export const section: CatalogueSection = {
  title: 'Items: potions, scrolls, wands, rings and more',
  order: 70,
  category: 'item',
  entries: [
    ...potions,
    ...scrolls,
    { id: 'open-scroll', name: 'open scroll', note: 'A scroll being read: flat, with its ends curled', build: openScrollModel },
    ...wands,
    { id: 'gold-ring', name: 'gold ring', note: 'With a ruby. Rings work while worn', build: () => ringModel({ metal: 0xf2c230, stone: 0xff2f4a }) },
    { id: 'silver-ring', name: 'silver ring', note: 'With a sapphire', build: () => ringModel({ metal: 0xd8dde2, stone: 0x3f7dff }) },
    { id: 'iron-ring', name: 'iron ring', note: 'With a dull green stone', build: () => ringModel({ metal: 0x6e737a, stone: 0x4f9f6f }) },
    { id: 'copper-ring', name: 'copper ring', note: 'A plain band', build: () => ringModel({ metal: 0xc87a42 }) },
    { id: 'closed-book', name: 'book', note: 'Read for a temporary skill, or take home to the library', build: closedBookModel },
    { id: 'blue-book', name: 'blue book', note: 'Colour variant', build: recoloured(closedBookModel, [[BOOK_COVER, 0x2a4a8a]]) },
    { id: 'green-book', name: 'green book', note: 'Colour variant', build: recoloured(closedBookModel, [[BOOK_COVER, 0x2a6a3a]]) },
    { id: 'thick-tome', name: 'thick tome', note: 'A weighty book with brass corners and a clasp', build: thickTomeModel },
    { id: 'open-book', name: 'open book', note: 'A book lying open', build: openBookModel },
    { id: 'touchstone', name: 'touchstone', note: 'Rare. Tells gems from glass', build: touchstoneModel },
    { id: 'spare-lantern', name: 'lantern', note: 'A spare lantern. Its core glows', build: lanternModel },
    { id: 'lantern-oil', name: 'flask of lantern oil', note: 'Not in the stage 1 requirements', build: oilFlaskModel },
    { id: 'rations', name: 'rations', note: 'Bread, cheese and a sack. Stage 1 has no food or hunger', build: rationsModel },
    { id: 'gem-pouch', name: 'gem pouch', note: 'Payment is in gems, so a pouch of them, not coins', build: gemPouchModel },
    { id: 'iron-key', name: 'key', note: 'An iron key. Not in the stage 1 requirements', build: keyModel },
    { id: 'rope-coil', name: 'coil of rope', note: 'Not in the stage 1 requirements', build: ropeCoilModel },
    { id: 'amulet-of-yoblled', name: 'the Amulet of Yoblled', note: 'Fortune itself. Level 20. Gold sunburst with a glowing heart gem', build: amuletModel },
    { id: 'glowing-mushrooms', name: 'glowing mushrooms', note: 'A cluster that gives light. Not in the stage 1 requirements', build: glowingMushroomModel },
    { id: 'castle-mushroom', name: 'castle mushroom', note: 'Brings on visions. Turret-tiered purple cap, teal spots', build: castleMushroomModel },
    { id: 'shop-shelves', name: 'shop shelves', note: 'Shop furniture: potions, scrolls, books and wands. Shops are not in stage 1', build: shopShelvesModel },
    { id: 'display-counter', name: 'display counter', note: 'Shop furniture: rings and gems under glass', build: displayCounterModel },
    { id: 'wand-stand', name: 'wand stand', note: 'Shop furniture: a barrel of wands, tips glowing', build: wandStandModel },
  ],
};
