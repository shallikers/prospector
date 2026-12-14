import { describe, expect, it } from 'vitest';
import { SeededRandom } from '../../src/core/random';

describe('SeededRandom', () => {
  it('gives the same numbers for the same seed, so any dungeon can be replayed', () => {
    const a = new SeededRandom(42);
    const b = new SeededRandom(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it('keeps whole numbers inside the range asked for', () => {
    const random = new SeededRandom(7);
    for (let i = 0; i < 1000; i++) {
      const roll = random.int(1, 100);
      expect(roll).toBeGreaterThanOrEqual(1);
      expect(roll).toBeLessThanOrEqual(100);
    }
  });
});
