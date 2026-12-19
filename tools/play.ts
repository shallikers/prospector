/**
 * The text play interface: plays Prospector in a terminal, one command per
 * line. Run with "npm run play".
 *
 *   npm run play -- --seed 4127        start a new run from a seed
 *   npm run play                       carry on the saved run, or start one with a random seed
 *   npm run play -- --replay run.jsonl  play a run log back, check it, and show where it ended
 *
 * Options: --save <file> (default saves/current.jsonl), --player <name>,
 * --new to replace a saved run, and --all to run every piped command
 * without stopping early. A seed given while a run is saved is refused
 * without --new, so a long run is never lost by mistake.
 *
 * At a terminal it shows the whole screen after each command. With commands
 * piped in, it shows each command's messages, then the screen once at the end.
 * A piped batch stops early if a command is refused, the prospector is hurt,
 * or a new monster comes into sight, as a run of moves would.
 * The run is saved after every command, so a session can stop and carry on.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline';
import { randomSeed } from '../src/core/random';
import { PlaySession, logHeader, logLine, readRunLog } from '../src/play/session';

interface Options {
  seed: number | null;
  save: string;
  replay: string | null;
  player: string;
  all: boolean;
  fresh: boolean;
}

/** A seed: a whole number from 0 to 4294967295. Anything else is refused, as seeds are how runs are found again. */
function seedFrom(value: string | undefined): number {
  const n = Number(value);
  if (value === undefined || value.trim() === '' || !Number.isInteger(n) || n < 0 || n > 0xffffffff) {
    throw new Error(`"${value ?? ''}" is not a seed. A seed is a whole number from 0 to 4294967295.`);
  }
  return n;
}

function options(args: readonly string[]): Options {
  const o: Options = { seed: null, save: 'saves/current.jsonl', replay: null, player: 'claude', all: false, fresh: false };
  const value = (i: number, name: string): string => {
    const v = args[i + 1];
    if (v === undefined || v.startsWith('--')) throw new Error(`${name} needs a value`);
    return v;
  };
  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--seed':
        o.seed = seedFrom(value(i++, '--seed'));
        break;
      case '--save':
        o.save = value(i++, '--save');
        break;
      case '--replay':
        o.replay = value(i++, '--replay');
        break;
      case '--player':
        o.player = value(i++, '--player');
        break;
      case '--all':
        o.all = true;
        break;
      case '--new':
        o.fresh = true;
        break;
      default:
        throw new Error(`Unknown option ${args[i]}`);
    }
  }
  return o;
}

/** Start a save file: the log's header line. */
function startSave(file: string, session: PlaySession): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${logHeader(session.toLog())}\n`);
}

/** Add the last command to the save file. A command that was not understood is not saved. */
function saveCommand(file: string, session: PlaySession, ok: boolean): void {
  const entry = session.lastEntry;
  if (ok && entry) appendFileSync(file, `${logLine(entry)}\n`);
}

function print(lines: readonly string[]): void {
  process.stdout.write(`${lines.join('\n')}\n`);
}

async function main(): Promise<void> {
  // Output cut short, as by piping into head, is not an error.
  process.stdout.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EPIPE') process.exit(0);
    throw error;
  });
  const o = options(process.argv.slice(2));

  if (o.replay) {
    const session = PlaySession.replay(readRunLog(readFileSync(o.replay, 'utf8')));
    print([`Replayed ${session.commandCount} commands from seed ${session.seed}: the run matches its log.`, '']);
    print(session.screen());
    return;
  }

  let session: PlaySession;
  const saved = existsSync(o.save);
  if (o.seed !== null && saved && !o.fresh) {
    throw new Error(`There is a saved run in ${o.save}. Add --new to start again and replace it, or give another --save file.`);
  }
  if (o.seed === null && saved && !o.fresh) {
    session = PlaySession.replay(readRunLog(readFileSync(o.save, 'utf8')));
    print([`Carrying on the run from seed ${session.seed}, after ${session.commandCount} commands.`]);
  } else {
    session = new PlaySession(o.seed ?? randomSeed(), o.player);
    startSave(o.save, session);
  }

  if (process.stdin.isTTY) {
    print(session.screen());
    const lines = createInterface({ input: process.stdin, output: process.stdout, prompt: '> ' });
    lines.prompt();
    for await (const line of lines) {
      if (line.trim() === 'quit') break;
      const result = session.run(line);
      saveCommand(o.save, session, result.ok);
      print(['', ...session.screen()]);
      if (session.game.ending) break;
      lines.prompt();
    }
    lines.close();
    return;
  }

  // Commands piped in: show each command's messages, then the screen at the end.
  const batch = session.runBatch(readFileSync(0, 'utf8').split('\n'), o.all, (result) => {
    saveCommand(o.save, session, result.ok);
    print([`> ${result.command}`, ...result.lines.map((l) => `  ${l}`)]);
  });
  if (batch.stopped) print([`(Stopped: ${batch.stopped}. ${batch.left} command${batch.left === 1 ? '' : 's'} not run.)`]);
  print(['', ...session.screen()]);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
