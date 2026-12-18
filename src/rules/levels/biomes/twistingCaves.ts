import TUNING from '../../../data/levels/twisting-caves.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between } from '../level';
import { blockSafely, bore, passageShare, pocket, scatter, solid, stamp } from './twistingCaves/network';

/**
 * The Twisting Caves, levels 14 and 15: long winding one-wide tunnels, many
 * alike, the nod to the text adventure's maze of twisty little passages,
 * all alike. The tunnels fork, loop back and run into dead ends, with small
 * pockets of three to five squares across where they meet. Every tunnel has
 * rock on both sides. Dim, not dark: glowing mushrooms and crystals give
 * pools of light, fewer on level 15 than on 14.
 *
 * Variants: twisty passages, where every pocket has the same shape; crystal
 * caves, with rounded pockets of glowing crystal and gems in the rock; the
 * pillar maze, where old miners cut some forks square round a single pillar.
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

    const net = network(b, variant);
    b.connect({ wander: 0.4, dropBelow: 4, made: 'natural' });
    b.placeStairs();
    const share = passageShare(b);
    if (variant === 'crystal caves') dressCrystals(b, net.pockets, depth, levels);
    if (variant === 'the pillar maze') markPillars(b, net.pillars);
    lightPools(b, pools);
    dress(b, net.pockets);

    const kind =
      variant === 'twisty passages'
        ? `${net.pockets.length} small pockets, all alike, in a maze of twisty little passages.`
        : variant === 'crystal caves'
          ? `${net.pockets.length} small crystal pockets along the tunnels; the crystals glow.`
          : `${net.pillars.length} old crossroads cut square round a pillar, and ${net.pockets.length} small pockets.`;
    b.notes.push(
      `The Twisting Caves, ${variant}: long one-wide tunnels that fork, loop and end blind. ${kind}`,
      `About ${Math.round(share * 100)}% of the ground is tunnel. ${net.loops} loop${net.loops === 1 ? '' : 's'} and ${net.deadEnds} dead end${net.deadEnds === 1 ? '' : 's'}. ${pools} pools of glowing mushroom light.`,
    );
    return b;
  },
};

/** Pocket shapes for the twisty passages. Every pocket on one level has the same shape, so they look alike. */
const SHAPES: readonly (readonly string[])[] = [
  [' ... ', '.....', '.....', ' ... '],
  [' ... ', '.....', ' ... '],
  ['.. ..', '.....', ' ... '],
  [' . ', '...', '...', ' . '],
  [' .. ', '....', '....', ' .. '],
];

interface Network {
  /** The floor of each pocket. */
  readonly pockets: Point[][];
  /** The pillar of each square crossroads. */
  readonly pillars: Point[];
  readonly loops: number;
  readonly deadEnds: number;
}

/**
 * Pockets scattered over the level, then tunnels bored like worms from the
 * pockets and from the tunnels already cut: each winds until it runs up
 * against something, then breaks through into it, closing a loop, or ends
 * blind. A tunnel that starts from another is a fork. Any pocket no tunnel
 * reached is joined last by a winding tunnel.
 */
function network(b: LevelBuilder, variant: string): Network {
  const t = TUNING.network;
  const v = variant === 'crystal caves' ? TUNING.crystal : variant === 'the pillar maze' ? TUNING.pillarMaze : TUNING.twisty;
  const shape = b.random.pick(SHAPES);
  const area = { x: 3, y: 3, width: b.width - 6, height: b.height - 6 };
  const places: Point[][] = [];
  const pockets: Point[][] = [];
  const pillars: Point[] = [];
  const rings = variant === 'the pillar maze' ? between(b.random, TUNING.pillarMaze.rings) : 0;
  const centres = scatter(b, area, between(b.random, v.pockets) + rings, t.pocketGap);
  centres.forEach((p, i) => {
    if (i < rings) {
      if (!solid(b, { x: p.x - 1, y: p.y - 1, width: 3, height: 3 }, t.spacing)) return;
      const ring: Point[] = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) b.set(p.x, p.y, 'pillar', 'dug');
          else {
            b.set(p.x + dx, p.y + dy, 'floor', 'dug');
            ring.push({ x: p.x + dx, y: p.y + dy });
          }
        }
      }
      places.push(ring);
      pillars.push(p);
      return;
    }
    const squares = carvePocket(b, p, variant, shape);
    if (squares) {
      places.push(squares);
      pockets.push(squares);
    }
  });
  const { loops, deadEnds } = bore(b, places, {
    made: () => (b.random.chance(v.dugShare) ? 'dug' : 'natural'),
    spacing: t.spacing,
    turn: t.turn,
    wormLength: t.wormLength,
    joinChance: t.joinChance,
    forkShare: t.forkShare,
    worms: t.worms,
    openShare: t.openShare,
  });
  return { pockets, pillars, loops, deadEnds };
}

/** A pocket at a point, if the rock round it is whole: the level's one shape, or a rounded blob. */
function carvePocket(b: LevelBuilder, p: Point, variant: string, shape: readonly string[]): Point[] | null {
  if (variant === 'twisty passages') {
    const w = shape[0]?.length ?? 3;
    const h = shape.length;
    const rect = { x: p.x - Math.floor(w / 2), y: p.y - Math.floor(h / 2), width: w, height: h };
    return solid(b, rect, TUNING.network.spacing) ? stamp(b, shape, p, 'natural') : null;
  }
  const w = between(b.random, TUNING.pocketWidth);
  const h = between(b.random, TUNING.pocketHeight);
  const rect = { x: p.x - Math.floor(w / 2), y: p.y - Math.floor(h / 2), width: w, height: h };
  return solid(b, rect, TUNING.network.spacing) ? pocket(b, rect, 'natural') : null;
}

const SIDES: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** Floor squares in pockets with rock on one side, and the turn that faces away from it. */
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

/** Crystal clusters in the pockets, each a small pool of light, and gems showing in the tunnel walls. */
function dressCrystals(b: LevelBuilder, pockets: readonly Point[][], depth: number, levels: readonly [number, number]): void {
  const t = TUNING.crystal;
  const glow = Math.round(along(t.crystalGlow, depth, levels));
  const away = [b.start, ...(b.exit ? [b.exit] : [])];
  const clear = (p: Point): boolean => away.every((a) => Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) > 1);
  for (const squares of pockets) {
    let wanted = between(b.random, t.crystalsPerPocket);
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

/** Crossroads carvings on some of the pillars. */
function markPillars(b: LevelBuilder, pillars: readonly Point[]): void {
  let markers = between(b.random, TUNING.pillarMaze.markers);
  for (const p of b.random.shuffle(pillars)) {
    if (markers-- <= 0) break;
    b.feature('pillar-crossroads', p.x, p.y, false);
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

/** Rough cave scenery: a few stalagmites in the pockets, stalactites overhead, and the odd pile of bones. */
function dress(b: LevelBuilder, pockets: readonly Point[][]): void {
  const away = [b.start, ...(b.exit ? [b.exit] : [])];
  const far = (p: Point): boolean => away.every((a) => Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) > 2);
  const floor = b.random.shuffle(pockets.flat().filter((p) => b.ground(p.x, p.y) === 'floor' && far(p)));
  let stalagmites = between(b.random, TUNING.stalagmites);
  for (const p of floor) {
    if (stalagmites <= 0) break;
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
