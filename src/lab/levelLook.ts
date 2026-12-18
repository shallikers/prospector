import looks from '../data/levelLooks.json';
import type { FinishArea } from '../render/finish';
import type { GeneratedLevel, Ground, Square } from '../rules/levels/level';
import { TileMap } from '../rules/tileMap';
import type { LookSettings } from './lookSettings';

/**
 * Turns a generated level into what the look lab's renderer draws: a tile
 * map of letters, and the finish of every open square. The generator's
 * grounds are richer than the look lab's tiles, so a few are drawn as the
 * nearest tile with something laid on top: water on floor, lava in a chasm,
 * rubble and webs on floor.
 */

/** Something the tile map cannot show, drawn on top of a square. */
export type Overlay = 'shallowWater' | 'deepWater' | 'lava' | 'rubble' | 'web' | 'stairsUp' | 'bridge';

export interface LevelLook {
  readonly map: TileMap;
  readonly finish: readonly FinishArea[];
  readonly overlays: readonly { readonly kind: Overlay; readonly x: number; readonly y: number }[];
}

interface BiomeLook {
  readonly built: string;
  readonly dug: string;
  readonly natural: string;
  readonly rounding: number;
  readonly roughness: number;
  readonly bumps: number;
}

export function biomeLook(biome: string): BiomeLook {
  const own = (looks.biomes as Readonly<Record<string, Partial<BiomeLook>>>)[biome] ?? {};
  return { ...looks.default, ...own };
}

/** The look lab's settings, with the biome's own dug rock in place of the lab's. */
export function settingsFor(biome: string, settings: LookSettings): LookSettings {
  const look = biomeLook(biome);
  return { ...settings, dug: { rounding: look.rounding, roughness: look.roughness, bumps: look.bumps } };
}

const OVERLAID: Partial<Record<Ground, Overlay>> = {
  shallowWater: 'shallowWater',
  deepWater: 'deepWater',
  lava: 'lava',
  rubble: 'rubble',
  web: 'web',
  stairsUp: 'stairsUp',
  bridge: 'bridge',
};

export function lookOf(level: GeneratedLevel): LevelLook {
  const look = biomeLook(level.biome);
  const squareAt = (x: number, y: number): Square | undefined =>
    x >= 0 && y >= 0 && x < level.width && y < level.height ? level.squares[y * level.width + x] : undefined;
  const floorLetter = (square: Square): string => (square.lit ? '.' : ',');
  /** A wall is masonry where it was built; anywhere else it is the rock itself. */
  const solid = (square: Square): string => (square.made === 'built' ? '-' : ' ');

  const rows: string[] = [];
  const overlays: { kind: Overlay; x: number; y: number }[] = [];
  for (let y = 0; y < level.height; y++) {
    let row = '';
    for (let x = 0; x < level.width; x++) {
      const square = squareAt(x, y) ?? { ground: 'rock', lit: false, made: 'natural' };
      const overlay = OVERLAID[square.ground];
      if (overlay) overlays.push({ kind: overlay, x, y });
      row += letterFor(square, floorLetter, solid);
    }
    rows.push(row);
  }
  const map = TileMap.parse(rows);

  // The finish, one run of like squares at a time along each row.
  const finish: FinishArea[] = [];
  const conditionOf = (square: Square): { made: string; condition: string } | null => {
    // Solid ground has no floor finish, and nor does a drop: a dug floor laid there would cover the chasm, the deep water or the lava.
    const bare: readonly Ground[] = ['rock', 'wall', 'secretDoor', 'chasm', 'deepWater', 'lava'];
    if (bare.includes(square.ground)) return null;
    if (square.made === 'built') return { made: 'built', condition: look.built };
    return { made: 'dug', condition: square.made === 'dug' ? look.dug : look.natural };
  };
  for (let y = 0; y < level.height; y++) {
    let start = 0;
    let run = null as { made: string; condition: string } | null;
    for (let x = 0; x <= level.width; x++) {
      const square = x < level.width ? squareAt(x, y) : undefined;
      const here = square ? conditionOf(square) : null;
      if (here?.made === run?.made && here?.condition === run?.condition) continue;
      if (run) finish.push({ from: [start, y], to: [x - 1, y], made: run.made, condition: run.condition });
      run = here;
      start = x;
    }
  }
  return { map, finish, overlays };
}

function letterFor(square: Square, floor: (square: Square) => string, solid: (square: Square) => string): string {
  switch (square.ground) {
    case 'rock':
      return ' ';
    case 'wall':
    case 'secretDoor':
      return solid(square);
    case 'corridor':
      return '#';
    case 'door':
    case 'portcullis':
      return '+';
    case 'stairsDown':
      return '>';
    case 'chasm':
    case 'deepWater':
    case 'lava':
      return ':';
    case 'pillar':
      return 'I';
    case 'bridge':
    case 'floor':
    case 'stairsUp':
    case 'shallowWater':
    case 'rubble':
    case 'web':
      return floor(square);
  }
}
