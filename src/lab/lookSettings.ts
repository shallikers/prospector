import lookLab from '../data/lookLab.json';
import palettes from '../data/palettes.json';
import { Signal } from '../core/signal';

export type CameraView = 'topDown' | 'tilted';
export type WallHeight = 'tall' | 'full' | 'half' | 'low';
/** Whether wall tops fade into the dark as they run back from the floor, or stay whole. */
export type WallTops = 'fade' | 'hard';
export type HudLayout = 'classic' | 'modern' | 'hybrid';

/** Every choice the look lab's settings panel can make. */
export interface LookSettings {
  readonly camera: { readonly view: CameraView; readonly tilt: number; readonly perspective: boolean };
  readonly walls: { readonly height: WallHeight; readonly tops: WallTops };
  /** Dug places: how round their corners, how rough their rock and how bumpy their floor, at their roughest. */
  readonly dug: { readonly rounding: number; readonly roughness: number; readonly bumps: number };
  /**
   * How worn the level looks, each from 0 to 1: how dirty, how strongly dug rock shows its layers and grain, how
   * broken the stone of a damaged built place is, and how much rubble has fallen from its walls.
   */
  readonly wear: { readonly dirt: number; readonly grain: number; readonly damage: number; readonly rubble: number };
  /** How big creatures and items are drawn, as a multiple of the size they were made at. */
  readonly modelSize: number;
  /** The natural pillar's shape: radii at the waist, foot and top, and how far it flares, in squares. */
  readonly pillar: { readonly waist: number; readonly foot: number; readonly top: number; readonly flare: number };
  readonly grid: { readonly gaps: boolean; readonly lineStrength: number; readonly reach: boolean; readonly target: boolean };
  readonly light: { readonly litRoom: number; readonly corridor: number; readonly darkRoom: number };
  readonly lanternRadius: number;
  readonly memory: { readonly brightness: number; readonly colour: number };
  readonly palette: string;
  /** Colours picked in the panel, laid over the palette's own. */
  readonly colours: SurfaceColours;
  readonly hud: HudLayout;
  readonly letters: boolean;
}

/** The surfaces whose colours can be picked in the panel, with their names there. */
export const SURFACES = [
  ['floor', 'Room floor'],
  ['floorAlt', 'Room floor, second tone'],
  ['strip', 'Floor strip by the walls'],
  ['corridor', 'Corridor floor'],
  ['roomWall', 'Room walls'],
  ['corridorWall', 'Corridor walls'],
  ['wallTop', 'Wall tops'],
] as const;

export type Surface = (typeof SURFACES)[number][0];
export type SurfaceColours = Readonly<Partial<Record<Surface, string>>>;

export interface HudColours {
  readonly panel: string;
  readonly text: string;
  readonly dim: string;
  readonly accent: string;
}

export interface Palette {
  readonly name: string;
  readonly about: string;
  readonly floor: string;
  readonly floorAlt: string;
  readonly corridor: string;
  /** The floor along the foot of a room wall. */
  readonly strip: string;
  readonly roomWall: string;
  readonly corridorWall: string;
  readonly wallTop: string;
  readonly wallSide: string;
  readonly door: string;
  readonly trim: string;
  readonly lowerFloor: string;
  readonly grid: string;
  readonly letter: string;
  readonly hud: HudColours;
}

export const PALETTES: Readonly<Record<string, Palette>> = palettes.palettes;
/** Each slider's lowest and highest value. JSON has no pairs, so each is checked to hold two numbers. */
export const RANGES = Object.fromEntries(
  Object.entries(lookLab.ranges).map(([name, range]) => {
    const [low, high] = range;
    if (low === undefined || high === undefined) throw new Error(`The look lab range ${name} needs two numbers`);
    return [name, [low, high] as const];
  }),
) as Readonly<Record<keyof typeof lookLab.ranges, readonly [number, number]>>;
export const WALL_HEIGHTS: Readonly<Record<WallHeight, number>> = lookLab.wallHeights;
if (!(lookLab.defaults.palette in PALETTES)) throw new Error(`The look lab's default palette "${lookLab.defaults.palette}" is not in the palettes data file`);
export const DEFAULT_LOOK: LookSettings = sanitiseLook(lookLab.defaults);

