import type { CatalogueSection } from '../catalogue';
import { recoloured } from '../catalogue';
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
    {
      id: 'glowing-mail-shirt',
      name: 'mail shirt, glowing',
      note: 'Enchanted: a cool blue glow. Glowing armour gives a little light',
      build: recoloured(mailShirtModel, [[0x9ca3aa, 0x9fc4ff], [0x777e86, 0x6f8fd0]], 0.45),
    },
    {
      id: 'dazzling-plate-cuirass',
      name: 'plate cuirass, dazzling',
      note: 'The top enchantment: a family heirloom, three times at risk of crumbling to get here',
      build: recoloured(plateCuirassModel, [[0xc0c8d0, 0xfff0b8], [0x99a2ac, 0xf0c860]], 0.8),
    },
    { id: 'helmet', name: 'helmet', note: 'Steel cap with a nose guard', build: helmetModel },
    { id: 'shield', name: 'shield', note: 'Round wooden shield with an iron boss', build: shieldModel },
    { id: 'boots', name: 'boots', note: 'A pair of leather boots, one fallen over', build: bootsModel },
  ],
};
