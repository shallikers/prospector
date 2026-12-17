import { DEFAULT_LOOK, paletteFor } from '../../../lab/lookSettings';
import type { CatalogueSection } from '../catalogue';
import { prospectorModel } from '../creatures';
import { stairsModel, wellModel } from '../features';
import { gemModel, pickModel, potionModel, scrollModel } from '../items';

/** The models already in the look lab, from batch 1. */
const palette = paletteFor(DEFAULT_LOOK);

export const section: CatalogueSection = {
  title: 'The look lab today (batch 1)',
  order: 0,
  category: 'item',
  entries: [
    { id: 'prospector', name: 'the prospector', letter: '@', note: 'Our hero: brass helmet, lantern and pick', build: prospectorModel },
    { id: 'potion', name: 'potion', build: potionModel },
    { id: 'scroll', name: 'scroll', build: scrollModel },
    { id: 'pick', name: 'pick', build: pickModel },
    { id: 'gem', name: 'gem', build: gemModel },
    { id: 'stairs', name: 'stairs down', ownFloor: true, lifeSize: true, build: () => stairsModel(palette) },
    { id: 'well', name: 'health well', lifeSize: true, build: () => wellModel(palette) },
  ],
};
