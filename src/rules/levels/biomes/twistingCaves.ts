import TUNING from '../../../data/levels/twisting-caves.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between } from '../level';
import { twistyMaze, type MazeTuning } from './twistingCaves/maze';
import { blockSafely, passageShare } from './twistingCaves/network';

/**
 * The Twisting Caves, levels 14 and 15: a maze of twisty little passages,
 * all alike. Natural tunnels one square wide wiggle all over a square map
 * like a worm's track, turning every few squares, doubling back, looping
 * and running into blind ends. Rock stands between any two tunnels, so
 * each has walls on both sides. There are no caves, only a few small
 * pockets where tunnels meet, some with a stalagmite pillar. Dim, not
 * dark: glowing mushrooms and crystals give pools of light, fewer on
 * level 15 than on 14.
 *
 * Variants: twisty passages, tunnels that turn even more often; crystal
 * caves, with glowing crystal and gems in the rock; the pillar maze, with
 * pillar crossroads, each a pillar with its eight squares open.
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
    const tuning: MazeTuning = { ...TUNING.maze, ...extra };
    const maze = twistyMaze(b, tuning, 'natural');
    b.connect({ wander: 0.4, dropBelow: 4, made: 'natural' });
    b.placeStairs();
    const share = passageShare(b);
    if (variant === 'crystal caves') dressCrystals(b, maze.pockets, depth, levels);
    lightPools(b, pools);
    dress(b, maze.pockets);

    const kind =
      variant === 'twisty passages'
        ? 'The tunnels turn even more often, and branch more.'
        : variant === 'crystal caves'
          ? 'Crystals glow in the pockets and at blind ends, and gems show in the tunnel walls.'
          : `Pillar crossroads: a stalagmite pillar with its eight squares open, and tunnels leaving on every side.`;
    b.notes.push(
      `The Twisting Caves, ${variant}: a maze of twisty little passages, all alike. Tunnels one square wide wiggle all over the level, with rock between any two. ${kind}`,
      `About ${Math.round(share * 100)}% of the ground is tunnel. ${maze.loops} loops and ${maze.deadEnds} blind ends. No caves: ${maze.pockets.length} small pockets where tunnels meet, with ${maze.pillars.length} stalagmite pillars. ${pools} pools of glowing mushroom light.`,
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

/** Squares of a ground with rock on one side, and the turn that faces away from it. */
function besideRock(b: LevelBuilder, squares: readonly Point[], ground = 'floor'): { x: number; y: number; turn: number }[] {
  const spots: { x: number; y: number; turn: number }[] = [];
  const turns = [3, 1, 2, 0];
  for (const p of squares) {
    if (b.ground(p.x, p.y) !== ground) continue;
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
  // In the pockets beside the rock, and at the blind ends of tunnels.
  const blind = b.walkable().filter((p) => b.ground(p.x, p.y) === 'corridor' && SIDES.filter((s) => b.ground(p.x + s.x, p.y + s.y) === 'rock').length === 3);
  const spots = b.random.shuffle([...besideRock(b, caves.flat()), ...besideRock(b, blind, 'corridor')]);
  let wanted = between(b.random, t.crystals);
  for (const spot of spots) {
    if (wanted <= 0) break;
    if (!clear(spot) || b.features.some((f) => Math.abs(f.x - spot.x) < 4 && Math.abs(f.y - spot.y) < 4)) continue;
    if (!blockSafely(b, 'crystal-cluster', spot.x, spot.y, spot.turn)) continue;
    lightRound(b, spot, glow);
    wanted--;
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

/** Rough cave scenery: stalagmites in the pockets, stalactites overhead, and the odd pile of bones. */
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
