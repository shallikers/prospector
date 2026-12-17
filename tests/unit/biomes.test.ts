import { describe, expect, it } from 'vitest';
import { BIOMES, biomeFor, monstersFor, spareMonsters } from '../../src/rules/biomes';
import { MONSTERS } from '../../src/rules/monsterStats';

describe('biomes and their monster shortlists', () => {
  it('give every level from 1 to 20 exactly one biome', () => {
    for (let level = 1; level <= 20; level++) {
      const holding = BIOMES.filter((biome) => level >= biome.levels[0] && level <= biome.levels[1]);
      expect(holding, `level ${level}`).toHaveLength(1);
    }
  });

  it('list only monsters that exist, and whose band reaches the biome', () => {
    for (const biome of BIOMES) {
      for (const id of [...biome.monsters, ...(biome.neutral ?? [])]) {
        const monster = MONSTERS[id];
        expect(monster, `${biome.name}: ${id}`).toBeDefined();
        if (!monster) continue;
        const reaches = monster.band[0] <= biome.levels[1] && monster.band[1] >= biome.levels[0];
        expect(reaches, `${biome.name}: ${id} band ${monster.band.join('-')}`).toBe(true);
      }
    }
  });

  it('keep each level to a short list a player can learn', () => {
    for (let level = 1; level <= 20; level++) {
      const { hostile } = monstersFor(level);
      expect(hostile.length, `level ${level}`).toBeGreaterThanOrEqual(3);
      expect(hostile.length, `level ${level}`).toBeLessThanOrEqual(13);
    }
  });

  it('keep the rest as spares', () => {
    const spares = spareMonsters();
    expect(spares).toContain('coyote');
    expect(spares).not.toContain('minotaur');
    expect(biomeFor(19).name).toBe('The Maze');
  });
});
