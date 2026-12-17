import TUNING from '../../../data/levels/fire-deep.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between, type Rect } from '../level';

/**
 * The Fire Deep, levels 17 and 18: caves cut by lava rivers and lakes,
 * crossed by narrow bridges of black rock, the choke points. Lava lights
 * the squares beside it red, so this is brighter than the Darkness above.
 * Natural rock, blackened; the forge is built.
 *
 * Set pieces: the fire trader's shop, and gem seams in the hot rock.
 *
 * Variants: lava lake, a great lake with islands and bridges; volcano vent,
 * a ring of lava round a raised core, with steam vents everywhere; the
 * forge, the temple builders' built halls with lava channels in the stone.
 * Lava never cuts the stairs apart: every crossing is a bridge.
 */
export const generator: BiomeGenerator = {
  biome: 'fire-deep',
  variants: ['lava lake', 'volcano vent', 'the forge'],
  build(level, variant, seed) {
    const depth = typeof level === 'number' ? level : 17;
    const levels = biomeFor(depth).levels;
    const width = Math.round(along(TUNING.width, depth, levels));
    const height = Math.round(along(TUNING.height, depth, levels));
    const b = new LevelBuilder(width, height, seed);

    b.caves({ x: MARGIN, y: MARGIN, width: b.width - 2 * MARGIN, height: b.height - 2 * MARGIN }, TUNING.caveOpenness, 4, 'natural');
    const riverCount = between(b.random, variant === 'lava lake' ? TUNING.lake.rivers : variant === 'volcano vent' ? TUNING.vent.rivers : TUNING.forge.rivers);
    const rivers: Point[][] = [];
    for (let n = 0; n < riverCount; n++) rivers.push(river(b));
    let note: string;
    const halls: Rect[] = [];
    if (variant === 'volcano vent') note = vent(b);
    else if (variant === 'the forge') note = forge(b, halls);
    else note = lake(b);
    let crossings = 0;
    for (const course of rivers) crossings += bridgeRiver(b, course);

        b.connect({ wander: 0.3, dropBelow: 8, made: 'natural' });
    b.edgeWithWalls();
    b.placeStairs();
    const shop = b.random.chance(TUNING.shop.chance) ? fireShop(b) : null;
    glow(b);
    dressHalls(b, halls);
    dress(b);
    const bridges = b.walkable().filter((p) => b.ground(p.x, p.y) === 'bridge').length;
    b.notes.push(
      `The Fire Deep, ${variant}: ${note}${rivers.length > 0 ? ` ${rivers.length} lava river${rivers.length === 1 ? '' : 's'}, with ${crossings} bridge${crossings === 1 ? '' : 's'} across.` : ''} ${bridges} squares of black rock bridge in all.${shop ? ' The fire trader keeps a shop here: "Haven\'t I met you before?"' : ''}`,
    );
    return b;
  },
};

const NEIGHBOURS: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
  { x: 1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: -1, y: -1 },
];
const SIDES = NEIGHBOURS.slice(0, 4);
const MARGIN = 2;

function inPlay(b: LevelBuilder, x: number, y: number): boolean {
  return x >= MARGIN && y >= MARGIN && x <= b.width - 1 - MARGIN && y <= b.height - 1 - MARGIN;
}

/** Give a bridge's end something to stand on: rock at the end becomes floor. */
function footing(b: LevelBuilder, x: number, y: number): void {
  if (b.ground(x, y) === 'rock' && inPlay(b, x, y)) b.set(x, y, 'floor', 'natural', false);
}

/**
 * A straight black rock bridge from a point across lava, in one direction,
 * up to a longest length. Returns false, and builds nothing, if the far side
 * is too far.
 */
