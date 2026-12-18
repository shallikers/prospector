import TUNING from '../../../data/levels/mushroom-forest.json';
import { SeededRandom } from '../../../core/random';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, between, type LevelId, type Rect } from '../level';
import { SIDES, blob, blockedBy, farthest, joinAll, joinChambers, layChambers, placeBlocking, type Chamber, type RouteOptions } from './wildDeep/caves';

/**
 * The Mushroom Forest, level 11: a cave country of mushroom groves. Each
 * grove is a small chamber thick with giant mushrooms, whose stems block
 * the way like pillars. Groves are joined by paths: one-wide winding
 * passages with rock on both sides, which loop, fork and end in the rock.
 * Glowing caps light the squares round them, so the forest is lit in
 * patches. The dwarves' old camp stands in one grove, half overgrown.
 *
 * Variants: a dense forest of many packed groves; clearings, with more open
 * groves and one larger clearing; fairy rings of small mushrooms round some
 * groves; and a large dwarf camp, the forest's one big space.
 */

interface VariantTuning {
  readonly groves: readonly number[];
  readonly stemShare: number;
  readonly loops: readonly number[];
  readonly forks: readonly number[];
  readonly deadEnds: readonly number[];
  readonly rings: readonly number[];
  readonly setPiece: string;
  readonly camp: string;
}

interface CampTuning {
  readonly width: readonly number[];
  readonly height: readonly number[];
  readonly barrels: readonly number[];
  readonly crates: readonly number[];
  readonly tables: readonly number[];
  readonly racks: readonly number[];
  readonly barricades: readonly number[];
  readonly overgrowth: number;
  readonly stems: readonly number[];
  readonly items: readonly number[];
}

const VARIANTS = TUNING.variants as Readonly<Record<string, VariantTuning>>;
const CAMPS = TUNING.camps as Readonly<Record<string, CampTuning>>;

export const generator: BiomeGenerator = {
  biome: 'mushroom-forest',
  variants: ['dense forest', 'clearings', 'fairy rings', 'the dwarf camp'],
  build(_level: LevelId, variant: string, seed: number): LevelBuilder {
    const tuning = VARIANTS[variant] ?? VARIANTS['dense forest'];
    if (!tuning) throw new Error('The Mushroom Forest has no variants');
    const sizer = new SeededRandom(seed ^ 0x5eed);
    const b = new LevelBuilder(between(sizer, TUNING.width), between(sizer, TUNING.height), seed);
    const camp = CAMPS[tuning.camp] ?? CAMPS.small;

    // The one bigger space first, then the camp if it is a small one, then the groves round them.
    const spaces: Chamber[] = [];
    const centreRect = (width: number, height: number): Rect => ({
      x: b.random.int(Math.round(b.width * 0.3), Math.round(b.width * 0.7) - width),
      y: b.random.int(Math.max(3, Math.round((b.height - height) / 2) - 3), Math.min(b.height - height - 3, Math.round((b.height - height) / 2) + 3)),
      width,
      height,
    });
    if (tuning.setPiece === 'clearing') {
      const clearing = blob(b, centreRect(TUNING.clearing.width, TUNING.clearing.height), { rough: TUNING.roughness, kind: 'clearing' });
      if (clearing) spaces.push(clearing);
    }
    if (camp) {
      const width = between(b.random, camp.width);
      const height = between(b.random, camp.height);
      const rect = tuning.setPiece === 'camp' ? centreRect(width, height) : spotFor(b, width, height);
      const made = rect ? blob(b, rect, { rough: TUNING.roughness / 3, kind: 'camp' }) : null;
      if (made) spaces.push(made);
    }
    const groves = layChambers(b, between(b.random, tuning.groves) - spaces.length, {
      width: TUNING.groveWidth,
      height: TUNING.groveHeight,
      gap: TUNING.groveGap,
      rough: TUNING.roughness,
    });
    let rings = between(b.random, tuning.rings);
    for (const grove of b.random.shuffle(groves)) {
      if (rings <= 0) break;
      if (grove.squares.length < 12) continue;
      grove.kind = 'ring';
      rings--;
    }
    const all = [...spaces, ...groves];
    const path: RouteOptions = { made: 'natural', bend: TUNING.bend, scale: TUNING.bendScale, jitter: TUNING.jitter, hug: TUNING.hug, rim: TUNING.rim, apart: TUNING.apart };
    const network = joinChambers(b, all, {
      loops: between(b.random, tuning.loops),
      branches: between(b.random, tuning.forks),
      spurs: between(b.random, tuning.deadEnds),
      spurLength: TUNING.deadEndLength,
      stretch: TUNING.stretch,
      detour: TUNING.detour,
      detourOver: TUNING.detourOver,
      tunnel: path,
    });
    const first = all[0]?.centre ?? { x: 2, y: 2 };
    joinAll(b, first, path);
    placeStairsAtEnds(b, first);

    const blocked = blockedBy(b);
    const taken = new Set<number>([b.start, ...(b.exit ? [b.exit] : [])].map((p) => p.y * b.width + p.x));
    let stems = 0;
    for (const space of all) {
      if (space.kind === 'camp') dwarfCamp(b, space, camp, blocked, taken);
      else if (space.kind === 'ring') fairyRing(b, space, taken);
      if (space.kind !== 'camp') stems += thicket(b, space, space.kind === 'clearing' ? tuning.stemShare / 3 : tuning.stemShare, blocked, taken);
    }
    const lit = dress(b, all, network.tunnels.flat(), taken);

    const route = b.distances(b.start).get((b.exit?.y ?? 0) * b.width + (b.exit?.x ?? 0)) ?? 0;
    const ringCount = all.filter((c) => c.kind === 'ring').length;
    b.notes.push(
      `The Mushroom Forest, ${variant}: ${groves.length} mushroom groves${tuning.setPiece === 'clearing' ? ' and one larger clearing' : ''}, with ${stems} giant stems among them. ${ringCount > 0 ? `${ringCount} ${ringCount === 1 ? 'grove is a fairy ring' : 'groves are fairy rings'}. ` : ''}A ${tuning.camp === 'large' ? 'large' : 'small'} dwarf camp stands half overgrown.`,
      `${network.tunnels.length} narrow paths wind between the groves through the rock; ${network.deadEnds.length} end in the rock. The way between the stairs takes ${route} steps.`,
      `Glowing caps light about ${Math.round(lit * 100)}% of the open ground.`,
    );
    return b;
  },
};

