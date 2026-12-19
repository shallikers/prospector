import TUNING from '../../data/levelGen.json';
import SCALES from '../../data/monsterScales.json';
import { type Point, key } from '../grid';
import { placeLoneObelisk } from '../levels/artifactRoom';
import { generator as hack } from '../levels/biomes/hack';
import { generator as maze } from '../levels/biomes/maze';
import { generator as temple } from '../levels/biomes/temple';
import type { BiomeGenerator } from '../levels/generator';
import type { LevelBuilder, Ground } from '../levels/level';
import { MONSTERS, monsterStats } from '../monsterStats';
import type { SeededRandom } from '../../core/random';
import { ARMOUR, ITEMS, type TrapId, WEAPONS } from './data';
import { chance, lerpTable } from './dice';
import type { Game } from './game';
import { type Item, foundBy } from './items';
import { Level, type Square } from './level';
import { STAGE_0_MONSTERS, pickMonsterKind } from './monster';

/**
 * The stage 0 dungeon (spec section 4): the level maker the game calls the
 * first time the prospector reaches a depth. Levels 1 to 18 come from the
 * Hack-style generator, level 19 is the Maze and level 20 the Temple. The
 * generators make the shape; this turns it into a level the game can play,
 * then places the monsters, the loose items, the traps and the wells.
 */

export const MAZE_DEPTH = 19;
export const TEMPLE_DEPTH = 20;

/** The generator for a depth. */
export function generatorFor(depth: number): BiomeGenerator {
  if (depth >= TEMPLE_DEPTH) return temple;
  if (depth === MAZE_DEPTH) return maze;
  return hack;
}

/** Build the shape of a level: its squares, scenery, stairs and obelisk. */
export function buildShape(depth: number, seed: number): LevelBuilder {
  const g = generatorFor(depth);
  const chooser = g.variants.length > 1 ? g.variants[seed % g.variants.length]! : g.variants[0]!;
  const b = g.build(depth, chooser, seed, { dungeonSeed: seed });
  // The Maze and the Temple have no room for a shrine: a lone obelisk stands at the end of a dead end.
  if (g !== hack && !b.features.some((f) => f.id === 'obelisk')) {
    if (!placeLoneObelisk(b, undefined, [b.start, ...(b.exit ? [b.exit] : [])], TUNING.keepFromStairsUp.obelisk)) {
      const spot = b.freeSquare([b.start], TUNING.keepFromStairsUp.obelisk, ['floor', 'corridor']);
      if (spot) b.feature('obelisk', spot.x, spot.y, true);
    }
  }
  return b;
}

/** The stage 0 level maker, for the game's makeLevel option. */
export function makeDungeonLevel(depth: number, random: SeededRandom, game: Game): Level {
  const builder = buildShape(depth, random.int(0, 0x7fffffff));
  const level = toLevel(depth, builder, random, game);
  if (depth === TEMPLE_DEPTH) level.noDigging = true;
  if (depth === MAZE_DEPTH) {
    // Nobody digs down into the sealed Temple: it is entered only by its stairs.
    level.noDiggingDown = true;
    // The Maze's outer walls cannot be dug.
    for (const at of level.every((_, p) => p.x <= 1 || p.y <= 1 || p.x >= level.width - 2 || p.y >= level.height - 2)) level.undiggable.add(key(at));
  }
  leadStairsFromAbove(game, level, random);
  if (generatorFor(depth).populated !== false) populate(game, level, random);
  return level;
}

/** Grounds the generators make, and the game's square for each. Anything else is a mistake. */
const GROUND: Partial<Record<Ground, Square>> = {
  rock: 'rock',
  wall: 'wall',
  pillar: 'wall',
  floor: 'floor',
  corridor: 'corridor',
  door: 'door',
  secretDoor: 'secretDoor',
  stairsUp: 'stairsUp',
  stairsDown: 'stairsDown',
  chasm: 'chasm',
  portcullis: 'portcullis',
};

/** Scenery that becomes a square of its own in the game. */
const SPECIAL: Readonly<Record<string, Square>> = {
  obelisk: 'obelisk',
  'health-well': 'well',
  altar: 'altar',
  'teleport-trap': 'portal',
  'iron-door-closed': 'ironDoor',
  'wall-lever-up': 'lever',
};

/** Squares that are part of a room for the fight-noise rule, rather than a passage or solid. */
const NOT_ROOM: ReadonlySet<Square> = new Set<Square>(['rock', 'wall', 'corridor', 'door', 'secretDoor', 'lever', 'ironDoor', 'portcullis']);