function bridgeFrom(b: LevelBuilder, from: Point, step: Point, longest: number): boolean {
  const squares: Point[] = [];
  let x = from.x;
  let y = from.y;
  while (b.ground(x, y) === 'lava' || b.ground(x, y) === 'bridge') {
    if (b.ground(x, y) === 'lava') squares.push({ x, y });
    x += step.x;
    y += step.y;
    if (!inPlay(b, x, y) || squares.length > longest) return false;
  }
  if (squares.length === 0) return false;
  for (const p of squares) b.set(p.x, p.y, 'bridge', 'natural', false);
  footing(b, x, y);
  footing(b, x + step.x, y + step.y);
  return true;
}

/** A winding river of lava from one side of the level to the other. Returns its course. */
function river(b: LevelBuilder): Point[] {
  const t = TUNING.river;
  const across = b.random.chance(0.6);
  const length = across ? b.width : b.height;
  const span = across ? b.height : b.width;
  let side = b.random.int(Math.floor(span / 4), Math.floor((span * 3) / 4));
  const course: Point[] = [];
  for (let along = 1; along < length - 1; along++) {
    if (b.random.chance(t.bend)) side += b.random.int(-1, 1);
    side = Math.max(MARGIN + 1, Math.min(span - MARGIN - 4, side));
    const w = between(b.random, t.width);
    for (let d = 0; d < w; d++) {
      const x = across ? along : side + d;
      const y = across ? side + d : along;
      if (inPlay(b, x, y)) b.set(x, y, 'lava', 'natural', false);
    }
    course.push(across ? { x: along, y: side } : { x: side, y: along });
  }
  return course;
}

/** Narrow bridges across a river at a few places, where the lava is narrow enough. */
function bridgeRiver(b: LevelBuilder, course: readonly Point[]): number {
  const t = TUNING.river;
  const first = course[0];
  const second = course[course.length - 1];
  if (!first || !second) return 0;
  const across = Math.abs(second.x - first.x) > Math.abs(second.y - first.y);
  const wanted = between(b.random, t.bridges);
  let built = 0;
  const spots = b.random.shuffle(course.filter((p) => inPlay(b, p.x, p.y)));
  const used: Point[] = [];
  for (const p of spots) {
    if (built >= wanted) break;
    if (used.some((u) => Math.abs(u.x - p.x) + Math.abs(u.y - p.y) < 8)) continue;
    if (b.ground(p.x, p.y) !== 'lava') continue;
    // Back up to the near bank, then cross to the far one.
    const back = across ? { x: 0, y: -1 } : { x: -1, y: 0 };
    const step = { x: -back.x, y: -back.y };
    let start = p;
    while (b.ground(start.x + back.x, start.y + back.y) === 'lava') start = { x: start.x + back.x, y: start.y + back.y };
    if (!bridgeFrom(b, start, step, t.longestBridge)) continue;
    footing(b, start.x + back.x, start.y + back.y);
    footing(b, start.x + back.x * 2, start.y + back.y * 2);
    used.push(p);
    built++;
  }
  return built;
}