/** A free rectangle of these sizes, with rock round it, anywhere on the level. */
function spotFor(b: LevelBuilder, width: number, height: number): Rect | null {
  for (let tries = 0; tries < 100; tries++) {
    const rect = { x: b.random.int(3, b.width - width - 3), y: b.random.int(3, b.height - height - 3), width, height };
    if (b.isClear(rect, TUNING.groveGap)) return rect;
  }
  return null;
}

/** The stairs at the two ends of the forest: the farthest grove floor from the first space, then the farthest from that. */
function placeStairsAtEnds(b: LevelBuilder, from: Point): void {
  const up = farthest(b, from, ['floor']) ?? farthest(b, from, ['corridor']) ?? from;
  const down = farthest(b, up, ['floor']) ?? farthest(b, up, ['corridor']) ?? from;
  b.start = up;
  b.set(up.x, up.y, 'stairsUp');
  b.exit = down;
  b.set(down.x, down.y, 'stairsDown');
}

/** Whether a grove square lies against the rock. */
function atEdge(b: LevelBuilder, p: Point): boolean {
  return SIDES.some((s) => b.ground(p.x + s.x, p.y + s.y) === 'rock');
}

/** Free grove floor for a piece, at the edge or in the middle. */
function spotIn(b: LevelBuilder, c: Chamber, taken: ReadonlySet<number>, edge: boolean): Point[] {
  return b.random.shuffle(c.squares.filter((p) => b.ground(p.x, p.y) === 'floor' && !taken.has(p.y * b.width + p.x) && atEdge(b, p) === edge));
}

/** Giant mushroom stems through a grove, as thick as they can stand while every way through stays open. Returns how many. */
function thicket(b: LevelBuilder, c: Chamber, share: number, blocked: Set<number>, taken: Set<number>): number {
  let left = Math.round(c.squares.length * share);
  let placed = 0;
  for (const p of b.random.shuffle(c.squares)) {
    if (left <= 0) break;
    const k = p.y * b.width + p.x;
    if (taken.has(k) || b.ground(p.x, p.y) !== 'floor') continue;
    if (!placeBlocking(b, blocked, 'giant-mushroom', p, b.random.int(0, 3))) continue;
    taken.add(k);
    left--;
    placed++;
  }
  // Small clusters on the grove floor between the stems.
  for (const p of b.random.shuffle(c.squares).slice(0, Math.round((c.squares.length * TUNING.clustersPer100) / 100))) {
    const k = p.y * b.width + p.x;
    if (taken.has(k) || b.ground(p.x, p.y) !== 'floor') continue;
    taken.add(k);
    b.feature('mushroom-cluster', p.x, p.y, false, b.random.int(0, 3));
  }
  return placed;
}

/** Put a piece in the camp, blocking or not, and mark the square taken. */
function putIn(b: LevelBuilder, c: Chamber, blocked: Set<number>, taken: Set<number>, id: string, blocks: boolean, edge: boolean): boolean {
  for (const spot of spotIn(b, c, taken, edge).slice(0, 8)) {
    const placed = blocks ? placeBlocking(b, blocked, id, spot, b.random.int(0, 3)) : b.feature(id, spot.x, spot.y, false, b.random.int(0, 3));
    if (placed) {
      taken.add(spot.y * b.width + spot.x);
      return true;
    }
  }
  return false;
}

