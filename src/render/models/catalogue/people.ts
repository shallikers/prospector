import type { CatalogueSection } from '../catalogue';
import { oracleModel, rescuerModel, sanctuaryAttendantModel, shopkeeperModel } from '../people';

/** The friendly people the prospector meets. */
export const section: CatalogueSection = {
  title: 'People: the Oracle, shopkeepers and the rescuer',
  order: 50,
  category: 'creature',
  entries: [
    { id: 'oracle', name: 'the Not-for-Profit Oracle', letter: '@', note: 'Serene seer over a vapour tripod. The collection bowl funds the temple', build: oracleModel },
    { id: 'shopkeeper', name: 'shopkeeper', letter: '@', note: 'Gnome trader with an apron and a balance scale: payment is in gems', build: shopkeeperModel },
    { id: 'rescuer', name: 'rescuer', letter: '@', note: 'Comes down with rope, lamp and stretcher to fetch a fallen prospector', build: rescuerModel },
    { id: 'sanctuary-attendant', name: 'sanctuary attendant', letter: '@', note: 'Serene keeper of a sanctuary, in pale greens and silver', build: sanctuaryAttendantModel },
  ],
};
