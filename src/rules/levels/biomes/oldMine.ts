import TUNING from '../../../data/levels/old-mine.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between, centreOf, type LevelId } from '../level';
import { Mine, type Kind, type Working } from './oldMine/workings';

/**
 * The Old Mine, levels 1 to 4: the gnomes' shoddy workings, laid out like
 * Hack on a square map. Small chambers lie far apart, one to a cell of a
 * rough grid over the whole square, with a
 * small built mine office and perhaps a store. Long single-width passages
 * wind between them, with dead-end side passages, dead-end drifts and a
 * dead-end chamber or two. A rail line with a mine cart runs through part
 * of the mine. More of the workings are dark on each level down.
 *
 * Variants: plain workings; a cave-in, with rubble to dig through and a
 * wrecked cart on the line; a shaft level, with old shafts as extra
 * chasms; flooded workings, with shallow water. Any of them may have an
 * odd sealed vault, reached only by digging.
 */
export const generator: BiomeGenerator = {
  biome: 'old-mine',
  variants: ['plain workings', 'cave-in', 'shaft level', 'flooded workings'],
  build(level: LevelId, variant: string, seed: number): LevelBuilder {
    const depth = typeof level === 'number' ? level : 1;
    const levels = biomeFor(depth).levels;
    const width = Math.round(along(TUNING.width, depth, levels));
    const height = Math.round(along(TUNING.height, depth, levels));
    const b = new LevelBuilder(width, height, seed);
    const dark = along(TUNING.darkChamberChance, depth, levels);

    const mine = new Mine(b, TUNING);
    const workings: Working[] = [];
    const kinds: Kind[] = [];
    const builtRooms = between(b.random, TUNING.builtRooms);
    for (let i = 0; i < builtRooms; i++) kinds.push(i === 0 ? 'office' : 'store');
    if (b.random.chance(TUNING.naturalPocketChance)) kinds.push('pocket');
    const total = between(b.random, TUNING.chambers);
    while (kinds.length < total) kinds.push('chamber');
    mine.layWorkings(workings, kinds, dark);
    const tree = new Map<Working, Set<Working>>(workings.map((w) => [w, new Set<Working>()]));
    const rail = mine.railLine(workings, tree);
    mine.joinAll(workings, tree);
    const loops = mine.addLoops(workings, tree);
    const sideRooms = mine.addDeadEndRooms(workings, dark);
    const blind = mine.addBlindPassages();
    const crosscuts = mine.addCrosscuts();
    const drifts = mine.addDrifts(workings);
    b.connect({ wander: 0.2 });
    b.placeStairs();

    const railKeys = rail ? mine.layTrack(rail, variant === 'cave-in') : new Set<number>();
    if (variant === 'cave-in') caveIn(b, mine, workings, railKeys);
    if (variant === 'shaft level') shafts(b, workings, railKeys);
    if (variant === 'flooded workings') flood(b, mine, workings);
    dress(b, mine, workings, railKeys);
    if (b.random.chance(TUNING.vaultChance)) sealedVault(b);

    const chambers = workings.filter((w) => !w.built).length;
    const built = workings.filter((w) => w.built).length;
    b.notes.push(
      `The Old Mine, ${variant}: ${chambers} small dug chambers and ${built} small built room${built === 1 ? '' : 's'}, far apart in the rock. About ${Math.round(dark * 100)}% of them are dark.`,
      `Long, narrow passages wind between them. There ${loops === 1 ? 'is 1 way' : `are ${loops} ways`} round, ${sideRooms} dead-end chamber${sideRooms === 1 ? '' : 's'}, ${blind} dead-end passage${blind === 1 ? '' : 's'} and ${drifts} short drift${drifts === 1 ? '' : 's'}.`,
    );
    if (crosscuts > 0) b.notes.push(`${crosscuts === 1 ? 'A short crosscut joins' : `${crosscuts} short crosscuts join`} two passages.`);
    if (workings.some((w) => w.kind === 'pocket')) b.notes.push('The miners broke into a small natural cave.');
    return b;
  },
};

/** Part of the mine has fallen in: rubble in some workings and passages, never blocking the only way. */
function caveIn(b: LevelBuilder, mine: Mine, workings: readonly Working[], rails: ReadonlySet<number>): void {
  const dug = workings.filter((w) => !w.built);
  const targets = b.random.shuffle(dug).slice(0, Math.max(1, Math.floor(dug.length / 2)));
  for (const w of targets) {
    const centre = b.random.pick(w.squares);
    for (let n = between(b.random, TUNING.rubblePerRoom); n > 0; n--) {
      const x = centre.x + b.random.int(-2, 2);
      const y = centre.y + b.random.int(-1, 1);
      if (b.ground(x, y) === 'floor' && !rails.has(y * b.width + x)) b.setIfSafe(x, y, 'rubble');
    }
  }
  // Falls in the passages too: a short run of rubble here and there.
  const list = mine.corridors().filter((p) => !rails.has(p.y * b.width + p.x));
  for (let n = Math.max(2, Math.floor(list.length / 40)); n > 0 && list.length > 0; n--) {
    const p = b.random.pick(list);
    b.setIfSafe(p.x, p.y, 'rubble');
  }
  b.notes.push('A cave-in: rubble lies across chambers and passages. Dig through it, or go round.');
}

