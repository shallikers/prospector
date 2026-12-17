import type { CatalogueSection } from '../catalogue';
import * as l from '../landmarks';

/** Landmarks with carved words, their scrolls, and the treasure vault they lead to. */
export const section: CatalogueSection = {
  title: 'Landmarks: XYZZY, PLOVER and the vault',
  order: 85,
  category: 'scenery',
  entries: [
    { id: 'xyzzy-boulder', name: 'XYZZY boulder', note: 'Gives a scroll of XYZZY. Reading it brings you back here, with flashing lights', build: l.xyzzyBoulderModel },
    { id: 'plover-monolith', name: 'PLOVER monolith', note: 'Gives a scroll of PLOVER. Read beside another PLOVER monolith, it takes you to the vault', build: l.ploverMonolithModel },
    { id: 'monolith', name: 'monolith', note: 'Reading its engraving the first time teaches a skill', build: l.monolithModel },
    { id: 'xyzzy-scroll', name: 'scroll of XYZZY', note: 'Pale green seal', build: l.xyzzyScrollModel },
    { id: 'plover-scroll', name: 'scroll of PLOVER', note: 'Sea-green seal', build: l.ploverScrollModel },
    { id: 'treasure-chest', name: 'treasure chest', note: 'Open, heaped with gems', build: l.treasureChestModel },
    { id: 'vault-hoard', name: 'vault hoard', note: 'The treasure vault: chest, spilled gems and gold bars', build: l.vaultHoardModel },
  ],
};
