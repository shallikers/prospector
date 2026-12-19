import { makeDungeonLevel } from '../rules/game/dungeon';
import type { GameEvent } from '../rules/game/events';
import { Game } from '../rules/game/game';
import { HELP, parseCommand } from './commands';
import { letterMap } from './letterMap';
import { MessageWriter } from './messages';
import { inventory, lookAt, screen, skills } from './screen';

/**
 * One run played through text commands: the game, the commands sent so
 * far, and the run log. The run log is the seed and every command, with the
 * events each one gave, rolls included. Replaying the commands from the seed
 * gives the same run exactly, so the log is also the save file, and the
 * attract plays runs back from logs.
 */

export const RUN_LOG_FORMAT = 'prospector-run';
export const RUN_LOG_VERSION = 1;

/** One command and what came of it. */
export interface LogEntry {
  readonly command: string;
  readonly events: readonly GameEvent[];
}

export interface RunLog {
  readonly format: typeof RUN_LOG_FORMAT;
  readonly version: number;
  readonly seed: number;
  /** Who played: "claude", "steve", or a bot's name. */
  readonly player: string;
  readonly entries: readonly LogEntry[];
  /** How the run ended, once it has. */
  readonly ending: Game['ending'];
}

/** What one command did. */
export interface TurnResult {
  readonly command: string;
  /** False if the command was not understood. Nothing happened and it is not logged. */
  readonly ok: boolean;
  /** The lines to show: messages, or the bag, or a look. */
  readonly lines: readonly string[];
  readonly events: readonly GameEvent[];
}

export class PlaySession {
  readonly game: Game;
  readonly player: string;
  readonly #entries: LogEntry[] = [];
  readonly #writer: MessageWriter;
  /** The messages from the last command, for the screen. */
  #last: readonly string[] = [];

  constructor(seed: number, player = 'claude') {
    this.game = new Game({ seed, makeLevel: makeDungeonLevel });
    this.player = player;
    this.#writer = new MessageWriter(this.game);
    this.#last = [`Seed ${this.game.seed}. You start on level 1. Type "help" for the commands.`];
  }

  /**
   * Play a run back from its log. With verify, every command must give the
   * same events as were logged, or it throws, naming the first command that
   * differs: the sign that the rules changed since the run was played.
   */
  static replay(log: RunLog, verify = true): PlaySession {
    if (log.format !== RUN_LOG_FORMAT) throw new Error('This is not a Prospector run log');
    if (log.version !== RUN_LOG_VERSION) throw new Error(`Run log version ${log.version} cannot be read; this build reads version ${RUN_LOG_VERSION}`);
    const session = new PlaySession(log.seed, log.player);
    log.entries.forEach((entry, i) => {
      const result = session.run(entry.command);
      if (!result.ok) throw new Error(`Command ${i + 1} "${entry.command}" is no longer understood`);
      if (verify && JSON.stringify(result.events) !== JSON.stringify(entry.events)) {
        throw new Error(`The replay differs from the log at command ${i + 1} "${entry.command}"`);
      }
    });
    return session;
  }

  get seed(): number {
    return this.game.seed;
  }

  get commandCount(): number {
    return this.#entries.length;
  }

  /** Run one line. Unknown commands do nothing and are not logged. */
  run(line: string): TurnResult {
    const command = line.trim();
    const parsed = parseCommand(command, this.game);
    if (!parsed.ok) {
      this.#last = [parsed.error];
      return { command, ok: false, lines: this.#last, events: [] };
    }
    const c = parsed.command;
    let events: GameEvent[] = [];
    let lines: string[];
    if (c.kind === 'act') {
      this.#writer.noteBefore();
      events = this.game.act(c.action);
      lines = this.#writer.describe(events);
      if (lines.length === 0 && c.action.kind === 'wait') lines = ['You search around you.'];
    } else if (c.kind === 'look') {
      lines = lookAt(this.game, c.at);
    } else if (c.what === 'inventory') {
      lines = inventory(this.game);
    } else if (c.what === 'skills') {
      lines = skills(this.game);
    } else if (c.what === 'map') {
      lines = letterMap(this.game);
    } else {
      lines = [...HELP];
    }
    this.#entries.push({ command, events });
    this.#last = lines;
    return { command, ok: true, lines, events };
  }

  /** The monsters in sight now, by id. */
  monstersInSight(): Set<string> {
    return new Set(this.game.level.monsters.filter((m) => m.alive && this.game.sees(m)).map((m) => m.id));
  }

  /**
   * Why a batch of commands should stop after this one, or null to go on:
   * the command was refused or not understood, the prospector was hurt, a
   * new monster came into sight, or the run ended. A player stops a run of
   * moves for the same things.
   */
  interruption(result: TurnResult, sightBefore: ReadonlySet<string>): string | null {
    if (!result.ok) return 'a command was not understood';
    if (this.game.ending) return 'the run is over';
    if (result.events.some((e) => e.kind === 'blocked')) return 'a command could not be done';
    if (result.events.some((e) => e.kind === 'damaged' && e.who === 'prospector')) return 'you were hurt';
    if ([...this.monstersInSight()].some((id) => !sightBefore.has(id))) return 'a monster came into sight';
    return null;
  }

  /** The screen now: map, status line, the last messages, and what lies underfoot. */
  screen(): string[] {
    return screen(this.game, this.#last);
  }

  toLog(): RunLog {
    return {
      format: RUN_LOG_FORMAT,
      version: RUN_LOG_VERSION,
      seed: this.game.seed,
      player: this.player,
      entries: [...this.#entries],
      ending: this.game.ending,
    };
  }
}
