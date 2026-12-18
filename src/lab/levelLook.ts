import biomePalettes from '../data/biomePalettes.json';
import looks from '../data/levelLooks.json';
import type { FinishArea } from '../render/finish';
import type { GeneratedLevel, Ground, Square } from '../rules/levels/level';
import { TileMap } from '../rules/tileMap';
import { paletteFor, type LookSettings, type Palette } from './lookSettings';

/**
 * Turns a generated level into what the look lab's renderer draws: a tile
 * map of letters, and the finish of every open square. The generator's
 * grounds are richer than the look lab's tiles, so a few are drawn as the
 * nearest tile with something laid on top: water on floor, lava in a chasm,
 * rubble and webs on floor. A portcullis is a gap in the wall, and the
 * gate's own model stands in it.
 */

/** Something the tile map cannot show, drawn on top of a square. */
export type Overlay = 'shallowWater' | 'deepWater' | 'lava' | 'rubble' | 'web' | 'stairsUp' | 'bridge' | 'portcullis';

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
  readonly palettes?: readonly string[];
  readonly wear?: Partial<LookSettings['wear']>;
  readonly light?: Partial<LookSettings['light']>;
}

/** A biome palette: the look lab's surfaces, and colours for the biome's water and lava if it has its own. */
export interface BiomePalette extends Palette {
  readonly water?: Partial<Record<'shallow' | 'deep' | 'lava', { readonly shore?: string; readonly colour?: string; readonly hot?: string }>>;
}

const BIOME_PALETTES = biomePalettes.palettes as Readonly<Record<string, BiomePalette>>;

export function biomeLook(biome: string): BiomeLook {
  const own = (looks.biomes as Readonly<Record<string, Partial<BiomeLook>>>)[biome] ?? {};
  return { ...looks.default, ...own };
}

/** The look lab's settings, with the biome's own dug rock, wear and darkness in place of the lab's. */
export function settingsFor(biome: string, settings: LookSettings): LookSettings {
  const look = biomeLook(biome);
  return {
    ...settings,
    dug: { rounding: look.rounding, roughness: look.roughness, bumps: look.bumps },
    wear: { ...settings.wear, ...look.wear },
    light: { ...settings.light, ...look.light },
  };
}

/** The palettes suggested for a biome, by id, in order. */
export function palettesOf(biome: string): readonly { readonly id: string; readonly name: string }[] {
  return (biomeLook(biome).palettes ?? []).flatMap((id) => {
    const palette = BIOME_PALETTES[id];
    return palette ? [{ id, name: palette.name }] : [];
  });
}

/** A biome palette by id, or the look lab's own palette when the id is not one. */
export function biomePalette(id: string, settings: LookSettings): BiomePalette {
  return BIOME_PALETTES[id] ?? paletteFor(settings);
}

const OVERLAID: Partial<Record<Ground, Overlay>> = {
  shallowWater: 'shallowWater',
  deepWater: 'deepWater',
  lava: 'lava',
  rubble: 'rubble',
  web: 'web',
  stairsUp: 'stairsUp',
  bridge: 'bridge',
  portcullis: 'portcullis',
};

/** Door models that stand in a doorway in place of the plain door. */
const DOOR_MODELS: ReadonlySet<string> = new Set(['cell-door', 'iron-door-closed', 'iron-door-open']);

export function lookOf(level: GeneratedLevel): LevelLook {
  const look = biomeLook(level.biome);
  const squareAt = (x: number, y: number): Square | undefined =>
    x >= 0 && y >= 0 && x < level.width && y < level.height ? level.squares[y * level.width + x] : undefined;
  const floorLetter = (square: Square): string => (square.lit ? '.' : ',');
  /** A wall is masonry where it was built; anywhere else it is the rock itself. */
  const solid = (square: Square): string => (square.made === 'built' ? '-' : ' ');

  // A square with its own door model (a cell door, an iron door) shows that model, not the plain wooden door.
  const ownDoor = new Set(level.features.filter((f) => DOOR_MODELS.has(f.id)).map((f) => `${f.x},${f.y}`));
  const rows: string[] = [];
  const overlays: { kind: Overlay; x: number; y: number }[] = [];
  for (let y = 0; y < level.height; y++) {
    let row = '';
    for (let x = 0; x < level.width; x++) {
      const square = squareAt(x, y) ?? { ground: 'rock', lit: false, made: 'natural' };
      const overlay = OVERLAID[square.ground];
      if (overlay) overlays.push({ kind: overlay, x, y });
      row += square.ground === 'door' && ownDoor.has(`${x},${y}`) ? floorLetter(square) : letterFor(square, floorLetter, solid);
    }
    rows.push(row);
  }
  const map = TileMap.parse(rows);

  // The finish, one run of like squares at a time along each row.
  const finish: FinishArea[] = [];
  const conditionOf = (square: Square): { made: string; condition: string } | null => {
    // Solid ground has no floor finish, and nor does a chasm: a dug floor laid there would cover the drop.
    const bare: readonly Ground[] = ['rock', 'wall', 'secretDoor', 'chasm'];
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
      return '+';
    case 'stairsDown':
      return '>';
    case 'chasm':
      return ':';
    // Deep water and lava lie on rock floor, under their own surface, so their shores can be round.
    case 'deepWater':
    case 'lava':
      return floor(square);
    case 'pillar':
      return 'I';
    case 'bridge':
    case 'floor':
    case 'stairsUp':
    case 'shallowWater':
    case 'rubble':
    case 'web':
    // A portcullis is a gap in the wall with the gate's own model standing in it, not a door.
    case 'portcullis':
      return floor(square);
  }
}
