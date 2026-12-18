import TUNING from '../../../data/levels/twisting-caves.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between } from '../level';
import { caveSystem, type CaveTuning } from './twistingCaves/caves';
import { blockSafely, passageShare } from './twistingCaves/network';

/**
 * The Twisting Caves, levels 14 and 15: no rooms at all, only natural caves.
 * Rounded caves five to ten squares across lie scattered through the rock,
 * with stalagmite pillars standing in them. Winding tunnels one to three
 * squares wide join them, loop back and run into dead ends, the nod to the
 * text adventure's maze of twisty little passages. Dim, not dark: glowing
 * mushrooms and crystals give pools of light, fewer on level 15 than on 14.
 *
 * Variants: twisty passages, more and smaller caves with narrow tunnels
 * that twist hard; crystal caves, with glowing crystal and gems in the
 * rock; the pillar maze, fewer and bigger caves full of pillars.
 */
export const generator: BiomeGenerator = {
  biome: 'twisting-caves',
  variants: ['twisty passages', 'crystal caves', 'the pillar maze'],
  build(level, variant, seed) {
    const depth = typeof level === 'number' ? level : 14;
    const levels = biomeFor(depth).levels;
    const width = Math.round(along(TUNING.width, depth, levels));
    const height = Math.round(along(TUNING.height, depth, levels));
    const b = new LevelBuilder(width, height, seed);
    const pools = Math.round(along(TUNING.lightPools, depth, levels));

    const extra = variant === 'twisty passages' ? TUNING.twisty : variant === 'the pillar maze' ? TUNING.pillarMaze : {};
    const tuning: CaveTuning = { ...TUNING.caves, ...extra };
    const net = caveSystem(b, tuning, 'natural');
    b.connect({ wander: 0.4, dropBelow: 4, made: 'natural' });
    b.placeStairs();
    const share = passageShare(b);
    if (variant === 'crystal caves') dressCrystals(b, net.caves, depth, levels);
    lightPools(b, pools);
    dress(b, net.caves);

    const kind =
      variant === 'twisty passages'
        ? 'Many small caves, and narrow tunnels that twist hard: a maze of twisty little passages.'
        : variant === 'crystal caves'
          ? 'Crystals glow in the caves, and gems show in the tunnel walls.'
          : 'Fewer, bigger caves, each a forest of stone pillars.';
    b.notes.push(
      `The Twisting Caves, ${variant}: no rooms, only ${net.caves.length} natural caves with ${net.pillars.length} stalagmite pillars standing in them. ${kind}`,
      `Winding tunnels one to three squares wide join the caves. About ${Math.round(share * 100)}% of the ground is tunnel. ${net.loops} loop${net.loops === 1 ? '' : 's'} and ${net.deadEnds} blind tunnel${net.deadEnds === 1 ? '' : 's'}, some ending in a small pocket. ${pools} pools of glowing mushroom light.`,
    );
    return b;
  },
};

const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** Floor squares in caves with rock on one side, and the turn that faces away from it. */
function besideRock(b: LevelBuilder, squares: readonly Point[]): { x: number; y: number; turn: number }[] {
  const spots: { x: number; y: number; turn: number }[] = [];
  const turns = [3, 1, 2, 0];
  for (const p of squares) {
    if (b.ground(p.x, p.y) !== 'floor') continue;
    const side = SIDES.findIndex((s) => b.ground(p.x + s.x, p.y + s.y) === 'rock');
    if (side >= 0) spots.push({ x: p.x, y: p.y, turn: turns[side] ?? 0 });
  }
  return spots;
}

