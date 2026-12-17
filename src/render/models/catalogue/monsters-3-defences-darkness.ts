import { DEFAULT_LOOK, paletteFor } from '../../../lab/lookSettings';
import { recoloured, type CatalogueSection } from '../catalogue';
import {
  FIRE_DWARF_SWAPS,
  batSwarmModel,
  blackPuddingModel,
  dwarfBerserkerModel,
  dwarfCaptainModel,
  dwarfModel,
  gloamModel,
  greatSpiderModel,
  lampEaterModel,
  lurkerAboveModel,
  mimicModel,
  ogreLordModel,
  ogreModel,
  piercerModel,
  strayDwarfModel,
  trapperModel,
  webWeaverModel,
  xornModel,
} from '../deepMonsters';

/** The dwarves' stronghold under the river, its ogres, and the dark levels below it. */
const palette = paletteFor(DEFAULT_LOOK);

export const section: CatalogueSection = {
  title: 'Monsters 12–16: the Defences, the Twisting Caves and the Darkness',
  order: 30,
  category: 'creature',
  entries: [
    { id: 'dwarf', name: 'dwarf', letter: 'h', note: 'Gone bad on the mushrooms: odd eyes, a glowing mushroom in the belt, a pick', build: dwarfModel },
    { id: 'dwarf-captain', name: 'dwarf captain', letter: 'h', note: 'Steel breastplate, horned helm and a war hammer', build: dwarfCaptainModel },
    { id: 'dwarf-berserker', name: 'dwarf berserker', letter: 'h', note: 'Bare-armed, wild beard, an axe in each hand', build: dwarfBerserkerModel },
    { id: 'stray-dwarf', name: 'stray dwarf', letter: 'h', note: 'Lost in the Mushroom Forest: ragged, hunched, holding a glowing mushroom', build: strayDwarfModel },
    { id: 'fire-dwarf', name: 'fire dwarf', letter: 'h', note: 'Fire variant: ember reds that glow. Fire Deep, levels 17–18', build: recoloured(dwarfModel, FIRE_DWARF_SWAPS, 0.4) },
    { id: 'ogre', name: 'ogre', letter: 'O', note: 'Hired muscle for the dwarves: pot belly, tusks and a log club', build: ogreModel },
    { id: 'ogre-lord', name: 'ogre lord', letter: 'O', note: 'Bigger, with an iron helmet and a spiked, iron-banded club', build: ogreLordModel },
    { id: 'web-weaver', name: 'web weaver', letter: 's', note: 'A slim pale spider spinning a thread up into the dark', build: webWeaverModel },
    { id: 'great-spider', name: 'great spider', letter: 'S', note: 'Heart of the spiders\u2019 lair: huge, black, pale-marked back, glowing eyes', build: greatSpiderModel },
    { id: 'lamp-eater', name: 'lamp-eater', letter: 'y', note: 'A dark moth drawn to light; its maw glows with what it ate. Dims the lantern', build: lampEaterModel },
    { id: 'gloam', name: 'the Gloam', letter: 'v', note: 'A shapeless darkness with two pale eyes. Lives only in total dark', build: gloamModel },
    { id: 'vampire-bat-swarm', name: 'vampire bat swarm', letter: 'B', note: 'Six small red-eyed bats hovering round a centre', build: batSwarmModel },
    { id: 'piercer', name: 'piercer', letter: 'p', note: 'A stony cone hanging from the ceiling, ready to drop', build: piercerModel },
    { id: 'lurker-above', name: 'lurker above', letter: 't', note: 'A flat ray spread on the ceiling, rim and feelers hanging down', build: lurkerAboveModel },
    { id: 'trapper', name: 'trapper', letter: 't', note: 'Lies flat as a floor slab in the floor\u2019s colour; only a mouth seam gives it away', build: () => trapperModel(palette.floor) },
    { id: 'black-pudding', name: 'black pudding', letter: 'P', note: 'A glossy black blob with bubbles. Splits when hit with metal', build: blackPuddingModel },
    { id: 'xorn', name: 'xorn', letter: 'X', note: 'A stone barrel with three arms and a mouth on top. Moves through rock and eats gems', build: xornModel },
    { id: 'mimic', name: 'mimic', letter: 'm', note: 'A treasure chest with teeth just showing under the lid', build: mimicModel },
  ],
};
