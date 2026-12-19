/**
 * Seeded random numbers.
 *
 * The same seed always gives the same stream of numbers. This is what makes
 * generated content repeatable, and therefore testable.
 *
 * The algorithm is Mulberry32: small, fast and good enough for games.
 * It is not suitable for anything to do with security.
 */
export class SeededRandom {
  #state: number;

  constructor(seed: number) {
    // Keep the seed as a 32-bit unsigned whole number.
    this.#state = seed >>> 0;
  }

  /** The next number in the stream, from 0 (inclusive) to 1 (exclusive). */
  next(): number {
    this.#state = (this.#state + 0x6d2b79f5) >>> 0;
    let t = this.#state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** A number from min (inclusive) to max (exclusive). */
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** A whole number from min to max, both inclusive. */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  /** True with the given chance, from 0 to 1. */
  chance(probability: number): boolean {
    return this.next() < probability;
  }

  /** One item of a list, chosen at random. The list must not be empty. */
  pick<T>(items: readonly T[]): T {
    const item = items[Math.floor(this.next() * items.length)];
    if (item === undefined) throw new Error('Cannot pick from an empty list');
    return item;
  }

  /** A copy of a list in a random order. */
  shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
    }
    return copy;
  }

  /** A random direction: a point on the surface of a ball of radius 1. */
  direction(): [number, number, number] {
    const z = this.range(-1, 1);
    const angle = this.range(0, Math.PI * 2);
    const ring = Math.sqrt(1 - z * z);
    return [ring * Math.cos(angle), ring * Math.sin(angle), z];
  }
}

/** A fresh, unpredictable seed, for when no particular rock is wanted. */
export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}
