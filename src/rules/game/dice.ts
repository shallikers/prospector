import type { SeededRandom } from '../../core/random';

/**
 * Dice, written the way the data files write them: "1d6", "2d4+1",
 * "1d8+1d4", "50+1d50", "4d6k3" (roll four, keep the best three).
 */

/** One term of a dice expression: a number of dice, or a flat number. */
interface Term {
  readonly count: number;
  readonly sides: number;
  readonly keep: number;
  readonly sign: 1 | -1;
}

const cache = new Map<string, readonly Term[]>();

function parse(expression: string): readonly Term[] {
  const known = cache.get(expression);
  if (known) return known;
  const terms: Term[] = [];
  const text = expression.replace(/\s+/g, '');
  const pattern = /([+-]?)(\d+)(?:d(\d+)(?:k(\d+))?)?/g;
  let match: RegExpExecArray | null;
  let consumed = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match[0] === '') break;
    consumed += match[0].length;
    const sign = match[1] === '-' ? -1 : 1;
    const count = Number(match[2]);
    if (match[3] === undefined) terms.push({ count, sides: 0, keep: 0, sign });
    else terms.push({ count, sides: Number(match[3]), keep: match[4] === undefined ? count : Number(match[4]), sign });
  }
  if (consumed !== text.length || terms.length === 0) throw new Error(`Not a dice expression: "${expression}"`);
  cache.set(expression, terms);
  return terms;
}

/** Roll a dice expression. */
export function roll(random: SeededRandom, expression: string): number {
  let total = 0;
  for (const term of parse(expression)) {
    if (term.sides === 0) {
      total += term.sign * term.count;
      continue;
    }
    const rolls = Array.from({ length: term.count }, () => random.int(1, term.sides));
    rolls.sort((a, b) => b - a);
    total += term.sign * rolls.slice(0, term.keep).reduce((sum, value) => sum + value, 0);
  }
  return total;
}

/** The least and most a dice expression can roll. */
export function bounds(expression: string): readonly [number, number] {
  let least = 0;
  let most = 0;
  for (const term of parse(expression)) {
    const low = term.sides === 0 ? term.count : term.keep;
    const high = term.sides === 0 ? term.count : term.keep * term.sides;
    if (term.sign === 1) {
      least += low;
      most += high;
    } else {
      least -= high;
      most -= low;
    }
  }
  return [least, most];
}

/** A whole number from a [least, most] range, both inclusive. */
export function between(random: SeededRandom, range: readonly [number, number]): number {
  return random.int(range[0], range[1]);
}

/** True with the given chance, from 0 to 1. */
export function chance(random: SeededRandom, probability: number): boolean {
  return random.next() < probability;
}

/** Pick a key from a table of weights, such as "how common". */
export function weighted<K extends string>(random: SeededRandom, weights: ReadonlyArray<readonly [K, number]>): K {
  const total = weights.reduce((sum, [, weight]) => sum + Math.max(0, weight), 0);
  if (total <= 0) throw new Error('Nothing to pick from');
  let pick = random.next() * total;
  for (const [item, weight] of weights) {
    pick -= Math.max(0, weight);
    if (pick < 0) return item;
  }
  return weights[weights.length - 1]![0];
}

/** Shuffle a copy of a list. */
export function shuffled<T>(random: SeededRandom, list: readonly T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = random.int(0, i);
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/** Keep a value to one decimal place, as the engine holds health and damage. */
export function tenth(value: number): number {
  return Math.round(value * 10) / 10;
}

/** A value between two points, filled in evenly, held at the ends. */
export function lerpTable(table: Readonly<Record<string, number | string>>, at: number): number {
  const points = Object.entries(table)
    .filter((e): e is [string, number] => /^\d+$/.test(e[0]) && typeof e[1] === 'number')
    .map(([k, v]) => [Number(k), v] as const)
    .sort((a, b) => a[0] - b[0]);
  if (points.length === 0) throw new Error('Empty table');
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (at <= first[0]) return first[1];
  if (at >= last[0]) return last[1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i]!;
    const [x0, y0] = points[i - 1]!;
    if (at <= x1) return y0 + ((y1 - y0) * (at - x0)) / (x1 - x0);
  }
  return last[1];
}
