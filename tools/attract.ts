/**
 * Make the start screen's attract recordings: bot runs, kept as their
 * seed and commands. It plays many seeds and keeps the runs that go
 * deepest, within a length that suits a replay behind the menu.
 *
 *   npm run attract -- --seeds 1-60 --keep 6
 *
 * Writes src/data/attract.json. The recordings are labelled as bot runs.
 */
import { writeFileSync } from 'node:fs';
import { type BotRun, type BotStyle, playBot } from '../src/play/bots';

const MOST_COMMANDS = 2500;

function option(args: readonly string[], name: string, fallback: string): string {
  const i = args.indexOf(name);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
}

const args = process.argv.slice(2);
const m = /^(\d+)-(\d+)$/.exec(option(args, '--seeds', '1-60'));
if (!m) throw new Error('--seeds is a range, such as 1-60');
const keep = Number(option(args, '--keep', '6'));
const runs: BotRun[] = [];
for (let seed = Number(m[1]); seed <= Number(m[2]); seed++) {
  for (const style of ['cautious', 'diver'] as BotStyle[]) {
    const run = playBot(style, seed, MOST_COMMANDS);
    if (run.how !== 'stopped') runs.push(run);
  }
}
runs.sort((a, b) => b.deepest - a.deepest || b.score - a.score);
const chosen = runs.slice(0, keep);
const recordings = chosen.map((r) => ({
  player: `${r.style} bot`,
  seed: r.seed,
  how: r.how,
  cause: r.cause,
  deepest: r.deepest,
  commands: r.log.entries.map((e) => e.command).join('\n'),
}));
writeFileSync('src/data/attract.json', `${JSON.stringify({ about: 'Recordings for the start screen, made by npm run attract. Each is a seed and its commands.', recordings }, null, 1)}\n`);
for (const r of chosen) console.log(`${r.style} seed ${r.seed}: ${r.how} on depth ${r.deepest}, ${r.commands} commands, ${r.cause}`);
