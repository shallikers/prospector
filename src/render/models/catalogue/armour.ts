import type { CatalogueSection } from '../catalogue';
import { bootsModel, helmetModel, leatherJerkinModel, mailShirtModel, plateCuirassModel, shieldModel } from '../gear';

/** The three weights of body armour on stands, and loose pieces lying on the floor. */
export const section: CatalogueSection = {
  title: 'Armour',
  order: 61,
  category: 'armour',
  entries: [
    { id: 'leather-jerkin', name: 'leather jerkin', note: 'Light armour: quiet. The prospector starts in one', build: leatherJerkinModel },
    { id: 'mail-shirt', name: 'mail shirt', note: 'Medium armour: banded grey rings, short sleeves', build: mailShirtModel },
    { id: 'plate-cuirass', name: 'plate cuirass', note: 'Heavy armour: blocks most, but loud', build: plateCuirassModel },
    { id: 'helmet', name: 'helmet', note: 'Steel cap with a nose guard', build: helmetModel },
    { id: 'shield', name: 'shield', note: 'Round wooden shield with an iron boss', build: shieldModel },
    { id: 'boots', name: 'boots', note: 'A pair of leather boots, one fallen over', build: bootsModel },
  ],
};