/** The palette the settings choose, with any colours picked in the panel laid over it. */
export function paletteFor(settings: LookSettings): Palette {
  const palette = PALETTES[settings.palette] ?? Object.values(PALETTES)[0];
  if (!palette) throw new Error('The palettes data file holds no palettes');
  return { ...palette, ...settings.colours };
}

/** A change to some settings: any part, any depth. */
export type LookChange = {
  readonly [K in keyof LookSettings]?: LookSettings[K] extends object ? Partial<LookSettings[K]> : LookSettings[K];
};

/**
 * Turn anything, such as a preset read back from the browser's storage,
 * into whole, valid settings. Missing or damaged values fall back to the
 * defaults, and numbers are kept inside their ranges.
 */
export function sanitiseLook(raw: unknown, fallback?: LookSettings): LookSettings {
  const base = fallback ?? (lookLab.defaults as unknown as LookSettings);
  const o = record(raw);
  const camera = record(o.camera);
  const walls = record(o.walls);
  const grid = record(o.grid);
  const light = record(o.light);
  const memory = record(o.memory);
  const dug = record(o.dug);
  const pillar = record(o.pillar);
  const wear = record(o.wear);
  return {
    camera: {
      view: oneOf(camera.view, ['topDown', 'tilted'], base.camera.view),
      tilt: within(camera.tilt, RANGES.tilt, base.camera.tilt),
      perspective: flag(camera.perspective, base.camera.perspective),
    },
    walls: {
      height: oneOf(walls.height, ['tall', 'full', 'half', 'low'], base.walls.height),
      tops: oneOf(walls.tops, ['fade', 'hard'], base.walls.tops),
    },
    dug: {
      rounding: within(dug.rounding, RANGES.dugRounding, base.dug.rounding),
      roughness: within(dug.roughness, RANGES.dugRoughness, base.dug.roughness),
      bumps: within(dug.bumps, RANGES.dugBumps, base.dug.bumps),
    },
    wear: {
      dirt: within(wear.dirt, RANGES.wearDirt, base.wear.dirt),
      grain: within(wear.grain, RANGES.wearGrain, base.wear.grain),
      damage: within(wear.damage, RANGES.wearDamage, base.wear.damage),
      rubble: within(wear.rubble, RANGES.wearRubble, base.wear.rubble),
    },
    modelSize: within(o.modelSize, RANGES.modelSize, base.modelSize),
    pillar: {
      waist: within(pillar.waist, RANGES.pillarWaist, base.pillar.waist),
      foot: within(pillar.foot, RANGES.pillarFoot, base.pillar.foot),
      top: within(pillar.top, RANGES.pillarTop, base.pillar.top),
      flare: within(pillar.flare, RANGES.pillarFlare, base.pillar.flare),
    },
    grid: {
      gaps: flag(grid.gaps, base.grid.gaps),
      lineStrength: within(grid.lineStrength, RANGES.lineStrength, base.grid.lineStrength),
      reach: flag(grid.reach, base.grid.reach),
      target: flag(grid.target, base.grid.target),
    },
    light: {
      litRoom: within(light.litRoom, RANGES.litRoom, base.light.litRoom),
      corridor: within(light.corridor, RANGES.corridor, base.light.corridor),
      darkRoom: within(light.darkRoom, RANGES.darkRoom, base.light.darkRoom),
    },
    lanternRadius: Math.round(within(o.lanternRadius, RANGES.lanternRadius, base.lanternRadius)),
    memory: {
      brightness: within(memory.brightness, RANGES.memoryBrightness, base.memory.brightness),
      colour: within(memory.colour, RANGES.memoryColour, base.memory.colour),
    },
    palette: typeof o.palette === 'string' && o.palette in PALETTES ? o.palette : base.palette,
    colours: o.colours === undefined ? (base.colours ?? {}) : surfaceColours(o.colours),
    hud: oneOf(o.hud, ['classic', 'modern', 'hybrid'], base.hud),
    letters: flag(o.letters, base.letters),
  };
}

