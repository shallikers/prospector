import levelGen from '../../data/levelGen.json';
import { biomeFor, monstersFor } from '../biomes';
import { MONSTERS, monsterStats } from '../monsterStats';
import type { Point } from '../grid';
import type { LevelBuilder } from './level';

const POPULATION = levelGen.population;

/** Real gems, best last, and the glass that looks like them. */
const GEMS = ['garnet', 'amethyst', 'topaz', 'opal', 'emerald', 'sapphire', 'ruby', 'diamond'] as const;
const OTHER_ITEMS = ['pick', 'rations', 'lantern-oil', 'rope-coil', 'gold-ring', 'closed-book', 'iron-key', 'dagger', 'short-sword', 'leather-jerkin', 'helmet', 'shield'] as const;

/** A number from a pair that grows from level 1 to level 20. */
function byDepth([low, high]: readonly number[], level: number): number {
  const from = low ?? 0;
  const to = high ?? from;
  return Math.round(from + ((to - from) * (level - 1)) / 19);
}

/**
 * Put monsters and loose items on a level. Monsters come from the biome's
 * shortlist, in groups of the size their pack word gives at this depth, and
 * never start close to the stairs up. Gems get better with depth.
 */
export function populate(builder: LevelBuilder, level: number): void {
  const random = builder.random;
  const { hostile, neutral } = monstersFor(level);
  const safe: Point[] = [builder.start];

  const placeGroup = (id: string): void => {
    const monster = MONSTERS[id];
    if (!monster) return;
    const [least, most] = monsterStats(monster, level).pack;
    const count = random.int(least, most);
    const centre = builder.freeSquare(safe, POPULATION.safeDistance, ['floor', 'corridor', 'shallowWater', 'web']);
    if (!centre) return;
    builder.monsters.push({ id, x: centre.x, y: centre.y });
    for (let i = 1; i < count; i++) {
      const near = nearbyFree(builder, centre);
      if (near) builder.monsters.push({ id, x: near.x, y: near.y });
    }
  };

  // Base kinds turn up more often than their variants and leaders.
  const biome = biomeFor(level);
  for (const id of biome.always ?? []) placeGroup(id);
  const groupRange = biome.groups;
  // A monster that is always here is placed once only, as its own group.
  const weighted = hostile.filter((id) => !(biome.always ?? []).includes(id)).flatMap((id) => (MONSTERS[id]?.variantOf && hostile.includes(MONSTERS[id]?.variantOf ?? '') ? [id] : [id, id, id]));
  if (weighted.length > 0) {
    const groups = groupRange ? random.int(groupRange[0], groupRange[1]) : byDepth(POPULATION.groups, level);
    for (let i = 0; i < groups; i++) placeGroup(random.pick(weighted));
  }
  if (neutral.length > 0) {
    const groups = random.int(POPULATION.neutralGroups[0] ?? 1, POPULATION.neutralGroups[1] ?? 1);
    for (let i = 0; i < groups; i++) placeGroup(random.pick(neutral));
  }

  // Loose items. The best gems lie deepest.
  const put = (id: string): void => {
    const spot = builder.freeSquare([], 0, ['floor', 'corridor']);
    if (spot) builder.items.push({ id, x: spot.x, y: spot.y });
  };
  const count = (pair: readonly number[]): number => random.int(pair[0] ?? 0, pair[1] ?? pair[0] ?? 0);
  const best = Math.min(GEMS.length, 2 + Math.floor(level / 3));
  for (let i = count(POPULATION.gems); i > 0; i--) put(GEMS[random.int(0, best - 1)] ?? 'garnet');
  for (let i = count(POPULATION.glass); i > 0; i--) put(`${GEMS[random.int(0, best - 1)] ?? 'garnet'}-glass`);
  for (let i = count(POPULATION.potions); i > 0; i--) put('potion');
  for (let i = count(POPULATION.scrolls); i > 0; i--) put('scroll');
  for (let i = count(POPULATION.otherItems); i > 0; i--) put(random.pick(OTHER_ITEMS));
}

/** A free walkable square within a few steps of a point, for the rest of a group. */
function nearbyFree(builder: LevelBuilder, centre: Point): Point | null {
  const taken = new Set([...builder.monsters, ...builder.features.filter((f) => f.blocks)].map((p) => `${p.x},${p.y}`));
  for (let radius = 1; radius <= 4; radius++) {
    const ring: Point[] = [];
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const x = centre.x + dx;
        const y = centre.y + dy;
        const g = builder.ground(x, y);
        if ((g === 'floor' || g === 'corridor' || g === 'shallowWater' || g === 'web') && !taken.has(`${x},${y}`)) ring.push({ x, y });
      }
    }
    if (ring.length > 0) return builder.random.pick(ring);
  }
  return null;
}
