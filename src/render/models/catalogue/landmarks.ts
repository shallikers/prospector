import type { CatalogueSection } from '../catalogue';
import * as l from '../landmarks';

/** Landmarks with carved words, their scrolls, and the treasure vault they lead to. */
export const section: CatalogueSection = {
  title: 'Landmarks: XYZZY, PLOVER, obelisks and the vault',
  order: 85,
  category: 'scenery',
  entries: [
    { id: 'xyzzy-boulder', name: 'XYZZY boulder', note: 'Old Mine. Reading a scroll of XYZZY brings you back here, with flashing lights', build: l.xyzzyBoulderModel },
    { id: 'obelisk', name: 'obelisk', note: 'Artifact rooms: stands in a 3 by 3 shrine. Reading its runes teaches a skill', build: l.obeliskModel },
    { id: 'plover-monolith', name: 'PLOVER monolith', note: 'Stands in the treasure vault, where you arrive', build: l.ploverMonolithModel },
    { id: 'monolith', name: 'monolith', note: 'Reading its engraving the first time teaches a skill', build: l.monolithModel },
    { id: 'xyzzy-scroll', name: 'scroll of XYZZY', note: 'Pale green seal. Found in some artifact rooms; takes you back to the XYZZY boulder', build: l.xyzzyScrollModel },
    { id: 'plover-scroll', name: 'scroll of PLOVER', note: 'Sea-green seal. Always named. Takes you to the vault; the vault holds another that takes you back', build: l.ploverScrollModel },
    { id: 'treasure-chest', name: 'treasure chest', note: 'Open, heaped with gems', build: l.treasureChestModel },
    { id: 'vault-hoard', name: 'vault hoard', note: 'The treasure vault: chest, spilled gems and gold bars', build: l.vaultHoardModel },
  ],
};