/** Old shafts: chasms in some chambers, an extra way down, with a ladder by one. */
function shafts(b: LevelBuilder, workings: readonly Working[], rails: ReadonlySet<number>): void {
  const count = between(b.random, TUNING.shafts);
  const big = workings.filter((w) => !w.built && w.kind !== 'pocket' && w.rect.width >= 4 && w.rect.height >= 3);
  let ladder = false;
  for (const w of b.random.shuffle(big).slice(0, count)) {
    const x = w.rect.x + b.random.int(1, w.rect.width - 3);
    const y = w.rect.y + b.random.int(0, w.rect.height - 2);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      if (b.ground(x + dx, y + dy) === 'floor' && !rails.has((y + dy) * b.width + x + dx)) b.setIfSafe(x + dx, y + dy, 'chasm');
    }
    if (!ladder && b.ground(x - 1, y) === 'floor' && b.feature('mine-ladder', x - 1, y, false)) ladder = true;
  }
  b.notes.push('A shaft level: old shafts drop to the level below.');
}

/**
 * Flooded workings: water has gathered in the low places. A few pools of
 * shallow water, each spreading from one low square along the floor and
 * passages, so the water lies in whole runs rather than odd squares. You can
 * wade through it.
 */
function flood(b: LevelBuilder, mine: Mine, workings: readonly Working[]): void {
  const wet = (x: number, y: number): boolean => {
    const g = b.ground(x, y);
    return g === 'floor' || g === 'corridor';
  };
  const lows = [...mine.corridors(), ...workings.filter((w) => !w.built).flatMap((w) => w.squares)].filter((p) => wet(p.x, p.y));
  const pools = between(b.random, TUNING.floodPools);
  for (let n = 0; n < pools && lows.length > 0; n++) {
    const start = b.random.pick(lows);
    const size = between(b.random, TUNING.floodPoolSize);
    const queue = [start];
    const seen = new Set<number>([start.y * b.width + start.x]);
    let filled = 0;
    while (queue.length > 0 && filled < size) {
      const p = queue.shift()!;
      if (!wet(p.x, p.y)) continue;
      b.set(p.x, p.y, 'shallowWater');
      filled++;
      for (const [dx, dy] of b.random.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]] as const)) {
        const q = { x: p.x + dx, y: p.y + dy };
        const k = q.y * b.width + q.x;
        if (!seen.has(k) && wet(q.x, q.y)) {
          seen.add(k);
          queue.push(q);
        }
      }
    }
  }
  b.notes.push('Flooded workings: shallow water lies in pools along some passages and chambers. You can wade through it, but it slows you down.');
}

/** Scenery: lamps in lit workings, the office's ledger, the store's crates and barrels, props in the passages. */
function dress(b: LevelBuilder, mine: Mine, workings: readonly Working[], rails: ReadonlySet<number>): void {
  const clear = (p: Point): boolean => !rails.has(p.y * b.width + p.x);
  for (const w of workings) {
    const { rect } = w;
    const edge = w.squares.filter((p) => (p.y === rect.y || p.y === rect.y + rect.height - 1) && clear(p));
    if (w.lit && edge.length > 0) {
      const p = b.random.pick(edge);
      b.feature('hanging-lamp', p.x, p.y, false);
    }
    const put = (ids: readonly string[], count: number): void => {
      for (const p of b.random.shuffle(edge).slice(0, count)) if (b.ground(p.x, p.y) === 'floor') b.feature(b.random.pick(ids), p.x, p.y, true);
    };
    if (w.kind === 'office') {
      const c = centreOf(rect);
      b.feature('ledger-table', c.x, c.y, true);
      put(['crate', 'notice-board'], 1);
      b.notes.push('The mine office stands in the workings, with the ledger on its table.');
    } else if (w.kind === 'store') put(['crate', 'barrel', 'leaning-tools'], b.random.int(2, 4));
    else if (w.kind !== 'pocket') {
      put(['barrel', 'crate', 'spoil-heap', 'leaning-tools'], b.random.int(0, 2));
      if (b.random.chance(0.35) && edge.length > 0) {
        const p = b.random.pick(edge);
        b.feature('ore-seam', p.x, p.y, false);
      }
    }
  }
  // Pit props along some passages, but not on the track.
  for (const p of mine.corridors()) if (clear(p) && b.random.chance(0.04)) b.feature('pit-props', p.x, p.y, false);
}

/** A small sealed room with no door, holding a gem heap: reached only by digging. */
function sealedVault(b: LevelBuilder): void {
  for (let tries = 0; tries < 60; tries++) {
    const rect = { x: b.random.int(2, b.width - 6), y: b.random.int(2, b.height - 5), width: 2, height: 2 };
    if (!b.isClear(rect, 2)) continue;
    b.room(rect, false);
    b.items.push({ id: 'gem-heap', x: rect.x, y: rect.y });
    b.notes.push('A sealed vault with no door hides somewhere in the rock.');
    return;
  }
}