/**
 * Turn a built level into the game's level: squares, light, rooms,
 * portcullises and their levers, scenery, traps, and the items and
 * monsters a hand-made map holds.
 */
export function toLevel(depth: number, b: LevelBuilder, random: SeededRandom, game: Game): Level {
  const w = b.width;
  const squares: Square[] = [];
  const lit: boolean[] = [];
  for (const s of b.squares()) {
    const square = GROUND[s.ground];
    if (!square) throw new Error(`Level ${depth}: the game has no square for ${s.ground}`);
    squares.push(square);
    lit.push(s.lit);
  }
  const scenery = new Map<string, { id: string; turn: number }>();
  const trapsAt: Point[] = [];
  for (const f of b.features) {
    const i = f.y * w + f.x;
    if (f.id === 'trap') trapsAt.push({ x: f.x, y: f.y });
    else if (SPECIAL[f.id]) squares[i] = SPECIAL[f.id]!;
    else if (f.blocks) squares[i] = 'scenery';
    if (f.id !== 'trap') scenery.set(key(f), { id: f.id, turn: f.turn ?? 0 });
  }
  const room = roomsOf(squares, w, b.height);
  const level = new Level(depth, w, b.height, squares, lit, room, { ...b.start });
  for (const [at, s] of scenery) level.scenery.set(at, s);
  const [least, most] = ITEMS.well.drinks as [number, number];
  for (const well of level.wells.values()) well.drinks = random.int(least, most);
  for (const at of trapsAt) level.traps.set(key(at), { kind: pickTrap(random, depth), found: false });
  // Portcullises start raised, so no way is shut before its lever can be reached, unless the map lets one down.
  for (const at of level.every((sq) => sq === 'portcullis')) level.gates.set(key(at), { open: level.scenery.get(key(at))?.id !== 'portcullis-closed' });
  linkLevers(level);
  for (const placed of b.items) level.addItem(placed, mapItem(game, placed.id, depth, random));
  for (const placed of b.monsters) game.spawn(placed.id, placed, game.newGroup(), false, level, random);
  return level;
}

/** Each lever works the gate nearest to it: that portcullis square and any joined to it in a line. */
function linkLevers(level: Level): void {
  const gates = level.every((sq) => sq === 'portcullis');
  const worked = new Set<string>();
  for (const lever of level.every((sq) => sq === 'lever')) {
    // The nearest gate no other lever works yet, so two gates close together each keep their own lever.
    const near = gates
      .map((g) => ({ g, d: Math.max(Math.abs(g.x - lever.x), Math.abs(g.y - lever.y)) }))
      .filter((n) => n.d <= 2)
      .sort((a, c) => Number(worked.has(key(a.g))) - Number(worked.has(key(c.g))) || a.d - c.d)[0];
    if (!near) continue;
    const group = [near.g];
    const seen = new Set([key(near.g)]);
    for (let i = 0; i < group.length; i++) {
      const here = group[i]!;
      for (const s of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
        const next = { x: here.x + s.x, y: here.y + s.y };
        if (level.square(next) === 'portcullis' && !seen.has(key(next))) {
          seen.add(key(next));
          group.push(next);
        }
      }
    }
    for (const g of group) worked.add(key(g));
    level.levers.set(key(lever), group.map(key));
  }
}

/** Rooms: each joined area of room squares, so fighting can wake a whole room. Passages are -1. */
function roomsOf(squares: readonly Square[], width: number, height: number): number[] {
  const room = new Array<number>(squares.length).fill(-1);
  let next = 0;
  for (let i = 0; i < squares.length; i++) {
    if (NOT_ROOM.has(squares[i]!) || room[i] !== -1) continue;
    const stack = [i];
    room[i] = next;
    while (stack.length > 0) {
      const at = stack.pop()!;
      const x = at % width;
      const y = Math.floor(at / width);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const j = ny * width + nx;
        if (!NOT_ROOM.has(squares[j]!) && room[j] === -1) {
          room[j] = next;
          stack.push(j);
        }
      }
    }
    next++;
  }
  return room;
}

/** A trap kind for a depth, by how common each is among those found this deep. */
export function pickTrap(random: SeededRandom, depth: number): TrapId {
  const options = (Object.entries(ITEMS.traps) as [TrapId, { firstFound: number; howCommon: number }][]).filter(([, t]) => t.firstFound <= depth);
  const total = options.reduce((sum, [, t]) => sum + t.howCommon, 0);
  let roll = random.next() * total;
  for (const [id, t] of options) {
    roll -= t.howCommon;
    if (roll < 0) return id;
  }
  return options[0]![0];
}