/** The dwarves' old camp, half overgrown: their stores and table, with mushrooms coming up through them. */
function dwarfCamp(b: LevelBuilder, c: Chamber, camp: CampTuning | undefined, blocked: Set<number>, taken: Set<number>): void {
  if (!camp) return;
  const r = b.random;
  for (let n = between(r, camp.barricades); n > 0; n--) putIn(b, c, blocked, taken, 'barricade', true, true);
  for (let n = between(r, camp.barrels); n > 0; n--) putIn(b, c, blocked, taken, 'barrel', true, r.chance(0.6));
  for (let n = between(r, camp.crates); n > 0; n--) putIn(b, c, blocked, taken, 'crate', true, r.chance(0.6));
  for (let n = between(r, camp.racks); n > 0; n--) putIn(b, c, blocked, taken, 'weapon-rack', true, true);
  for (let n = between(r, camp.tables); n > 0; n--) putIn(b, c, blocked, taken, 'table-and-stools', true, false);
  for (let n = between(r, camp.stems); n > 0; n--) putIn(b, c, blocked, taken, 'giant-mushroom', true, r.chance(0.5));
  // Overgrowth: mushroom clusters over one half of the camp, the half the forest has taken back.
  const side = r.chance(0.5) ? 1 : -1;
  for (const p of c.squares) {
    const k = p.y * b.width + p.x;
    if (b.ground(p.x, p.y) !== 'floor' || taken.has(k)) continue;
    const overgrown = (p.x - c.centre.x) * side >= 0;
    if (r.chance(overgrown ? camp.overgrowth * 2 : camp.overgrowth / 3)) {
      taken.add(k);
      b.feature(r.chance(0.2) ? 'glowing-mushroom-patch' : 'mushroom-cluster', p.x, p.y, false, r.int(0, 3));
    }
  }
  const left = ['rations', 'pick', 'lantern-oil', 'rope-coil', 'axe', 'helmet'];
  for (let n = between(r, camp.items); n > 0; n--) {
    const spot = spotIn(b, c, taken, false)[0];
    if (!spot) break;
    taken.add(spot.y * b.width + spot.x);
    b.items.push({ id: r.pick(left), x: spot.x, y: spot.y });
  }
}

/** A fairy ring: small mushrooms all round the grove's edge, glowing caps among them. */
function fairyRing(b: LevelBuilder, c: Chamber, taken: Set<number>): void {
  for (const p of c.squares) {
    const k = p.y * b.width + p.x;
    if (b.ground(p.x, p.y) !== 'floor' || taken.has(k) || !atEdge(b, p)) continue;
    taken.add(k);
    b.feature((p.x + p.y) % 3 === 0 ? 'glowing-mushroom-patch' : 'mushroom-cluster', p.x, p.y, false, b.random.int(0, 3));
  }
}

/** Glowing patches, clusters and spore puffs, then the light of every glowing cap. Returns the share lit. */
function dress(b: LevelBuilder, spaces: readonly Chamber[], paths: readonly Point[], taken: Set<number>): number {
  const r = b.random;
  const open = b.walkable();
  const free = (p: Point): boolean => !taken.has(p.y * b.width + p.x) && (b.ground(p.x, p.y) === 'floor' || b.ground(p.x, p.y) === 'corridor');
  const put = (id: string, from: readonly Point[], count: number): void => {
    for (const p of r.shuffle(from)) {
      if (count <= 0) return;
      if (!free(p)) continue;
      taken.add(p.y * b.width + p.x);
      b.feature(id, p.x, p.y, false, r.int(0, 3));
      count--;
    }
  };
  const groveFloor = spaces.flatMap((c) => c.squares);
  put('glowing-mushroom-patch', groveFloor, Math.round((open.length * TUNING.glowPer100) / 100 / 2));
  put('glowing-mushroom-patch', paths, Math.round((open.length * TUNING.glowPer100) / 100 / 2));
  put('mushroom-cluster', paths, Math.round((paths.length * TUNING.pathClustersPer100) / 100));
  put('spore-puff', [...groveFloor, ...paths], between(r, TUNING.sporePuffs));

  const radius = TUNING.glowRadius;
  const reach = Math.ceil(radius);
  for (const f of b.features) {
    if (f.id !== 'glowing-mushroom-patch') continue;
    for (let y = f.y - reach; y <= f.y + reach; y++) {
      for (let x = f.x - reach; x <= f.x + reach; x++) {
        if (Math.hypot(x - f.x, y - f.y) <= radius && b.ground(x, y) !== 'rock') b.light(x, y, true);
      }
    }
  }
  const lit = open.filter((p) => b.at(p.x, p.y).lit).length;
  return open.length > 0 ? lit / open.length : 0;
}