/** Crystal clusters in the caves, each a small pool of light, and gems showing in the tunnel walls. */
function dressCrystals(b: LevelBuilder, caves: readonly Point[][], depth: number, levels: readonly [number, number]): void {
  const t = TUNING.crystal;
  const glow = Math.round(along(t.crystalGlow, depth, levels));
  const away = [b.start, ...(b.exit ? [b.exit] : [])];
  const clear = (p: Point): boolean => away.every((a) => Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) > 1);
  for (const squares of caves) {
    let wanted = between(b.random, t.crystalsPerCave);
    for (const spot of b.random.shuffle(besideRock(b, squares))) {
      if (wanted <= 0) break;
      if (!clear(spot) || b.features.some((f) => Math.abs(f.x - spot.x) < 2 && Math.abs(f.y - spot.y) < 2)) continue;
      if (!blockSafely(b, 'crystal-cluster', spot.x, spot.y, spot.turn)) continue;
      lightRound(b, spot, glow);
      wanted--;
    }
  }
  // Gems in the rock beside a tunnel: on corridor squares, facing away from the rock.
  let gems = between(b.random, t.gemsInRock);
  const tunnel = b.walkable().filter((p) => b.ground(p.x, p.y) === 'corridor');
  for (const p of b.random.shuffle(tunnel)) {
    if (gems <= 0) break;
    const side = SIDES.findIndex((s) => b.ground(p.x + s.x, p.y + s.y) === 'rock');
    if (side < 0 || b.features.some((f) => f.x === p.x && f.y === p.y)) continue;
    b.feature('gem-in-rock', p.x, p.y, false, [3, 1, 2, 0][side] ?? 0);
    gems--;
  }
}

/** Light every open square within a radius of a point. */
function lightRound(b: LevelBuilder, centre: Point, radius: number): void {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius + radius) continue;
      if (b.ground(centre.x + dx, centre.y + dy) !== 'rock') b.light(centre.x + dx, centre.y + dy, true);
    }
  }
}

/** Patches of glowing mushroom or glowcap rocks, each lighting a pool round it. The rest stays dim. */
function lightPools(b: LevelBuilder, count: number): void {
  const away = [b.start, ...(b.exit ? [b.exit] : [])];
  for (let n = 0; n < count; n++) {
    const spot = b.freeSquare(away, 2, ['floor', 'corridor']);
    if (!spot) return;
    if (b.features.some((f) => f.id !== 'gem-in-rock' && Math.abs(f.x - spot.x) < 5 && Math.abs(f.y - spot.y) < 5)) continue;
    const rock = b.ground(spot.x, spot.y) === 'floor' && b.random.chance(0.35);
    if (!rock || !blockSafely(b, 'glowcap-rock', spot.x, spot.y)) b.feature('glowing-mushroom-patch', spot.x, spot.y, false);
    lightRound(b, spot, between(b.random, TUNING.lightRadius));
  }
}

/** Rough cave scenery: stalagmites in the caves, stalactites overhead, and the odd pile of bones. */
function dress(b: LevelBuilder, caves: readonly Point[][]): void {
  const away = [b.start, ...(b.exit ? [b.exit] : [])];
  const far = (p: Point): boolean => away.every((a) => Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) > 2);
  const floor = b.random.shuffle(caves.flat().filter((p) => b.ground(p.x, p.y) === 'floor' && far(p)));
  let stalagmites = between(b.random, TUNING.stalagmites);
  for (const p of floor) {
    if (stalagmites <= 0) break;
    if (b.features.some((f) => Math.abs(f.x - p.x) < 3 && Math.abs(f.y - p.y) < 3)) continue;
    if (blockSafely(b, 'stalagmites', p.x, p.y)) stalagmites--;
  }
  for (let n = between(b.random, TUNING.stalagmites); n > 0; n--) {
    const above = b.freeSquare(away, 2, ['floor', 'corridor']);
    if (above) b.feature('stalactite', above.x, above.y, false);
  }
  if (b.random.chance(TUNING.boneChance)) {
    const spot = b.freeSquare(away, 4, ['corridor', 'floor']);
    if (spot) b.feature('bone-pile', spot.x, spot.y, false);
  }
}
