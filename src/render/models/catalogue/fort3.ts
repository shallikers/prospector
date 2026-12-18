import type { CatalogueSection } from '../catalogue';
import * as f from '../fort3';

/** The dungeons of the Defences (12–13): the prison block and the torture chamber. */
export const section: CatalogueSection = {
  title: 'Prison and torture chamber',
  order: 82,
  category: 'scenery',
  entries: [
    { id: 'torture-rack', name: 'the rack', note: 'Defences, torture chamber: timber bed, rollers and slack ropes, east to west. Empty', build: f.tortureRackModel },
    { id: 'stocks', name: 'stocks', note: 'Defences, torture chamber: a split board with holes for head and hands', build: f.stocksModel },
    { id: 'hanging-cage', name: 'hanging cage', note: 'Defences, torture chamber: an empty iron cage on a gibbet, door ajar', build: f.hangingCageModel },
    { id: 'iron-chair', name: 'iron chair', note: 'Defences, torture chamber: cold iron, studs and open cuffs', build: f.ironChairModel },
    { id: 'tool-table', name: 'table of tools', note: 'Defences, torture chamber: tongs, pincers, hammer, saw, a pail of irons', build: f.toolTableModel },
    { id: 'brazier-irons', name: 'brazier with irons', note: 'Defences, torture chamber: irons heating in the coals; glows', build: f.brazierIronsModel },
    { id: 'wall-chains', name: 'chains on a wall', note: 'Defences: two rings, two chains, two cuffs. A wall fitting: the level draws the wall behind it', build: f.wallChainsFitting },
    { id: 'straw-pile', name: 'straw', note: 'Defences, prison cells: old straw for a bed', build: f.strawPileModel },
    { id: 'slop-bucket', name: 'slop bucket', note: 'Defences, prison cells: a hooped pail, lid askew', build: f.slopBucketModel },
    { id: 'shackled-skeleton', name: 'skeleton in shackles', note: 'Defences, prison cells: bones only, against the north wall', build: f.shackledSkeletonModel },
    { id: 'barred-window', name: 'barred window', note: 'Defences: a wall fitting, framed on both faces. See into a cell before you open its door', build: f.barredWindowModel },
    { id: 'key-rack', name: "gaoler's key rack", note: "Defences, gaoler's room: big iron keys on pegs, one missing. A wall fitting", build: f.keyRackFitting },
  ],
};