/** An item a generator placed, by its id. */
function mapItem(game: Game, id: string, depth: number, random: SeededRandom): Item {
  const f = game.factory.withRandom(random);
  if (id === 'amulet-of-yoblled') return f.amulet();
  if (id === 'hero-spear') return { ...f.weapon('spear', depth, { quality: 'fine', enchantment: 0 }), baneOf: 'minotaur' };
  if (id === 'loose-item') {
    const kinds = TUNING.deadEnds.hiddenItems;
    const kind = kinds[random.int(0, kinds.length - 1)];
    return kind === 'potion' ? f.randomPotion(depth) : kind === 'scroll' ? f.randomScroll(depth) : f.randomStone(depth);
  }
  throw new Error(`Level ${depth}: no item called ${id}`);
}

/**
 * Where each extra stairs down on the level above lands: somewhere different
 * on this level, away from the stairs up. The first stairs lands on the
 * stairs up.
 */
function leadStairsFromAbove(game: Game, level: Level, random: SeededRandom): void {
  const above = game.levels.get(level.depth - 1);
  if (!above) return;
  const downs = above.every((sq) => sq === 'stairsDown');
  const steps = stepsFrom(level, level.arrival);
  const used = new Set<string>([key(level.arrival)]);
  const away = TUNING.stairsLanding.value;
  // On room floor, or in the Maze's passages, which are nearly all of it.
  const ground = (sq: Square): boolean => sq === 'floor' || (level.depth === MAZE_DEPTH && sq === 'corridor');
  for (const down of downs.slice(1)) {
    const options = level.every((sq, p) => ground(sq) && !used.has(key(p)) && !level.traps.has(key(p)) && (steps.get(key(p)) ?? 0) >= away);
    if (options.length === 0) continue;
    const spot = options[random.int(0, options.length - 1)]!;
    used.add(key(spot));
    above.stairsLead.set(key(down), spot);
  }
}

const DOORWAYS: ReadonlySet<Square> = new Set<Square>(['door', 'secretDoor']);

/** Steps from a square to every square that can be walked to, by the eight ways, keeping the doorway rule. */
export function stepsFrom(level: Level, from: Point): Map<string, number> {
  const steps = new Map<string, number>([[key(from), 0]]);
  const queue: Point[] = [from];
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i]!;
    const n = steps.get(key(here))!;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const next = { x: here.x + dx, y: here.y + dy };
        const k = key(next);
        if ((dx === 0 && dy === 0) || steps.has(k)) continue;
        const square = level.square(next);
        // Nobody steps diagonally into or out of a doorway.
        if (dx !== 0 && dy !== 0 && (DOORWAYS.has(square) || DOORWAYS.has(level.square(here)))) continue;
        // Closed doors and gates still lead on: the way is there, even if it must be opened.
        if (!level.walkable(next) && square !== 'portcullis' && square !== 'secretDoor' && square !== 'ironDoor') continue;
        steps.set(k, n + 1);
        queue.push(next);
      }
    }
  }
  return steps;
}

/** A free square for something new: floor or passage that can be reached, with nothing on it. */
function freeSquares(level: Level, steps: ReadonlyMap<string, number>, least: number): Point[] {
  return level.every(
    (sq, p) => (sq === 'floor' || sq === 'corridor') && (steps.get(key(p)) ?? -1) >= least && !level.monsterAt(p) && !level.traps.has(key(p)),
  );
}