/**
 * Apply a change to settings, keeping the result valid. Choosing another
 * palette clears the colours picked over the old one.
 */
export function changeLook(settings: LookSettings, change: LookChange): LookSettings {
  const merged: Record<string, unknown> = { ...settings };
  if (change.palette !== undefined && change.palette !== settings.palette && change.colours === undefined) merged.colours = {};
  for (const [name, value] of Object.entries(change)) {
    const current = merged[name];
    merged[name] = typeof current === 'object' && current !== null ? { ...current, ...(value as object) } : value;
  }
  return sanitiseLook(merged, settings);
}

/** Somewhere to keep text between visits, such as the browser's local storage. */
export interface TextStore {
  load(): string | null;
  save(text: string): void;
}

/** A text store kept in the browser's local storage under one name. */
export function browserStore(name: string): TextStore {
  return {
    load: () => {
      try {
        return window.localStorage.getItem(name);
      } catch {
        return null;
      }
    },
    save: (text) => {
      try {
        window.localStorage.setItem(name, text);
      } catch {
        // Storage can be full or switched off. The lab still works; it just forgets.
      }
    },
  };
}

/**
 * The look lab's current settings. Changing them emits `changed`, and every
 * view listening redraws at once, with no reload. The current settings are
 * kept between visits.
 */
export class LookLab {
  readonly changed = new Signal<LookSettings>();
  #settings: LookSettings;
  readonly #store: TextStore;

  constructor(store: TextStore) {
    this.#store = store;
    this.#settings = DEFAULT_LOOK;
    const saved = store.load();
    if (saved) {
      try {
        this.#settings = sanitiseLook(JSON.parse(saved));
      } catch {
        // Damaged settings: keep the defaults.
      }
    }
  }

  get settings(): LookSettings {
    return this.#settings;
  }

  change(change: LookChange): void {
    this.replace(changeLook(this.#settings, change));
  }

  /** Swap in whole settings, such as a loaded preset. */
  replace(settings: LookSettings): void {
    this.#settings = sanitiseLook(settings);
    this.#store.save(JSON.stringify(this.#settings));
    this.changed.emit(this.#settings);
  }
}

/** Named presets: saved settings to load again and compare. */
export class Presets {
  readonly changed = new Signal();
  readonly #store: TextStore;
  #presets: Record<string, LookSettings> = {};

  constructor(store: TextStore) {
    this.#store = store;
    try {
      const saved = record(JSON.parse(store.load() ?? '{}'));
      for (const [name, settings] of Object.entries(saved)) this.#presets[name] = sanitiseLook(settings);
    } catch {
      // Damaged presets are dropped.
    }
  }

  /** The preset names, in alphabetical order. */
  get names(): string[] {
    return Object.keys(this.#presets).sort((a, b) => a.localeCompare(b));
  }

  get(name: string): LookSettings | undefined {
    return this.#presets[name];
  }

  /** Save settings under a name, replacing any preset of that name. Blank names are refused. */
  save(name: string, settings: LookSettings): boolean {
    const trimmed = name.trim();
    if (!trimmed) return false;
    this.#presets[trimmed] = settings;
    this.#write();
    return true;
  }

  remove(name: string): void {
    delete this.#presets[name];
    this.#write();
  }

  #write(): void {
    this.#store.save(JSON.stringify(this.#presets));
    this.changed.emit();
  }
}

/** Keep only known surfaces with colours written as #rrggbb. */
function surfaceColours(value: unknown): SurfaceColours {
  const known = new Set<string>(SURFACES.map(([surface]) => surface));
  return Object.fromEntries(
    Object.entries(record(value)).filter(([surface, colour]) => known.has(surface) && typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour)),
  );
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function within(value: unknown, [low, high]: readonly [number, number], fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(high, Math.max(low, value));
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}
