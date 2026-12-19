/**
 * The text play interface: plays Prospector in a terminal, one command per
 * line. Run with "npm run play".
 *
 *   npm run play -- --seed 4127        start a new run from a seed
 *   npm run play                       carry on the saved run, or start one with a random seed
 *   npm run play -- --replay run.json  play a run log back, check it, and show where it ended
 *
 * Options: --save <file> (default saves/current.json), --player <name>, and
 * --all to run every piped command without stopping early.
 *
 * At a terminal it shows the whole screen after each command. With commands
 * piped in, it shows each command's messages, then the screen once at the end.
 * A piped batch stops early if a command is refused, the prospector is hurt,
 * or a new monster comes into sight, as a run of moves would.
 * The run is saved after every command, so a session can stop and carry on.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline';
import { randomSeed } from '../src/core/random';
import { PlaySession, type RunLog } from '../src/play/session';

interface Options {
  seed: number | null;
  save: string;
  replay: string | null;
  player: string;
  all: boolean;
}

function options(args: readonly string[]): Options {
  const o: Options = { seed: null, save: 'saves/current.json', replay: null, player: 'claude', all: false };
  for (let i = 0; i < args.length; i++) {
    const value = args[i + 1];
    switch (args[i]) {
      case '--seed':
        o.seed = Number(value) >>> 0;
        i++;
        break;
      case '--save':
        o.save = value ?? o.save;
        i++;
        break;
      case '--replay':
        o.replay = value ?? null;
        i++;
        break;
      case '--all':
        o.all = true;
        break;
      case '--player':
        o.player = value ?? o.player;
        i++;
        break;
      default:
        throw new Error(`Unknown option ${args[i]}`);
    }
  }
  return o;
}

function load(file: string): RunLog {
  return JSON.parse(readFileSync(file, 'utf8')) as RunLog;
}

function save(file: string, session: PlaySession): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(session.toLog())}\n`);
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
    const session = PlaySession.replay(load(o.replay));
    print([`Replayed ${session.commandCount} commands from seed ${session.seed}: the run matches its log.`, '']);
    print(session.screen());
    return;
  }

  let session: PlaySession;
  if (o.seed === null && existsSync(o.save)) {
    session = PlaySession.replay(load(o.save));
    print([`Carrying on the run from seed ${session.seed}, after ${session.commandCount} commands.`]);
  } else {
    session = new PlaySession(o.seed ?? randomSeed(), o.player);
    save(o.save, session);
  }

  if (process.stdin.isTTY) {
    print(session.screen());
    const lines = createInterface({ input: process.stdin, output: process.stdout, prompt: '> ' });
    lines.prompt();
    for await (const line of lines) {
      if (line.trim() === 'quit') break;
      session.run(line);
      save(o.save, session);
      print(['', ...session.screen()]);
      if (session.game.ending) break;
      lines.prompt();
    }
    lines.close();
    return;
  }

  // Commands piped in: show each command's messages, then the screen at the end.
  // The batch stops early, as a run of moves does, when something needs a look.
  const commands = readFileSync(0, 'utf8').split('\n').filter((l) => l.trim());
  for (let i = 0; i < commands.length; i++) {
    const before = session.monstersInSight();
    const result = session.run(commands[i]!);
    save(o.save, session);
    print([`> ${result.command}`, ...result.lines.map((l) => `  ${l}`)]);
    const why = o.all && result.ok && !session.game.ending ? null : session.interruption(result, before);
    const left = commands.length - i - 1;
    if (why && left > 0) {
      print([`(Stopped: ${why}. ${left} command${left === 1 ? '' : 's'} not run.)`]);
      break;
    }
  }
  print(['', ...session.screen()]);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