/** A great lake of lava with islands, each joined to the shore by a bridge. */
function lake(b: LevelBuilder): string {
  const t = TUNING.lake;
  const rx = between(b.random, t.radiusX);
  const ry = between(b.random, t.radiusY);
  const centre = { x: Math.floor(b.width / 2) + b.random.int(-4, 4), y: Math.floor(b.height / 2) + b.random.int(-2, 2) };
  for (let dy = -ry - 1; dy <= ry + 1; dy++) {
    for (let dx = -rx - 1; dx <= rx + 1; dx++) {
      const d = (dx / (rx + 0.5)) ** 2 + (dy / (ry + 0.5)) ** 2;
      if (d <= 1 + (b.random.next() - 0.5) * t.roughness && inPlay(b, centre.x + dx, centre.y + dy)) b.set(centre.x + dx, centre.y + dy, 'lava', 'natural', false);
    }
  }
  const islands: Point[] = [];
  for (let tries = 0; islands.length < between(b.random, t.islands) && tries < 60; tries++) {
    const p = { x: centre.x + b.random.int(-rx + 3, rx - 3), y: centre.y + b.random.int(-ry + 2, ry - 2) };
    // Well out in the lake, not touching the shore.
    if (((p.x - centre.x) / rx) ** 2 + ((p.y - centre.y) / ry) ** 2 > t.islandsWithin) continue;
    if (islands.some((q) => Math.abs(q.x - p.x) < 6 && Math.abs(q.y - p.y) < 4)) continue;
    const r = between(b.random, t.islandRadius);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r - 1; dx <= r + 1; dx++) if ((dx / (r + 1)) ** 2 + (dy / (r + 0.5)) ** 2 <= 1) b.set(p.x + dx, p.y + dy, 'floor', 'natural', false);
    }
    islands.push(p);
  }
  // Each island gets a bridge on its shortest way to shore; some get a second.
  for (const p of islands) {
    const ways = b.random
      .shuffle(SIDES)
      .map((s) => {
        let x = p.x;
        let y = p.y;
        while (b.ground(x, y) === 'floor') {
          x += s.x;
          y += s.y;
        }
        let length = 0;
        while (b.ground(x + s.x * length, y + s.y * length) === 'lava') length++;
        return { start: { x, y }, step: s, length };
      })
      .filter((w) => w.length > 0)
      .sort((a, c) => a.length - c.length);
    for (const [i, way] of ways.entries()) {
      if (i > 0 && !b.random.chance(0.4)) break;
      bridgeFrom(b, way.start, way.step, rx);
    }
  }
  return `A great lake of lava with ${islands.length} island${islands.length === 1 ? '' : 's'}, each reached by a narrow bridge.`;
}

/** The volcano vent: a raised core inside a ring of lava, open ground round it, bridges across. */
function vent(b: LevelBuilder): string {
  const t = TUNING.vent;
  const core = between(b.random, t.coreRadius);
  const ring = core + between(b.random, t.ringWidth);
  const apron = ring + t.apron;
  const centre = { x: Math.floor(b.width / 2) + b.random.int(-5, 5), y: Math.floor(b.height / 2) + b.random.int(-2, 2) };
  // Squares are near enough square, so a circle on the grid reads as a ring.
  for (let dy = -apron; dy <= apron; dy++) {
    for (let dx = -apron * 2; dx <= apron * 2; dx++) {
      const d = Math.sqrt((dx / 1.6) ** 2 + dy ** 2);
      const x = centre.x + dx;
      const y = centre.y + dy;
      if (!inPlay(b, x, y) || d > apron + 0.5) continue;
      if (d <= core + 0.5) b.set(x, y, 'floor', 'natural', true);
      else if (d <= ring + 0.5) b.set(x, y, 'lava', 'natural', false);
      else b.set(x, y, 'floor', 'natural', false);
    }
  }
  const count = between(b.random, t.bridges);
  for (const s of b.random.shuffle(SIDES).slice(0, count)) {
    let start = { x: centre.x, y: centre.y };
    while (b.ground(start.x, start.y) === 'floor') start = { x: start.x + s.x, y: start.y + s.y };
    bridgeFrom(b, start, s, ring * 2);
  }
  let vents = between(b.random, t.steamVents);
  for (const p of b.random.shuffle(b.walkable())) {
    if (vents <= 0) break;
    if (b.ground(p.x, p.y) !== 'floor' || b.features.some((f) => Math.abs(f.x - p.x) + Math.abs(f.y - p.y) < 3)) continue;
    b.feature('steam-vent', p.x, p.y, false);
    vents--;
  }
  return `A volcano vent: a raised core inside a ring of lava, crossed by ${count} bridges, with steam vents all round.`;
}

