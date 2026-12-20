import { makeDungeonLevel } from '../rules/game/dungeon';
import type { GameEvent } from '../rules/game/events';
import { Game, type LevelMaker } from '../rules/game/game';
import type { Action } from '../rules/game/action';
import { HELP, commandText, parseCommand } from './commands';
import { letterMap } from './letterMap';
import { type Message, MessageWriter } from './messages';
import { inventory, lookAt, screen, skills } from './screen';

/**
 * One run played through text commands: the game, the commands sent so
 * far, and the run log. The run log is the seed and every command, with the
 * events each one gave, rolls included. Replaying the commands from the seed
 * gives the same run exactly, so the log is also the save file, and the
 * attract plays runs back from logs.
 *
 * On disk a log is JSON Lines: a header line with the seed and player, then
 * one line per command. A save adds one line per command, so saving stays
 * quick however long the run grows.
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
}

/** The header line of a log file. */
export function logHeader(log: Pick<RunLog, 'format' | 'version' | 'seed' | 'player'>): string {
  return JSON.stringify({ format: log.format, version: log.version, seed: log.seed, player: log.player });
}

/** One command's line in a log file. */
export function logLine(entry: LogEntry): string {
  return JSON.stringify(entry);
}

/** A whole log as the text of a log file. */
export function writeRunLog(log: RunLog): string {
  return [logHeader(log), ...log.entries.map(logLine)].join('\n') + '\n';
}

/** Read the text of a log file. */
export function readRunLog(text: string): RunLog {
  const [head, ...rest] = text.split('\n').filter((l) => l.trim());
  if (!head) throw new Error('The run log is empty');
  const header = JSON.parse(head) as Omit<RunLog, 'entries'>;
  return { ...header, entries: rest.map((l) => JSON.parse(l) as LogEntry) };
}

/** What a batch of commands did, and why it stopped early, if it did. */
export interface BatchResult {
  readonly results: readonly TurnResult[];
  /** Why the batch stopped before its last command, or null if every command ran. */
  readonly stopped: string | null;
  /** Commands not run. */
  readonly left: number;
}

/** What one command did. */
export interface TurnResult {
  readonly command: string;
  /** False if the command was not understood. Nothing happened and it is not logged. */
  readonly ok: boolean;
  /** The lines to show: messages, or the bag, or a look. */
  readonly lines: readonly string[];
  /** The same lines, each with a tone for the message log's colours. */
  readonly messages: readonly Message[];
  readonly events: readonly GameEvent[];
}

export class PlaySession {
  readonly game: Game;
  readonly player: string;
  readonly #entries: LogEntry[] = [];
  readonly #writer: MessageWriter;
  /** The messages from the last command, for the screen. */
  #last: readonly string[] = [];

  /** @param makeLevel The dungeon, unless a test gives small hand-drawn levels. */
  constructor(seed: number, player = 'claude', makeLevel: LevelMaker = makeDungeonLevel) {
    this.game = new Game({ seed, makeLevel });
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
      return { command, ok: false, lines: this.#last, messages: [{ text: parsed.error, tone: 'plain' }], events: [] };
    }
    const c = parsed.command;
    let events: GameEvent[] = [];
    let lines: string[];
    let messages: Message[] | null = null;
    if (c.kind === 'act') {
      this.#writer.noteBefore();
      events = this.game.act(c.action);
      messages = this.#writer.describeWithTone(events);
      if (messages.length === 0 && c.action.kind === 'wait') messages = [{ text: 'You search around you.', tone: 'plain' }];
      lines = messages.map((m) => m.text);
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
    return { command, ok: true, lines, messages: messages ?? lines.map((text) => ({ text, tone: 'plain' as const })), events };
  }

  /** Do an action, as taps and keys ask for it: it is logged as the text command a player could type. */
  act(action: Action): TurnResult {
    return this.run(commandText(action, this.game));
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

  /**
   * Run several commands, one per line. Unless told to run them all, the
   * batch stops early, as a run of moves does, when something needs a look.
   * After each command, done is called, as to save it.
   */
  runBatch(lines: readonly string[], all = false, done: (result: TurnResult) => void = () => {}): BatchResult {
    const commands = lines.filter((l) => l.trim());
    const results: TurnResult[] = [];
    for (let i = 0; i < commands.length; i++) {
      const before = this.monstersInSight();
      const result = this.run(commands[i]!);
      results.push(result);
      done(result);
      const left = commands.length - i - 1;
      const why = this.game.ending ? 'the run is over' : all ? null : this.interruption(result, before);
      if (why && left > 0) return { results, stopped: why, left };
    }
    return { results, stopped: null, left: 0 };
  }

  /** The last log entry, after a command that was understood. */
  get lastEntry(): LogEntry | undefined {
    return this.#entries[this.#entries.length - 1];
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
    };
  }
}
