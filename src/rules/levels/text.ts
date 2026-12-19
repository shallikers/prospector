import type { GeneratedLevel, Ground } from './level';

/** One letter for each ground, close to Hack's, for printing a level as text. */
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

/**
 * A level as rows of letters, as Hack would print it. A dark floor is a
 * comma. Monsters show as their first letter in capitals where `who` is on,
 * blocking scenery as an O and loose items as a $.
 */
export function levelAsText(level: GeneratedLevel, who = true): string[] {
  const rows: string[][] = [];
  for (let y = 0; y < level.height; y++) {
    const row: string[] = [];
    for (let x = 0; x < level.width; x++) {
      const square = level.squares[y * level.width + x];
      if (!square) continue;
      row.push(square.ground === 'floor' && !square.lit ? ',' : LETTERS[square.ground]);
    }
    rows.push(row);
  }
  if (who) {
    for (const f of level.features) if (f.blocks && rows[f.y]) rows[f.y]![f.x] = 'O';
    for (const i of level.items) if (rows[i.y]) rows[i.y]![i.x] = '$';
    for (const m of level.monsters) if (rows[m.y]) rows[m.y]![m.x] = (m.id[0] ?? 'M').toUpperCase();
  }
  return rows.map((row) => row.join(''));
}
