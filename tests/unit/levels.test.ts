import { describe, expect, it } from 'vitest';
import { GENERATORS, biomeIdFor, generateLevel } from '../../src/rules/levels/generate';
import { isWalkable, type GeneratedLevel, type LevelId } from '../../src/rules/levels/level';
import { BIOMES } from '../../src/rules/biomes';

const SEEDS = Array.from({ length: 25 }, (_, i) => 1000 + i * 7919);
const LEVELS: LevelId[] = [...Array.from({ length: 20 }, (_, i) => i + 1), 'sanctuary', 'vault'];

/** Squares reachable on foot from the start. */
function reachable(level: GeneratedLevel): Set<number> {
  const blocking = new Set(level.features.filter((f) => f.blocks).map((f) => f.y * level.width + f.x));
  const seen = new Set<number>([level.start.y * level.width + level.start.x]);
  const queue = [level.start];
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i]!;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = here.x + dx;
        const y = here.y + dy;
        if (x < 0 || y < 0 || x >= level.width || y >= level.height) continue;
        const k = y * level.width + x;
        const square = level.squares[k];
        const blocked = blocking.has(k);
        if (seen.has(k) || !square || !isWalkable(square.ground) || blocked) continue;
        seen.add(k);
        queue.push({ x, y });
      }
    }
  }
  return seen;
}

describe('the level generators', () => {
  it('cover every biome, the sanctuary and the vault', () => {
    const wanted = [...BIOMES.map((b) => b.id), 'sanctuary', 'vault'];
    expect([...GENERATORS.keys()].sort()).toEqual(wanted.sort());
  });

  for (const id of LEVELS) {
    if (!GENERATORS.has(biomeIdFor(id))) continue;
    it(`make level ${id} the same way from the same seed, with a walkable way from the stairs up to the stairs down`, () => {
      for (const seed of SEEDS) {
        const level = generateLevel(id, seed);
        expect(generateLevel(id, seed), `seed ${seed}`).toEqual(level);
        expect(level.squares).toHaveLength(level.width * level.height);
        const start = level.squares[level.start.y * level.width + level.start.x];
        expect(start && isWalkable(start.ground), `level ${id} seed ${seed}: start`).toBe(true);
        const canReach = reachable(level);
        if (level.exit) expect(canReach.has(level.exit.y * level.width + level.exit.x), `level ${id} seed ${seed} (${level.variant}): exit`).toBe(true);
        else expect(id === 20 || typeof id === 'string', `only the Temple and the extra places have no stairs down`).toBe(true);
        for (const monster of level.monsters) {
          const square = level.squares[monster.y * level.width + monster.x];
          expect(square && isWalkable(square.ground), `level ${id} seed ${seed}: ${monster.id} at ${monster.x},${monster.y}`).toBe(true);
        }
        const edge = level.squares.filter((s, i) => {
          const x = i % level.width;
          const y = Math.floor(i / level.width);
          return (x === 0 || y === 0 || x === level.width - 1 || y === level.height - 1) && isWalkable(s.ground);
        });
        expect(edge, `level ${id} seed ${seed}: the outer edge stays solid`).toHaveLength(0);
      }
    });
  }

  it('give every variant a chance to appear, and honour a variant asked for', () => {
    for (const generator of GENERATORS.values()) {
      for (const variant of generator.variants) {
        const id = LEVELS.find((l) => biomeIdFor(l) === generator.biome);
        if (id === undefined) continue;
        expect(generateLevel(id, 42, variant).variant).toBe(variant);
      }
    }
    // One level of every variant of every biome: about fifty square levels, so it takes a few seconds.
  }, 30_000);
});