/** Monsters and loose items for a level, as spec sections 8.10 and 9.2 set out. */
function populate(game: Game, level: Level, random: SeededRandom): void {
  const depth = level.depth;
  const as = depth === MAZE_DEPTH ? TUNING.maze.as : depth;
  const steps = stepsFrom(level, level.arrival);
  const placing = SCALES.placement;
  const safe = placing.safeDistance;

  // The minotaur roams the whole Maze, awake.
  if (depth === MAZE_DEPTH) {
    const far = freeSquares(level, steps, placing.minotaurAway);
    const spot = far[random.int(0, far.length - 1)];
    if (spot) game.spawn('minotaur', spot, game.newGroup(), true, level, random);
  }

  const groups = Math.round(lerpTable(TUNING.monsterGroups, as));
  for (let i = 0; i < groups; i++) {
    let kind = pickMonsterKind(random, depth, placing.deeperGroupChance);
    for (let tries = 0; kind === 'minotaur' && tries < 20; tries++) kind = pickMonsterKind(random, depth, placing.deeperGroupChance);
    if (kind !== 'minotaur') placeGroup(game, level, random, kind, steps, safe);
  }
  const neutral = random.int(placing.neutralGroups[0]!, placing.neutralGroups[1]!);
  for (let i = 0; i < neutral; i++) {
    const kind = pickNeutralKind(random, depth);
    if (kind) placeGroup(game, level, random, kind, steps, safe);
  }

  const row = ITEMS.perLevel;
  const between = (name: 'potions' | 'scrolls' | 'weapons' | 'stones' | 'rocks'): number => {
    const least = Math.round(lerpTable({ 1: row['1'][name][0]!, 9: row['9'][name][0]!, 18: row['18'][name][0]! }, as));
    const most = Math.round(lerpTable({ 1: row['1'][name][1]!, 9: row['9'][name][1]!, 18: row['18'][name][1]! }, as));
    return random.int(least, most);
  };
  const odds = (name: 'wand' | 'ring' | 'armourOrShield' | 'ammunition'): boolean =>
    chance(random, lerpTable({ 1: row['1'][name], 9: row['9'][name], 18: row['18'][name] }, as));
  const f = game.factory.withRandom(random);
  const items: Item[] = [];
  // A kind of item none of whose types is found this shallow is left out.
  for (let i = between('potions'); i > 0 && foundBy(ITEMS.potions, depth); i--) items.push(f.randomPotion(depth));
  for (let i = between('scrolls'); i > 0 && foundBy(ITEMS.scrolls, depth); i--) items.push(f.randomScroll(depth));
  if (odds('wand') && foundBy(ITEMS.wands, depth)) items.push(f.randomWand(depth));
  if (odds('ring') && foundBy(ITEMS.rings, depth)) items.push(f.randomRing(depth));
  for (let i = between('weapons'); i > 0 && foundBy(WEAPONS.weapons, depth); i--) items.push(f.randomWeapon(depth));
  if (odds('armourOrShield') && foundBy(ARMOUR.armour, depth) && foundBy(ARMOUR.shields, depth)) items.push(f.randomArmourOrShield(depth));
  if (odds('ammunition')) items.push(f.ammo(chance(random, TUNING.ammunition.arrowShare) ? 'arrow' : 'shot'));
  for (let i = between('stones'); i > 0; i--) items.push(f.randomStone(depth));
  const rocks = between('rocks');
  if (rocks > 0) items.push(f.rock(rocks));
  if (depth >= ITEMS.touchstoneFrom && chance(random, ITEMS.touchstoneChance)) items.push(f.touchstone());
  // Items lie on room floor; the Maze is all passage but for the minotaur's chamber, so there they lie anywhere.
  const spots = freeSquares(level, steps, 1).filter((p) => depth === MAZE_DEPTH || level.square(p) === 'floor');
  for (const item of items) {
    const spot = spots[random.int(0, spots.length - 1)];
    if (spot) level.addItem(spot, item);
  }
}

/** A monster group of one kind: its size from the pack word, placed together, away from the stairs up. */
function placeGroup(game: Game, level: Level, random: SeededRandom, kind: string, steps: ReadonlyMap<string, number>, safe: number): void {
  const def = MONSTERS[kind];
  if (!def) return;
  const [least, most] = monsterStats(def, level.depth).pack;
  const size = random.int(least, most);
  const anchors = freeSquares(level, steps, safe);
  const anchor = anchors[random.int(0, anchors.length - 1)];
  if (!anchor) return;
  const group = game.newGroup();
  // The group stands together: the anchor, then the nearest free squares round it, by walking, not through walls.
  const walk = stepsFrom(level, anchor);
  const near = freeSquares(level, steps, safe)
    .map((p) => ({ p, d: walk.get(key(p)) ?? Infinity }))
    .filter((n) => n.d <= SCALES.placement.groupSpread)
    .sort((a, c) => a.d - c.d);
  for (const { p } of near.slice(0, size)) game.spawn(kind, p, group, false, level, random);
}

/** A neutral or friendly monster whose band holds the depth, or the nearest band. */
function pickNeutralKind(random: SeededRandom, depth: number): string | null {
  const neutral = STAGE_0_MONSTERS.filter(([, d]) => (d.specials.includes('neutral') || d.behaviour === 'friendly') && !d.specials.includes('guardian'));
  if (neutral.length === 0) return null;
  const gap = (band: readonly number[]): number => (depth < band[0]! ? band[0]! - depth : depth > band[1]! ? depth - band[1]! : 0);
  const nearest = Math.min(...neutral.map(([, d]) => gap(d.band)));
  const options = neutral.filter(([, d]) => gap(d.band) === nearest);
  return options[random.int(0, options.length - 1)]![0];
}
