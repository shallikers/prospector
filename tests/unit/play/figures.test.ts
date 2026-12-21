import { describe, expect, it } from 'vitest';
import monsters from '../../../src/data/monsters.json';
import tiles from '../../../src/data/tiles.json';
import { FIGURES, figureName, figureOf, placed } from '../../../src/stage0/figures';

describe('monster figures', () => {
  it('gives every monster a figure of its own family, and none to a monster that does not exist', () => {
    const kinds = Object.keys(monsters.monsters);
    for (const kind of kinds) {
      const name = figureName(kind);
      expect(name, kind).toBeDefined();
      expect(FIGURES[name!], `${kind} uses ${name}`).toBeDefined();
    }
    expect(Object.keys(tiles.figures).sort()).toEqual([...kinds].sort());
  });

  it('uses every figure, and has one for the prospector', () => {
    const used = new Set(Object.values(tiles.figures));
    used.add('prospector');
    expect([...used].sort()).toEqual(Object.keys(FIGURES).sort());
    expect(figureOf('prospector')).toBe(FIGURES.prospector);
  });

  it('draws every part as a path on the 24 by 24 grid', () => {
    for (const [name, parts] of Object.entries(FIGURES)) {
      expect(parts.length, name).toBeGreaterThan(0);
      for (const part of parts) {
        expect(part.d, name).toMatch(/^M/);
        const numbers = (part.d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
        for (const n of numbers) expect(Math.abs(n), name).toBeLessThanOrEqual(25);
      }
    }
  });

  it('moves and mirrors a path, and refuses one it cannot move safely', () => {
    expect(placed('M1 2 L3 4 Z', (x, y) => [24 - x, y])).toBe('M 23 2 L 21 4 Z');
    expect(() => placed('M1 2 a3 3 0 1 0 6 0', (x, y) => [x, y])).toThrow();
  });
});
