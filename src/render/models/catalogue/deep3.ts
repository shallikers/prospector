import type { CatalogueSection } from '../catalogue';
import { templeGreatArchModel } from '../deep3';

/** Pieces for the deep levels: the Temple of Yoblled's great arch. */
export const section: CatalogueSection = {
  title: 'The Temple of Yoblled',
  order: 83,
  category: 'scenery',
  entries: [
    { id: 'temple-great-arch', name: 'temple great arch', note: 'Temple (20): the temple door, 3 squares wide, centred on the middle one. Gold bands, keystone, frieze and sun', build: () => templeGreatArchModel() },
  ],
};
