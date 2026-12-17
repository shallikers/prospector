import { DEFAULT_LOOK, paletteFor } from '../../../lab/lookSettings';
import type { CatalogueSection } from '../catalogue';
import { alarmTrapModel, dartTrapModel, hiddenPitModel, pitTrapModel, teleportTrapModel, trapdoorModel } from '../goods';

/** Traps fill their square, in the default palette's floor colours. */
const palette = paletteFor(DEFAULT_LOOK);

export const section: CatalogueSection = {
  title: 'Traps',
  order: 71,
  category: 'item',
  lifeSize: true,
  entries: [
    { id: 'pit-trap', name: 'pit', note: 'An open pit: a dark hole in a broken rim, spikes below', build: () => pitTrapModel(palette) },
    { id: 'hidden-pit', name: 'hidden pit', note: 'A cracked slab a shade off its neighbours. Intuition spots it', build: () => hiddenPitModel(palette) },
    { id: 'dart-trap', name: 'dart trap', note: 'A pressure plate, and a plate of dart holes on the far wall', build: () => dartTrapModel(palette) },
    { id: 'alarm-trap', name: 'alarm trap', note: 'A tripwire between two pegs, with a bell', build: () => alarmTrapModel(palette) },
    { id: 'teleport-trap', name: 'teleport trap', note: 'A faintly glowing rune circle. Not in the stage 1 trap list', build: teleportTrapModel },
    { id: 'trapdoor', name: 'trapdoor', note: 'A plank hatch in a stone frame. The hut has one down to the basement', build: () => trapdoorModel(palette) },
  ],
};
