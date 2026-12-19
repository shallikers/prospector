/**
 * Scripted runs across many seeds, for balancing. Runs only when Steve asks
 * for the full test.
 *
 *   npm run bots -- --bot cautious --seeds 1-50
 *   npm run bots -- --bot diver --seeds 1-20 --logs saves/bots
 *
 * Prints one line per run and a summary: how deep the bots get, what kills
 * them, and any run that got stuck. With --logs, each run's log is written,
 * so any run can be replayed with "npm run play -- --replay <file>".
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type BotRun, type BotStyle, playBot } from '../src/play/bots';
import { writeRunLog } from '../src/play/session';

function options(args: readonly string[]): { styles: BotStyle[]; seeds: number[]; logs: string | null; max: number } {
  let styles: BotStyle[] = ['cautious', 'diver'];
  let seeds = Array.from({ length: 20 }, (_, i) => i + 1);
  let logs: string | null = null;
  let max = 20000;
  for (let i = 0; i < args.length; i++) {
    const value = args[++i] ?? '';
    switch (args[i - 1]) {
      case '--bot':
        if (value !== 'cautious' && value !== 'diver') throw new Error('--bot is cautious or diver');
        styles = [value];
        break;
      case '--seeds': {
        const m = /^(\d+)(?:-(\d+))?$/.exec(value);
        const from = Number(m?.[1]);
        const to = Number(m?.[2] ?? m?.[1]);
        if (!m || to < from) throw new Error('--seeds is a seed or a range, such as 7 or 1-50');
        seeds = Array.from({ length: to - from + 1 }, (_, k) => from + k);
        break;
      }
      case '--logs':
        logs = value;
        break;
      case '--max':
        max = Number(value);
        if (!Number.isInteger(max) || max < 1) throw new Error('--max is a whole number of commands');
        break;
      default:
        throw new Error(`Unknown option ${args[i - 1]}`);
    }
  }
  return { styles, seeds, logs, max };
}

function summary(runs: readonly BotRun[]): string[] {
  const killers = new Map<string, number>();
  for (const r of runs) {
    if (r.how !== 'died') continue;
    const killer = r.cause.replace(/^killed by /, '').replace(/ on level \d+$/, '');
    killers.set(killer, (killers.get(killer) ?? 0) + 1);
  }
  const deepest = runs.map((r) => r.deepest).sort((a, b) => a - b);
  const median = deepest[Math.floor(deepest.length / 2)] ?? 0;
  const count = (how: BotRun['how']): number => runs.filter((r) => r.how === how).length;
  return [
    `${runs.length} runs: ${count('won')} won, ${count('died')} died, ${count('stopped')} stopped.`,
    `Deepest level: median ${median}, best ${deepest[deepest.length - 1] ?? 0}.`,
    `Killed by: ${[...killers].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'nothing'}.`,
  ];
}

try {
  const o = options(process.argv.slice(2));
  if (o.logs) mkdirSync(o.logs, { recursive: true });
  for (const style of o.styles) {
    const runs: BotRun[] = [];
    process.stdout.write(`${style} bot\n`);
    for (const seed of o.seeds) {
      const run = playBot(style, seed, o.max);
      runs.push(run);
      process.stdout.write(`  seed ${String(seed).padStart(5)}  level ${String(run.deepest).padStart(2)}  turn ${String(run.turns).padStart(6)}  score ${String(run.score).padStart(5)}  ${run.cause}\n`);
      if (o.logs) writeFileSync(join(o.logs, `${style}-${seed}.jsonl`), writeRunLog(run.log));
    }
    for (const line of summary(runs)) process.stdout.write(`  ${line}\n`);
  }
} catch (error: unknown) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