/** The temple builders' forge: built halls with lava channels in the stone, joined by built passages. */
function forge(b: LevelBuilder, halls: Rect[]): string {
  const t = TUNING.forge;
  const wanted = between(b.random, t.halls);
  for (let tries = 0; halls.length < wanted && tries < 200; tries++) {
    const width = between(b.random, t.hallWidth);
    const height = between(b.random, t.hallHeight);
    const rect = { x: b.random.int(MARGIN + 1, b.width - MARGIN - width - 1), y: b.random.int(MARGIN + 1, b.height - MARGIN - height - 1), width, height };
    if (halls.some((h) => rect.x < h.x + h.width + 4 && h.x < rect.x + rect.width + 4 && rect.y < h.y + h.height + 4 && h.y < rect.y + rect.height + 4)) continue;
    halls.push(rect);
  }
  halls.sort((p, q) => p.x - q.x);
  for (const hall of halls) {
    b.room(hall, true, 'built');
    // A lava channel down the middle of the hall, stopping short of each end, with a built crossing.
    const mid = hall.y + Math.floor(hall.height / 2);
    for (let x = hall.x + 2; x < hall.x + hall.width - 2; x++) b.set(x, mid, 'lava', 'built', true);
    const crossing = b.random.int(hall.x + 3, hall.x + hall.width - 4);
    b.set(crossing, mid, 'bridge', 'built', true);
  }
  for (let i = 1; i < halls.length; i++) {
    const a = halls[i - 1];
    const c = halls[i];
    if (!a || !c) continue;
    b.passage({ x: a.x + a.width - 1, y: a.y }, { x: c.x, y: c.y + c.height - 1 }, { wander: 0.1, made: 'built' });
  }
  return `The temple builders' forge: ${halls.length} built halls with lava channels in the stone.`;
}

/** The fire trader's shop: a small built room, lit, with counter, shelves and the trader behind. */
function fireShop(b: LevelBuilder): Rect | null {
  const t = TUNING.shop;
  const stairs = [b.start, ...(b.exit ? [b.exit] : [])];
  for (let tries = 0; tries < 300; tries++) {
    const rect = { x: b.random.int(MARGIN + 1, b.width - MARGIN - t.width - 1), y: b.random.int(MARGIN + 1, b.height - MARGIN - t.height - 1), width: t.width, height: t.height };
    let ok = true;
    for (let y = rect.y - 2; y < rect.y + rect.height + 2 && ok; y++) {
      for (let x = rect.x - 2; x < rect.x + rect.width + 2 && ok; x++) {
        const g = b.ground(x, y);
        if (g === 'lava' || g === 'bridge' || b.at(x, y).made === 'built') ok = false;
      }
    }
    if (!ok || stairs.some((s) => s.x >= rect.x - 3 && s.x <= rect.x + rect.width + 2 && s.y >= rect.y - 3 && s.y <= rect.y + rect.height + 2)) continue;
    // The door goes on whichever long side has open ground outside it.
    const doorX = rect.x + Math.floor(rect.width / 2);
    const below = b.ground(doorX, rect.y + rect.height + 1);
    const doorBelow = below === 'floor' || below === 'corridor' || !['floor', 'corridor'].includes(b.ground(doorX, rect.y - 2));
    b.room(rect, true, 'built');
    const doorY = doorBelow ? rect.y + rect.height : rect.y - 1;
    b.set(doorX, doorY, 'door', 'built', true);
    const outside = doorBelow ? doorY + 1 : doorY - 1;
    if (b.ground(doorX, outside) === 'rock' || b.ground(doorX, outside) === 'wall') b.set(doorX, outside, 'corridor', 'natural', false);
    b.connect({ wander: 0.3, made: 'natural' });
    b.edgeWithWalls();
    // The back of the shop is the side away from the door.
    const back = doorBelow ? rect.y : rect.y + rect.height - 1;
    const front = doorBelow ? rect.y + 1 : rect.y + rect.height - 2;
    const facing = doorBelow ? 0 : 2;
    b.feature('shop-shelves', rect.x, back, true, facing);
    b.feature('shop-shelves', rect.x + rect.width - 1, back, true, facing);
    b.feature('shopkeeper', doorX, back, true, facing);
    for (let x = rect.x + 1; x < rect.x + rect.width - 1; x++) b.feature('shop-counter', x, front, true, facing);
    return rect;
  }
  return null;
}

