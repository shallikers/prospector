import browser from '../data/browser.json';
import recordings from '../data/attract.json';
import { knownScore } from '../play/screen';
import { PlaySession } from '../play/session';
import type { Console } from './console';
import { ItemKeys } from './itemKeys';
import type { TileView } from './tileView';

/**
 * The attract replay behind the start screen: recorded runs played back,
 * a command at a time, on the same map and console as a real run. Each is
 * labelled with who played it, its seed and how it ended.
 */

export interface Recording {
  readonly player: string;
  readonly seed: number;
  readonly how: string;
  readonly cause: string;
  readonly deepest: number;
  readonly commands: string;
}

export const RECORDINGS: readonly Recording[] = recordings.recordings;

/** Milliseconds between commands, and the pause on a run's last screen. */
const STEP_MS = browser.attract.stepMs;
const END_PAUSE_MS = browser.attract.endPauseMs;

export interface AttractParts {
  readonly view: TileView;
  readonly console: Console;
  /** Show the label, such as "RUN 2 OF 6 · CAUTIOUS BOT · SEED 30 · KILLED ON DEPTH 5". */
  readonly label: (text: string) => void;
  readonly frame: (score: number, depth: number) => void;
  readonly foot: HTMLElement;
}

export class Attract {
  readonly #parts: AttractParts;
  #index = 0;
  #timer: number | null = null;
  #session: PlaySession | null = null;
  #commands: string[] = [];
  #next = 0;
  readonly #items = new ItemKeys();

  constructor(parts: AttractParts) {
    this.#parts = parts;
  }

  get session(): PlaySession | null {
    return this.#session;
  }

  start(): void {
    this.stop();
    if (RECORDINGS.length === 0) return;
    this.#load(this.#index);
  }

  stop(): void {
    if (this.#timer !== null) window.clearTimeout(this.#timer);
    this.#timer = null;
  }

  /** Draw the current frame again, as after a resize. */
  draw(): void {
    const s = this.#session;
    if (!s) return;
    this.#parts.view.draw(s.game);
    this.#parts.console.update(s.game, this.#items);
    this.#parts.frame(s.game.ending?.score.total ?? knownScore(s.game), s.game.depth);
    this.#parts.foot.textContent = `TURN ${s.game.turn}   SEED ${s.game.seed}`;
  }

  #load(index: number): void {
    const r = RECORDINGS[index]!;
    this.#index = index;
    this.#session = new PlaySession(r.seed, r.player);
    this.#commands = r.commands.split('\n');
    this.#next = 0;
    this.#parts.console.clear();
    const ending = r.how === 'won' ? 'WON' : `${r.cause.replace(/ on level \d+$/, '').toUpperCase()} ON DEPTH ${r.deepest}`;
    this.#parts.label(`RUN ${index + 1} OF ${RECORDINGS.length} · ${r.player.toUpperCase()} · SEED ${r.seed} · ${ending}`);
    this.draw();
    this.#timer = window.setTimeout(() => this.#tick(), STEP_MS);
  }

  #tick(): void {
    const s = this.#session!;
    const command = this.#commands[this.#next++];
    if (command === undefined || s.game.ending) {
      this.#timer = window.setTimeout(() => this.#load((this.#index + 1) % RECORDINGS.length), END_PAUSE_MS);
      return;
    }
    const result = s.run(command);
    // Information commands, such as the bag, are not worth showing in a replay.
    if (result.events.length > 0) this.#parts.console.say(result.messages);
    this.draw();
    this.#timer = window.setTimeout(() => this.#tick(), STEP_MS);
  }
}
