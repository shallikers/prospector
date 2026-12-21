import type { Ground } from './level';

/** One letter for each ground, close to Hack's, as Hack would print a level. */
export const LETTERS: Readonly<Record<Ground, string>> = {
  rock: ' ',
  wall: '-',
  floor: '.',
  corridor: '#',
  door: '+',
  secretDoor: 'S',
  stairsUp: '<',
  stairsDown: '>',
  chasm: ':',
  shallowWater: '~',
  deepWater: 'W',
  lava: '=',
  bridge: '%',
  rubble: '^',
  pillar: 'I',
  web: '"',
  portcullis: '|',
};
