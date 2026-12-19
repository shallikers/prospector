import { describe, expect, it } from 'vitest';
import { SeededRandom } from '../../../src/core/random';
import { bounds, lerpTable, roll, tenth } from '../../../src/rules/game/dice';

describe('dice', () => {
  it('rolls within the bounds of an expression', () => {
    const random = new SeededRandom(7);
    for (const expr of ['1d6', '2d4+1', '1d8+1d4', '50+1d50', '4d6k3']) {
      const [least, most] = bounds(expr);
      for (let i = 0; i < 300; i++) {
        const r = roll(random, expr);
        expect(r, expr).toBeGreaterThanOrEqual(least);
        expect(r, expr).toBeLessThanOrEqual(most);
      }
    }
    expect(bounds('4d6k3')).toEqual([3, 18]);
  });

  it('fills in tables evenly between the given levels', () => {
    const table = { about: 'a note', '1': 10, '10': 3 };
    expect(lerpTable(table, 1)).toBe(10);
    expect(lerpTable(table, 10)).toBe(3);
    expect(lerpTable(table, 20)).toBe(3);
    expect(lerpTable(table, 5.5)).toBeCloseTo(6.5);
  });

  it('holds numbers to one decimal place', () => {
    expect(tenth(1.04)).toBe(1);
    expect(tenth(98.3 - 64.2)).toBe(34.1);
  });
});