/** Lava glows red: it and every square beside it are lit. */
function glow(b: LevelBuilder): void {
  const lava: Point[] = [];
  for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) if (b.ground(x, y) === 'lava') lava.push({ x, y });
  for (const p of lava) {
    b.light(p.x, p.y, true);
    for (const n of NEIGHBOURS) if (b.ground(p.x + n.x, p.y + n.y) !== 'rock') b.light(p.x + n.x, p.y + n.y, true);
  }
}

/** Whether nothing stands on a square, it is plain floor, and it is not beside the stairs. */
function free(b: LevelBuilder, p: Point): boolean {
  if (b.ground(p.x, p.y) !== 'floor') return false;
  const stairs = [b.start, ...(b.exit ? [b.exit] : [])];
  if (stairs.some((s) => Math.max(Math.abs(s.x - p.x), Math.abs(s.y - p.y)) < 2)) return false;
  return ![...b.features, ...b.items, ...b.monsters].some((f) => f.x === p.x && f.y === p.y);
}

/** The forge halls' furniture: a forge and anvil at one end, weapon racks on the walls, chains overhead. */
function dressHalls(b: LevelBuilder, halls: readonly Rect[]): void {
  const t = TUNING.forge;
  for (const hall of halls) {
    const end = b.random.chance(0.5) ? hall.x : hall.x + hall.width - 1;
    const step = end === hall.x ? 1 : -1;
    const forgeAt = { x: end, y: hall.y + 1 };
    if (free(b, forgeAt)) b.feature('forge', forgeAt.x, forgeAt.y, true, step === 1 ? 3 : 1);
    const anvil = { x: end + step * 2, y: hall.y + 1 };
    if (free(b, anvil)) b.feature('anvil', anvil.x, anvil.y, true);
    let racks = between(b.random, t.weaponRacks);
    for (const x of b.random.shuffle([...Array(hall.width).keys()].map((i) => hall.x + i))) {
      if (racks <= 0) break;
      const p = { x, y: hall.y + hall.height - 1 };
      if (free(b, p) && b.feature('weapon-rack', p.x, p.y, true, 2)) racks--;
    }
    for (let n = between(b.random, t.chains); n > 0; n--) {
      const p = { x: b.random.int(hall.x, hall.x + hall.width - 1), y: b.random.int(hall.y, hall.y + hall.height - 1) };
      if (free(b, p)) b.feature('hanging-chain', p.x, p.y, false);
    }
  }
}

/** Steam vents, obsidian shards by the lava, and ore and gem seams in the hot rock walls. */
function dress(b: LevelBuilder): void {
  const spots = b.random.shuffle(b.walkable());
  const nearLava = (p: Point): boolean => NEIGHBOURS.some((n) => b.ground(p.x + n.x, p.y + n.y) === 'lava');
  const wallSide = (p: Point): number => SIDES.findIndex((s) => b.ground(p.x + s.x, p.y + s.y) === 'wall');
  // Turned to face away from the wall: wall east, west, south, north.
  const turns = [3, 1, 2, 0];
  const place = (count: readonly number[], id: string, ok: (p: Point) => boolean, blocks = false, turn: (p: Point) => number = () => 0): void => {
    let left = between(b.random, count);
    for (const p of spots) {
      if (left <= 0) return;
      if (!free(b, p) || !ok(p)) continue;
      if (b.feature(id, p.x, p.y, blocks, turn(p))) left--;
    }
  };
  place(TUNING.steamVents, 'steam-vent', (p) => b.at(p.x, p.y).made === 'natural');
  place(TUNING.obsidian, 'obsidian-shards', nearLava);
  const seam = (p: Point): boolean => wallSide(p) >= 0 && b.at(p.x, p.y).made === 'natural';
  const facing = (p: Point): number => turns[wallSide(p)] ?? 0;
  place(TUNING.oreSeams, 'ore-seam', seam, false, facing);
  place(TUNING.gemSeams, 'gem-in-rock', seam, false, facing);
}
