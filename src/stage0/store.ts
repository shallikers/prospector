import browser from '../data/browser.json';

/**
 * What the browser keeps between visits: the high scores, the options and
 * the run in progress. The run is kept as its commands, the same as a run
 * log, so it is rebuilt by playing them again from its seed.
 */

export interface HighScore {
  readonly score: number;
  readonly depth: number;
  readonly how: 'won' | 'died';
  readonly cause: string;
  readonly seed: number;
  readonly turn: number;
  readonly date: string;
}

export type WalkSpeed = 'slow' | 'normal' | 'fast';

export interface Options {
  readonly walkSpeed: WalkSpeed;
  /** Pick up what is on the square where a step, walk or run stops, except what the prospector dropped. */
  readonly autopickup: boolean;
}

export interface SavedRun {
  readonly seed: number;
  readonly commands: readonly string[];
}

/** Milliseconds between steps of a walk, for each speed, from the browser data file. */
export const WALK_MS: Readonly<Record<WalkSpeed, number>> = browser.walkMs;

const KEEP = 10;
const KEYS = { scores: 'prospector.stage0.scores', options: 'prospector.stage0.options', run: 'prospector.stage0.run' } as const;
const DEFAULT_OPTIONS: Options = { walkSpeed: 'normal', autopickup: true };

/** The part of the browser's Storage used here, so tests can give a stand-in. */
export type KeyValue = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export class Store {
  readonly #kv: KeyValue | null;
  #run: { seed: number; commands: string[] } | null = null;

  constructor(kv: KeyValue | null) {
    this.#kv = kv;
  }

  highScores(): HighScore[] {
    const list = this.#read<HighScore[]>(KEYS.scores);
    return Array.isArray(list) ? list.filter((s) => typeof s?.score === 'number') : [];
  }

  /** Add a score. Returns its place from 1, or 0 if it did not make the table. */
  addScore(entry: HighScore): number {
    const list = [...this.highScores(), entry].sort((a, b) => b.score - a.score).slice(0, KEEP);
    this.#write(KEYS.scores, list);
    return list.indexOf(entry) + 1;
  }

  options(): Options {
    const o = this.#read<Partial<Options>>(KEYS.options);
    const walkSpeed = o?.walkSpeed && o.walkSpeed in WALK_MS ? o.walkSpeed : DEFAULT_OPTIONS.walkSpeed;
    const autopickup = typeof o?.autopickup === 'boolean' ? o.autopickup : DEFAULT_OPTIONS.autopickup;
    return { walkSpeed, autopickup };
  }

  setOptions(options: Options): void {
    this.#write(KEYS.options, options);
  }

  savedRun(): SavedRun | null {
    const run = this.#read<SavedRun>(KEYS.run);
    if (!run || typeof run.seed !== 'number' || !Array.isArray(run.commands) || run.commands.length === 0) return null;
    return run;
  }

  /** Start keeping a new run. */
  startRun(seed: number, commands: readonly string[] = []): void {
    this.#run = { seed, commands: [...commands] };
    this.#write(KEYS.run, this.#run);
  }

  /** Keep one more command of the run in progress. */
  addCommand(command: string): void {
    if (!this.#run) return;
    this.#run.commands.push(command);
    this.#write(KEYS.run, this.#run);
  }

  /** Forget the run in progress, as when it ends. */
  endRun(): void {
    this.#run = null;
    this.#kv?.removeItem(KEYS.run);
  }

  #read<T>(key: string): T | null {
    try {
      const text = this.#kv?.getItem(key);
      return text ? (JSON.parse(text) as T) : null;
    } catch {
      return null;
    }
  }

  #write(key: string, value: unknown): void {
    try {
      this.#kv?.setItem(key, JSON.stringify(value));
    } catch {
      // Storage can be full or turned off. The game still plays; it just is not kept.
    }
  }
}

/** The browser's local storage, or null where it is not allowed. */
export function browserStorage(): KeyValue | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** A seed typed by the player: a whole number from 0 to 4294967295, or null if it is not one. */
export function parseSeed(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,10}$/.test(t)) return null;
  const n = Number(t);
  return n <= 0xffffffff ? n : null;
}

/** A new random seed, kept short so it is easy to read out and type again. */
export function randomSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}
