import TUNING from '../../../data/levels/defences.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between, centreOf, type Ground, type LevelId, type Rect } from '../level';
import { bore, cutsOff, deadEnd, edgeBuilt, passageShare, route, solid, type RouteOptions } from './twistingCaves/network';

/**
 * The Defences, levels 12 and 13: the temple builders' fortifications, held
 * by dwarves gone bad. A fortress of small built rooms (barracks, an
 * armoury, guardrooms, a mess, the dwarf dealer's shop, cellars and a
 * tavern) joined by one-wide built corridors. A passage runs all the way
 * round inside the curtain wall. The way in is a gatehouse on the west, two
 * guardrooms either side of a short passage with a portcullis at each end.
 * Outside the walls, dug approach tunnels wind through the rock: rounded
 * rock against the fortress's straight masonry.
 *
 * Dark, except where the dwarves keep torches lit and where mushrooms grow
 * through the stone. Fine stonework, damaged by age: rubble here and there.
 *
 * Variants, each with one set-piece hall at most 12 by 7: a castle whose
 * keep is ringed by a narrow moat with one drawbridge; a fort of barracks
 * round a parade ground; a pillar hall with the dwarf king's statue; and
 * the dwarves' mushroom cellars, many small rooms of mushroom trays.
 */

interface VariantTuning {
  readonly big: string;
  readonly rooms: readonly string[];
}

const VARIANTS = TUNING.variants as Readonly<Record<string, VariantTuning>>;
const SIZES = TUNING.roomSizes as unknown as Readonly<Record<string, readonly (readonly number[])[]>>;

/** A built room: its kind and the floor inside its walls. */
interface Room {
  readonly kind: string;
  readonly inner: Rect;
}

type Side = 'top' | 'bottom' | 'left' | 'right';

export const generator: BiomeGenerator = {
  biome: 'defences',
  variants: ['castle with a moat', 'fort with barracks', 'pillar hall', 'mushroom cellars'],
  build(level: LevelId, variant: string, seed: number): LevelBuilder {
    const depth = typeof level === 'number' ? level : 12;
    const levels = biomeFor(depth).levels;
    const tuning = VARIANTS[variant] ?? VARIANTS['mushroom cellars'];
    if (!tuning) throw new Error('The Defences have no variants');
    const width = Math.round(along(TUNING.width, depth, levels));
    const height = Math.round(along(TUNING.height, depth, levels));
    const b = new LevelBuilder(width, height, seed);
    const fort = new Fort(b);

    fort.walls();
    fort.placeBig(tuning.big);
    fort.placeRooms(tuning.rooms);
    fort.joinRooms();
    fort.approach();
    edgeBuilt(b);
    b.connect({ made: 'built' });
    fort.stairs();
    const share = passageShare(b);
    fort.furnish();
    fort.atmosphere();
    fort.damage();
    fort.lightUp();

    const kinds = fort.rooms.map((r) => r.kind);
    const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
    const big =
      fort.big?.kind === 'keep'
        ? 'The keep stands in a narrow moat. One drawbridge crosses it to the keep gate.'
        : fort.big?.kind === 'parade'
          ? 'A parade ground under banners lies at its heart.'
          : fort.big?.kind === 'pillar hall'
            ? "A pillared hall holds the dwarf king's statue."
            : '';
    b.notes.push(
      `The Defences, ${variant}: a fortress of ${plural(fort.rooms.length, 'small room')} joined by narrow built corridors. ${big}`.trim(),
      `A dark gatehouse with a portcullis at each end lets you in from the west. A passage runs all round inside the curtain wall. Dug approach tunnels wind through the rock outside.${fort.sallyPort ? ' A secret sally port leads back out to them.' : ''}`,
      `Rooms: ${roomList(kinds)}, and two guardrooms in the gatehouse. About ${Math.round(share * 100)}% of the ground is passage.`,
      `Dark but for the dwarves' torches and the mushrooms in the stone: about ${Math.round(fort.litShare() * 100)}% of the floor is lit.${fort.secretDoors > 0 ? ` ${plural(fort.secretDoors, 'secret door')}.` : ''}`,
    );
    return b;
  },
};

/** The rooms in words: "2 barracks, an armoury, the dwarf dealer's shop". */
function roomList(kinds: readonly string[]): string {
  const words: Readonly<Record<string, readonly [string, string]>> = {
    barracks: ['a barracks', 'barracks'],
    armoury: ['an armoury', 'armouries'],
    mess: ['a mess hall', 'mess halls'],
    shop: ["the dwarf dealer's shop", "dealers' shops"],
    tavern: ['a tavern', 'taverns'],
    cellar: ['a mushroom cellar', 'mushroom cellars'],
    market: ['a market', 'markets'],
    house: ["a dwarf's house", "dwarves' houses"],
    guardroom: ['a guardroom', 'guardrooms'],
    courtyard: ['a courtyard', 'courtyards'],
  };
  const parts: string[] = [];
  for (const [kind, [one, many]] of Object.entries(words)) {
    const n = kinds.filter((k) => k === kind).length;
    if (n > 0) parts.push(n === 1 ? one : `${n} ${many}`);
  }
  return parts.join(', ');
}

const SIDES: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const DOORLIKE: ReadonlySet<Ground> = new Set<Ground>(['door', 'secretDoor', 'portcullis', 'bridge']);
/** Lights and how far each throws its light. */
const LIGHTS: Readonly<Record<string, number>> = {
  'wall-torch': TUNING.torchRadius,
  'torch-sconce': TUNING.torchRadius,
  brazier: TUNING.brazierRadius,
  'castle-mushroom': TUNING.mushroomGlowRadius,
};

class Fort {
  readonly #b: LevelBuilder;
  /** The curtain wall: its west, east, north and south lines. */
  #x0 = 0;
  #x1 = 0;
  #y0 = 0;
  #y1 = 0;
  /** The row the gate and the main road run along. */
  #gy = 0;
  /** The rooms inside the walls, the set piece first if there is one. */
  readonly rooms: Room[] = [];
  /** The two guardrooms of the gatehouse. */
  readonly #guardrooms: Room[] = [];
  big: Room | null = null;
  /** The keep's gate door, which the main road leads to, when there is a keep. */
  #keepGate: Point | null = null;
  #keepSide: Side = 'left';
  /** Squares kept clear of furniture: in front of doors and along the gate. */
  readonly #reserved = new Set<number>();
  /** Squares something already stands on. */
  readonly #taken = new Set<number>();
  secretDoors = 0;
  sallyPort = false;

  constructor(b: LevelBuilder) {
    this.#b = b;
  }

  #key(x: number, y: number): number {
    return y * this.#b.width + x;
  }

  /** Inside the curtain passage: where the rooms go. */
  get #ward(): Rect {
    return { x: this.#x0 + 2, y: this.#y0 + 2, width: this.#x1 - this.#x0 - 3, height: this.#y1 - this.#y0 - 3 };
  }

  /**
   * The curtain passage all round inside the walls, and the gatehouse on the
   * west: a short passage between two guardrooms, with a portcullis at each end.
   */
  walls(): void {
    const b = this.#b;
    this.#x0 = between(b.random, TUNING.outside.width);
    this.#x1 = b.width - 3;
    this.#y0 = 2;
    this.#y1 = b.height - 3;
    const { x0, x1, y0, y1 } = { x0: this.#x0, x1: this.#x1, y0: this.#y0, y1: this.#y1 };
    for (let x = x0 + 1; x <= x1 - 1; x++) {
      b.set(x, y0 + 1, 'corridor', 'built');
      b.set(x, y1 - 1, 'corridor', 'built');
    }
    for (let y = y0 + 1; y <= y1 - 1; y++) {
      b.set(x0 + 1, y, 'corridor', 'built');
      b.set(x1 - 1, y, 'corridor', 'built');
    }
    const gy = Math.floor((y0 + y1) / 2) + b.random.int(-2, 2);
    this.#gy = gy;
    for (let x = x0 - 3; x <= x0 - 1; x++) b.set(x, gy, 'corridor', 'built');
    for (const [x, turn] of [
      [x0 - 4, 1],
      [x0, 3],
    ] as const) {
      b.set(x, gy, 'portcullis', 'built');
      this.#reserve(x - 1, gy);
      this.#reserve(x + 1, gy);
      this.#put('gatehouse-arch', x, gy, false, turn);
    }
    for (const [y, out] of [
      [gy - 4, -1],
      [gy + 2, 1],
    ] as const) {
      const inner = { x: x0 - 3, y, width: 3, height: 3 };
      b.room(inner, false, 'built');
      const doorY = out < 0 ? gy - 1 : gy + 1;
      b.set(x0 - 2, doorY, 'door', 'built');
      this.#reserve(x0 - 2, doorY + out);
      this.#guardrooms.push({ kind: 'gate guardroom', inner });
    }
    this.#put('wall-lever-up', x0 - 4, gy - 1, false, 1);
    this.#put('wall-lever-up', x0, gy + 1, false, 3);
  }

  #reserve(x: number, y: number): void {
    this.#reserved.add(this.#key(x, y));
  }

  /** Whether a room's walls fit: inside the ward, on whole rock, clear of other rooms and of the main road. */
  #fits(walls: Rect): boolean {
    const b = this.#b;
    const ward = this.#ward;
    if (walls.x < ward.x || walls.y < ward.y || walls.x + walls.width > ward.x + ward.width || walls.y + walls.height > ward.y + ward.height) return false;
    for (let y = walls.y - 1; y <= walls.y + walls.height; y++) {
      for (let x = walls.x - 1; x <= walls.x + walls.width; x++) {
        const inside = x >= walls.x && x < walls.x + walls.width && y >= walls.y && y < walls.y + walls.height;
        const g = b.ground(x, y);
        if (inside ? g !== 'rock' : g !== 'rock' && g !== 'corridor') return false;
      }
    }
    // The main road runs east from the gate to the set piece: keep a band either side of it clear.
    const roadEnd = this.big ? this.big.inner.x : this.#x0 + 8;
    if (walls.x < roadEnd && walls.y <= this.#gy + 1 && walls.y + walls.height > this.#gy - 1) return false;
    return true;
  }

  /** The variant's set piece, on the line of the gate so the main road runs straight to it. */
  placeBig(kind: string): void {
    const b = this.#b;
    if (!kind) return;
    const ward = this.#ward;
    const size = kind === 'keep' ? TUNING.keep : kind === 'parade' ? TUNING.parade : TUNING.pillarHall;
    const w = between(b.random, size.width);
    const h = between(b.random, size.height);
    // The walls round it: one ring for a hall, three for the keep (wall, moat, outer wall).
    const rings = kind === 'keep' ? 3 : 1;
    for (let tries = 0; tries < 60; tries++) {
      const x = ward.x + rings + b.random.int(Math.floor(ward.width / 4), Math.max(Math.floor(ward.width / 4), ward.width - w - 2 * rings - Math.floor(ward.width / 6)));
      const y = this.#gy - Math.floor(h / 2) + b.random.int(-1, 1);
      const inner = { x, y, width: w, height: h };
      const walls = { x: x - rings, y: y - rings, width: w + 2 * rings, height: h + 2 * rings };
      if (walls.y < ward.y || walls.y + walls.height > ward.y + ward.height || walls.x + walls.width > ward.x + ward.width) continue;
      if (!solid(b, walls, 0)) continue;
      this.big = { kind, inner };
      if (kind === 'keep') this.#keep(inner);
      else b.room(inner, false, 'built');
      if (kind === 'pillar hall') this.#pillars(inner);
      this.rooms.push(this.big);
      return;
    }
  }

  /**
   * The castle's keep: its hall inside walls, a moat of deep water one
   * square wide round them, and an outer wall round the moat. A drawbridge
   * crosses the moat on the side facing the gate, with a portcullis in the
   * keep wall and a door in the outer wall.
   */
  #keep(inner: Rect): void {
    const b = this.#b;
    for (let y = inner.y - 3; y < inner.y + inner.height + 3; y++) {
      for (let x = inner.x - 3; x < inner.x + inner.width + 3; x++) {
        const ring = Math.max(inner.x - x, x - (inner.x + inner.width - 1), inner.y - y, y - (inner.y + inner.height - 1), 0);
        if (ring === 0) b.set(x, y, 'floor', 'built', false);
        else if (ring === 2) b.set(x, y, 'deepWater', 'built', false);
        else b.set(x, y, 'wall', 'built', false);
      }
    }
    const row = Math.max(inner.y, Math.min(inner.y + inner.height - 1, this.#gy));
    b.set(inner.x - 1, row, 'portcullis', 'built');
    b.set(inner.x - 2, row, 'bridge', 'built');
    b.set(inner.x - 3, row, 'door', 'built');
    this.#put('gatehouse-arch', inner.x - 1, row, false, 1);
    this.#put('drawbridge', inner.x - 2, row, false, 1);
    this.#put('wall-lever-up', inner.x - 1, row - 1, false, 3);
    this.#reserve(inner.x, row);
    this.#reserve(inner.x - 4, row);
    this.#keepGate = { x: inner.x - 3, y: row };
    this.#keepSide = 'left';
  }

  /** Two rows of pillars down the pillar hall, each with all its neighbours open. */
  #pillars(inner: Rect): void {
    const b = this.#b;
    for (const y of [inner.y + 1, inner.y + inner.height - 2]) {
      for (let x = inner.x + 2; x <= inner.x + inner.width - 3; x += TUNING.pillarPitch) {
        b.set(x, y, 'pillar', 'built');
        this.#taken.add(this.#key(x, y));
      }
    }
  }

  /**
   * Each room of the variant's list, packed in where it fits: of all the
   * places it fits, one of those snuggest against the rooms and passages
   * already there, one square of rock apart, so a corridor can run between.
   * A room that will not fit is left out.
   */
  placeRooms(kinds: readonly string[]): void {
    const b = this.#b;
    const ward = this.#ward;
    // The variant's rooms, then small fillers wherever there is still space.
    const fillers = Array.from({ length: Math.max(0, TUNING.maxRooms - kinds.length) }, () => b.random.pick(TUNING.fillers));
    for (const kind of [...kinds, ...fillers]) {
      if (this.rooms.length >= TUNING.maxRooms) break;
      const [ws = [4, 5], hs = [3, 3]] = SIZES[kind] ?? [];
      // Try the size asked for, then smaller, before giving up.
      for (let shrink = 0; shrink < 3; shrink++) {
        const w = Math.max(3, between(b.random, ws) - shrink);
        const h = Math.max(3, between(b.random, hs) - (shrink > 1 ? 1 : 0));
        const fits: { walls: Rect; score: number }[] = [];
        for (let y = ward.y; y <= ward.y + ward.height - h - 2; y++) {
          for (let x = ward.x; x <= ward.x + ward.width - w - 2; x++) {
            const walls = { x, y, width: w + 2, height: h + 2 };
            if (!this.#fits(walls)) continue;
            fits.push({ walls, score: this.#snug(walls) + b.random.next() * 3 });
          }
        }
        if (fits.length === 0) continue;
        fits.sort((p, q) => q.score - p.score);
        const choice = b.random.pick(fits.slice(0, 4));
        const inner = { x: choice.walls.x + 1, y: choice.walls.y + 1, width: w, height: h };
        b.room(inner, false, 'built');
        this.rooms.push({ kind, inner });
        break;
      }
    }
  }

  /** How snugly a room's walls would sit: the built squares two out from them. */
  #snug(walls: Rect): number {
    const b = this.#b;
    let score = 0;
    for (let y = walls.y - 2; y < walls.y + walls.height + 2; y++) {
      for (let x = walls.x - 2; x < walls.x + walls.width + 2; x++) {
        const ring = Math.max(walls.x - x, x - (walls.x + walls.width - 1), walls.y - y, y - (walls.y + walls.height - 1));
        const g = b.ground(x, y);
        // Flush against a passage, sharing its wall, or one square of rock from another room.
        if (ring === 1 && g === 'corridor') score += 2;
        else if (ring === 2 && g !== 'rock') score++;
      }
    }
    return score;
  }

  /** A room's floor and the doors already in its walls: where a corridor to it may start or end. */
  #region(room: Room): Point[] {
    const b = this.#b;
    if (room.kind === 'keep' && this.#keepGate) return [this.#keepGate];
    const squares: Point[] = [];
    const { inner } = room;
    for (let y = inner.y - 1; y <= inner.y + inner.height; y++) {
      for (let x = inner.x - 1; x <= inner.x + inner.width; x++) {
        const g = b.ground(x, y);
        if (g === 'floor' || DOORLIKE.has(g)) squares.push({ x, y });
      }
    }
    return squares;
  }

  /** The wall squares a corridor may break through into a room: its sides, not its corners. */
  #doorable(room: Room): number[] {
    const b = this.#b;
    if (room.kind === 'keep') return [];
    const { inner } = room;
    const keys: number[] = [];
    for (let x = inner.x; x < inner.x + inner.width; x++) for (const y of [inner.y - 1, inner.y + inner.height]) if (b.ground(x, y) === 'wall') keys.push(this.#key(x, y));
    for (let y = inner.y; y < inner.y + inner.height; y++) for (const x of [inner.x - 1, inner.x + inner.width]) if (b.ground(x, y) === 'wall') keys.push(this.#key(x, y));
    return keys;
  }

  /** The curtain passage's squares. */
  #curtain(): Point[] {
    const squares: Point[] = [];
    for (let x = this.#x0 + 1; x <= this.#x1 - 1; x++) squares.push({ x, y: this.#y0 + 1 }, { x, y: this.#y1 - 1 });
    for (let y = this.#y0 + 2; y <= this.#y1 - 2; y++) squares.push({ x: this.#x0 + 1, y }, { x: this.#x1 - 1, y });
    return squares;
  }

  /**
   * The main road from the gate to the set piece, then corridors joining the
   * rooms and the curtain passage in a tree, with a few loops and blind ends.
   */
  joinRooms(): void {
    const b = this.#b;
    const c = TUNING.corridors;
    const base: RouteOptions = { made: 'built', turnCost: c.turnCost, spacing: 1, crowdCost: 30, margin: 2 };
    const gateIn = { x: this.#x0 + 1, y: this.#gy };
    if (this.big) route(b, [gateIn], this.#region(this.big), { ...base, turnCost: 6, doorable: new Set(this.#doorable(this.big)) });

    // Places to join: every room, and the curtain passage as one more.
    const curtain = this.#curtain();
    const count = this.rooms.length + 1;
    const ring = this.rooms.length;
    const centres = this.rooms.map((r) => centreOf(r.inner));
    const distance = (i: number, j: number): number => {
      const ci = centres[i];
      const cj = centres[j];
      if (i === ring || j === ring) {
        const room = this.rooms[i === ring ? j : i];
        if (!room) return Infinity;
        const r = room.inner;
        return Math.min(r.x - this.#x0, this.#x1 - (r.x + r.width), r.y - this.#y0, this.#y1 - (r.y + r.height));
      }
      return ci && cj ? Math.abs(ci.x - cj.x) + Math.abs(ci.y - cj.y) : Infinity;
    };
    const pairs: { i: number; j: number; weight: number }[] = [];
    for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) pairs.push({ i, j, weight: distance(i, j) * (0.7 + b.random.next() * 0.6) });
    pairs.sort((p, q) => p.weight - q.weight);
    const parent = Array.from({ length: count }, (_, i) => i);
    const root = (i: number): number => {
      while (parent[i] !== i) i = parent[i] ?? i;
      return i;
    };
    // The set piece is already on the main road from the gate, and the gate is on the curtain passage.
    if (this.big) parent[0] = ring;
    const tree: [number, number][] = [];
    const spare: [number, number][] = [];
    for (const { i, j } of pairs) {
      const a = root(i);
      const d = root(j);
      if (a !== d) {
        parent[a] = d;
        tree.push([i, j]);
      } else spare.push([i, j]);
    }
    // The shop keeps its one door; loops are drawn from the rest, nearest first.
    const shop = this.rooms.findIndex((r) => r.kind === 'shop');
    const loops = spare.filter(([i, j]) => i !== shop && j !== shop).slice(0, between(b.random, c.loops) * 3);
    const chosenLoops = b.random.shuffle(loops).slice(0, between(b.random, c.loops));
    const regionOf = (i: number): Point[] => (i === ring ? curtain : this.#region(this.rooms[i] ?? { kind: '', inner: { x: 0, y: 0, width: 0, height: 0 } }));
    const doorableOf = (i: number): number[] => (i === ring ? [] : this.#doorable(this.rooms[i] ?? { kind: '', inner: { x: 0, y: 0, width: 0, height: 0 } }));
    for (const [i, j] of tree) {
      const options = { ...base, doorable: new Set([...doorableOf(i), ...doorableOf(j)]) };
      if (!route(b, regionOf(i), regionOf(j), { ...options, crowdCost: Infinity })) route(b, regionOf(i), regionOf(j), options);
    }
    for (const [i, j] of chosenLoops) {
      const secret = b.random.chance(c.secretDoorChance);
      const cut = route(b, regionOf(i), regionOf(j), { ...base, crowdCost: Infinity, doorable: new Set([...doorableOf(i), ...doorableOf(j)]), door: secret ? 'secretDoor' : 'door' });
      if (cut && secret) this.secretDoors += cut.filter((p) => b.ground(p.x, p.y) === 'secretDoor').length;
    }
    // Blind corridors off the others: a good place for something left behind.
    for (let n = between(b.random, c.deadEnds); n > 0; n--) {
      const corridors = b.walkable().filter((p) => b.ground(p.x, p.y) === 'corridor' && p.x > this.#x0 && p.x < this.#x1);
      if (corridors.length === 0) break;
      const from = b.random.pick(corridors);
      const cut = deadEnd(b, [from], between(b.random, c.deadEndLength), { ...base, turnCost: 6, margin: 2, allowed: (x, y) => x > this.#x0 + 1 && x < this.#x1 - 1 && y > this.#y0 + 1 && y < this.#y1 - 1 });
      const end = cut?.[cut.length - 1];
      if (end && b.random.chance(0.6)) b.items.push({ id: b.random.pick(['spear', 'shield', 'helmet', 'short-sword', 'potion', 'scroll']), x: end.x, y: end.y });
    }
  }

  /**
   * Dug approach tunnels in the rock west of the walls: they leave the gate,
   * wind and fork between a few small dug chambers, and some end blind.
   * Perhaps one reaches a secret sally port in the curtain wall.
   */
  approach(): void {
    const b = this.#b;
    const o = TUNING.outside;
    const limit = this.#x0 - 6;
    const allowed = (x: number): boolean => x <= limit;
    // The first two squares out from the gate, so the first tunnels head away from it.
    const front = { x: this.#x0 - 5, y: this.#gy };
    const out = { x: this.#x0 - 6, y: this.#gy };
    b.set(front.x, front.y, 'corridor', 'dug');
    b.set(out.x, out.y, 'corridor', 'dug');
    const places: Point[][] = [[front, out]];
    const wanted = between(b.random, o.chambers);
    for (let tries = 0; places.length <= wanted && tries < 200; tries++) {
      const w = between(b.random, o.chamberWidth);
      const h = between(b.random, o.chamberHeight);
      const rect = { x: b.random.int(3, Math.max(3, limit - w - 1)), y: b.random.int(3, b.height - h - 3), width: w, height: h };
      if (!solid(b, rect, o.spacing) || rect.x + rect.width > limit) continue;
      const squares: Point[] = [];
      for (let y = rect.y; y < rect.y + rect.height; y++) {
        for (let x = rect.x; x < rect.x + rect.width; x++) {
          b.set(x, y, 'floor', 'dug', false);
          squares.push({ x, y });
        }
      }
      places.push(squares);
    }
    bore(b, places, {
      made: () => 'dug',
      spacing: o.spacing,
      turn: o.turn,
      wormLength: o.wormLength,
      joinChance: o.joinChance,
      forkShare: 0.4,
      worms: o.worms,
      openShare: 1,
      margin: 2,
      allowed: (x) => allowed(x),
    });
    if (!b.random.chance(o.sallyPortChance)) return;
    // The sally port: a secret door in the curtain wall well away from the gate, and a tunnel out to the others.
    const outside = b.walkable().filter((p) => p.x <= limit);
    for (let tries = 0; tries < 20 && outside.length > 0; tries++) {
      const y = b.random.int(this.#y0 + 2, this.#y1 - 2);
      if (Math.abs(y - this.#gy) < 6) continue;
      const door = { x: this.#x0, y };
      const out = { x: this.#x0 - 1, y };
      if (b.ground(out.x, out.y) !== 'rock' || !solid(b, { x: out.x - 1, y: y - 1, width: 1, height: 3 }, 0)) continue;
      b.set(out.x, out.y, 'corridor', 'dug');
      const cut = route(b, [out], outside, { made: 'dug', jitter: 1.5, spacing: o.spacing, crowdCost: 40, margin: 2, allowed: (x) => x < this.#x0 });
      if (!cut) {
        b.set(out.x, out.y, 'rock', 'natural');
        continue;
      }
      b.set(door.x, door.y, 'secretDoor', 'built');
      this.#reserve(door.x + 1, door.y);
      this.secretDoors++;
      this.sallyPort = true;
      return;
    }
  }

  /** The stairs up at the far end of the approach tunnels; the stairs down as far into the fortress as can be. */
  stairs(): void {
    const b = this.#b;
    const front = { x: this.#x0 - 5, y: this.#gy };
    const fromGate = b.distances(front);
    let up = front;
    let most = -1;
    for (const [k, steps] of fromGate) {
      const p = { x: k % b.width, y: Math.floor(k / b.width) };
      const g = b.ground(p.x, p.y);
      if (p.x < this.#x0 - 5 && (g === 'corridor' || g === 'floor') && steps > most) {
        most = steps;
        up = p;
      }
    }
    b.set(up.x, up.y, 'stairsUp');
    b.start = up;
    let down = up;
    most = -1;
    for (const [k, steps] of b.distances(up)) {
      const p = { x: k % b.width, y: Math.floor(k / b.width) };
      if (b.ground(p.x, p.y) === 'floor' && !this.#reserved.has(k) && !this.#taken.has(k) && steps > most) {
        most = steps;
        down = p;
      }
    }
    b.set(down.x, down.y, 'stairsDown');
    b.exit = down;
    this.#taken.add(this.#key(up.x, up.y));
    this.#taken.add(this.#key(down.x, down.y));
  }

  /** Whether furniture that blocks may stand here: plain floor, kept clear of doors, gates and bridges. */
  #blockable(x: number, y: number): boolean {
    const b = this.#b;
    if (b.ground(x, y) !== 'floor' || this.#reserved.has(this.#key(x, y)) || this.#taken.has(this.#key(x, y))) return false;
    return SIDES.every(([dx, dy]) => !DOORLIKE.has(b.ground(x + dx, y + dy)));
  }

  /** Place a piece if the square is free. A blocking piece never cuts anything off. */
  #put(id: string, x: number, y: number, blocks: boolean, turn = 0): boolean {
    const b = this.#b;
    const k = this.#key(x, y);
    if (this.#taken.has(k)) return false;
    if (blocks && (!this.#blockable(x, y) || cutsOff(b, x, y))) return false;
    if (!b.feature(id, x, y, blocks, turn)) return false;
    this.#taken.add(k);
    return true;
  }

  /** The way a piece on a wall faces: towards the open square beside it. */
  #facing(x: number, y: number): { turn: number; open: Point } | null {
    const b = this.#b;
    const ways: [number, number, number][] = [
      [0, 1, 0],
      [-1, 0, 1],
      [0, -1, 2],
      [1, 0, 3],
    ];
    for (const [dx, dy, turn] of b.random.shuffle(ways)) {
      const g = b.ground(x + dx, y + dy);
      if (g === 'floor' || g === 'corridor') return { turn, open: { x: x + dx, y: y + dy } };
    }
    return null;
  }

  /** A piece on a wall square, facing into the room. */
  #onWall(id: string, x: number, y: number): boolean {
    if (this.#b.ground(x, y) !== 'wall') return false;
    const facing = this.#facing(x, y);
    if (!facing) return false;
    return this.#put(id, x, y, false, facing.turn);
  }

  /** A wall-mounted piece on one of a room's walls, somewhere along it, facing into the room. */
  #onRoomWall(id: string, inner: Rect): boolean {
    const r = this.#b.random;
    for (let tries = 0; tries < 12; tries++) {
      const side = r.int(0, 3);
      const x = side < 2 ? inner.x + r.int(0, inner.width - 1) : side === 2 ? inner.x - 1 : inner.x + inner.width;
      const y = side >= 2 ? inner.y + r.int(0, inner.height - 1) : side === 0 ? inner.y - 1 : inner.y + inner.height;
      const turn = [0, 2, 3, 1][side] ?? 0;
      if (this.#b.ground(x, y) === 'wall' && this.#put(id, x, y, false, turn)) return true;
    }
    return false;
  }

  /** A free floor square in a rectangle that something blocking may stand on, or null. */
  #spot(rect: Rect, blocks: boolean): Point | null {
    const choices: Point[] = [];
    for (let y = rect.y; y < rect.y + rect.height; y++) {
      for (let x = rect.x; x < rect.x + rect.width; x++) {
        if (blocks ? this.#blockable(x, y) : this.#b.ground(x, y) === 'floor' && !this.#taken.has(this.#key(x, y))) choices.push({ x, y });
      }
    }
    return choices.length > 0 ? this.#b.random.pick(choices) : null;
  }

  #scatter(id: string, rect: Rect, count: number, blocks: boolean): void {
    for (let n = 0; n < count; n++) {
      const p = this.#spot(rect, blocks);
      if (p) this.#put(id, p.x, p.y, blocks, this.#b.random.int(0, 3));
    }
  }

  /** Dress every room. */
  furnish(): void {
    for (const room of this.#guardrooms) this.#gateGuardroom(room.inner);
    for (const room of this.rooms) {
      const inner = room.inner;
      if (room.kind === 'barracks') this.#barracks(inner);
      else if (room.kind === 'armoury') this.#armoury(inner);
      else if (room.kind === 'mess') this.#mess(inner);
      else if (room.kind === 'courtyard') this.#courtyard(inner, false);
      else if (room.kind === 'shop') this.#shop(room);
      else if (room.kind === 'market') this.#market(inner);
      else if (room.kind === 'tavern') this.#tavern(inner);
      else if (room.kind === 'cellar') this.#cellar(inner);
      else if (room.kind === 'house') this.#house(inner);
      else if (room.kind === 'guardroom') this.#guardroom(inner);
      else if (room.kind === 'pillar hall') this.#pillarHall(inner);
      else if (room.kind === 'parade') this.#courtyard(inner, true);
      else if (room.kind === 'keep') this.#keepHall(inner);
    }
    if (!this.#b.features.some((f) => f.id === 'dwarf-king-statue')) {
      const yard = this.rooms.find((r) => r.kind === 'mess' || r.kind === 'armoury' || r.kind === 'barracks' || r.kind === 'tavern');
      if (yard) this.#statue(yard.inner);
    }
  }

  #barracks(inner: Rect): void {
    const top = inner.y;
    const bottom = inner.y + inner.height - 1;
    for (let x = inner.x + 1; x < inner.x + inner.width - 1; x += 2) {
      this.#put('bunk-bed', x, top, true, 0);
      this.#put('bunk-bed', x, bottom, true, 2);
    }
    const mid = inner.y + Math.floor(inner.height / 2);
    this.#put('weapon-rack', inner.x, mid, true, 3);
    this.#put('weapon-rack', inner.x + inner.width - 1, mid, true, 1);
    this.#onRoomWall('wall-torch', inner);
    if (this.#b.random.chance(0.5)) this.#onRoomWall('wall-banner', inner);
  }

  #armoury(inner: Rect): void {
    const b = this.#b;
    for (let x = inner.x; x < inner.x + inner.width; x += 2) {
      this.#put('weapon-rack', x, inner.y, true, 0);
      if (b.random.chance(0.5)) this.#put('weapon-rack', x, inner.y + inner.height - 1, true, 2);
    }
    const c = centreOf(inner);
    this.#put('anvil', c.x, c.y, true, b.random.int(0, 3));
    this.#onRoomWall('wall-torch', inner);
    for (let n = b.random.int(1, 2); n > 0; n--) {
      const p = this.#spot(inner, false);
      if (p) {
        this.#taken.add(this.#key(p.x, p.y));
        b.items.push({ id: b.random.pick(['spear', 'shield', 'helmet', 'short-sword', 'axe', 'mace']), x: p.x, y: p.y });
      }
    }
  }

  #mess(inner: Rect): void {
    for (let y = inner.y + 1; y < inner.y + inner.height - 1; y += 2) {
      for (let x = inner.x + 1; x < inner.x + inner.width - 1; x += 3) this.#put('table-and-stools', x, y, true, 0);
    }
    this.#put('barrel', inner.x, inner.y, true);
    this.#put('barrel', inner.x + inner.width - 1, inner.y, true);
    this.#onRoomWall('wall-torch', inner);
    this.#onRoomWall('torch-sconce', inner);
  }

  /** An open courtyard: a brazier, banners, worn flagstones. The parade ground has a mosaic, more banners and the king's statue. */
  #courtyard(inner: Rect, parade: boolean): void {
    const b = this.#b;
    const c = centreOf(inner);
    this.#put(parade ? 'compass-mosaic' : 'brazier', c.x, c.y, !parade);
    const corners = [
      { x: inner.x + 1, y: inner.y + 1 },
      { x: inner.x + inner.width - 2, y: inner.y + 1 },
      { x: inner.x + 1, y: inner.y + inner.height - 2 },
      { x: inner.x + inner.width - 2, y: inner.y + inner.height - 2 },
    ];
    for (const p of corners) this.#put('banner-pole', p.x, p.y, true);
    if (parade) {
      this.#put('brazier', inner.x + 2, c.y, true);
      this.#put('brazier', inner.x + inner.width - 3, c.y, true);
      this.#statue({ x: inner.x, y: inner.y, width: inner.width, height: inner.height });
      this.#onRoomWall('wall-banner', inner);
      this.#onRoomWall('wall-banner', inner);
    }
    this.#scatter('worn-flagstones', inner, b.random.int(3, 6), false);
    this.#scatter('drain-grate', inner, 1, false);
  }

  /** The dwarf king's statue, against a wall of a room. */
  #statue(inner: Rect): void {
    const x = inner.x + Math.floor(inner.width / 2);
    for (const y of [inner.y, inner.y + inner.height - 1]) {
      if (this.#put('dwarf-king-statue', x, y, true, y === inner.y ? 0 : 2)) {
        this.#put('banner-pole', x - 2, y, true);
        this.#put('banner-pole', x + 2, y, true);
        return;
      }
    }
  }

  /** The side of a room its first door is on. */
  #doorSide(inner: Rect): Side {
    const b = this.#b;
    for (let x = inner.x; x < inner.x + inner.width; x++) {
      if (DOORLIKE.has(b.ground(x, inner.y - 1))) return 'top';
      if (DOORLIKE.has(b.ground(x, inner.y + inner.height))) return 'bottom';
    }
    for (let y = inner.y; y < inner.y + inner.height; y++) {
      if (DOORLIKE.has(b.ground(inner.x - 1, y))) return 'left';
      if (DOORLIKE.has(b.ground(inner.x + inner.width, y))) return 'right';
    }
    return 'bottom';
  }

  /** The dwarf dealer's shop: shelves on the back wall, a counter before them, the dealer between, goods in front. */
  #shop(room: Room): void {
    const b = this.#b;
    const inner = room.inner;
    const door = this.#doorSide(inner);
    // Local rows from the back wall: u runs along the back wall, v away from it.
    const horizontal = door === 'top' || door === 'bottom';
    const length = horizontal ? inner.width : inner.height;
    const depth = horizontal ? inner.height : inner.width;
    const at = (u: number, v: number): Point => {
      if (door === 'bottom') return { x: inner.x + u, y: inner.y + v };
      if (door === 'top') return { x: inner.x + u, y: inner.y + depth - 1 - v };
      if (door === 'right') return { x: inner.x + v, y: inner.y + u };
      return { x: inner.x + depth - 1 - v, y: inner.y + u };
    };
    const facing = door === 'bottom' ? 0 : door === 'left' ? 1 : door === 'top' ? 2 : 3;
    for (let u = 1; u < length - 1; u++) {
      const p = at(u, 0);
      this.#put('shop-shelves', p.x, p.y, true, facing);
    }
    if (depth >= 4) {
      const gap = b.random.chance(0.5) ? 1 : length - 2;
      for (let u = 1; u < length - 1; u++) {
        if (u === gap) continue;
        const p = at(u, 2);
        this.#put('shop-counter', p.x, p.y, true, facing);
      }
    }
    const keeper = at(Math.floor(length / 2), 1);
    this.#put('shopkeeper', keeper.x, keeper.y, false, facing);
    for (let n = between(b.random, TUNING.shopGoods), u = 1; n > 0 && u < length - 1; n--, u += 2) {
      const p = at(u, depth - 1);
      if (b.ground(p.x, p.y) !== 'floor' || this.#taken.has(this.#key(p.x, p.y))) continue;
      this.#taken.add(this.#key(p.x, p.y));
      b.items.push({ id: b.random.pick(['broadsword', 'mail-shirt', 'plate-cuirass', 'helmet', 'shield', 'axe', 'mace', 'spear']), x: p.x, y: p.y });
    }
    this.#onRoomWall('torch-sconce', inner);
    this.#onRoomWall('torch-sconce', inner);
  }

  #market(inner: Rect): void {
    const b = this.#b;
    for (const [y, turn] of [
      [inner.y, 0],
      [inner.y + inner.height - 1, 2],
    ] as const) {
      for (let x = inner.x + 1 + b.random.int(0, 1); x < inner.x + inner.width - 1; x += 3) this.#put('market-stall', x, y, true, turn);
    }
    this.#scatter('crate', inner, b.random.int(1, 2), true);
    this.#onRoomWall('notice-board', inner);
    this.#onRoomWall('wall-torch', inner);
    this.#onRoomWall('wall-torch', inner);
  }

  #tavern(inner: Rect): void {
    const b = this.#b;
    const end = b.random.chance(0.5) ? inner.x : inner.x + inner.width - 1;
    for (let y = inner.y; y < inner.y + inner.height; y++) if (b.random.chance(0.6)) this.#put('barrel', end, y, true);
    const from = end === inner.x ? inner.x + 2 : inner.x + 1;
    for (let y = inner.y + 1; y < inner.y + inner.height - 1; y += 2) {
      for (let x = from; x < from + inner.width - 3; x += 3) this.#put('table-and-stools', x, y, true, b.random.int(0, 3));
    }
    this.#onRoomWall('wall-torch', inner);
    this.#onRoomWall('torch-sconce', inner);
  }

  /** A mushroom cellar: trays in rows with aisles between, castle mushrooms in the stone, an odd giant mushroom. */
  #cellar(inner: Rect): void {
    const b = this.#b;
    for (let y = inner.y; y < inner.y + inner.height; y += 2) {
      for (let x = inner.x + 1; x < inner.x + inner.width - 1; x++) {
        if ((x - inner.x) % 3 !== 0) this.#put('mushroom-tray', x, y, true, 1);
      }
    }
    this.#scatter('castle-mushroom', inner, b.random.int(1, 2), false);
    if (b.random.chance(0.4)) this.#scatter('giant-mushroom', inner, 1, true);
  }

  /** A dwarf's house: one piece of furniture and perhaps a sconce. */
  #house(inner: Rect): void {
    const b = this.#b;
    this.#scatter(b.random.pick(['table-and-stools', 'barrel', 'crate', 'bunk-bed']), inner, 1, true);
    if (b.random.chance(0.5)) this.#onRoomWall('torch-sconce', inner);
  }

  /** A guardroom inside the walls: a weapon rack, a table, a torch. */
  #guardroom(inner: Rect): void {
    this.#scatter('weapon-rack', inner, 1, true);
    this.#scatter('table-and-stools', inner, 1, true);
    this.#onRoomWall('wall-torch', inner);
  }

  /** A gatehouse guardroom: a weapon rack, a spiral stair up to the wall walk, arrow slits in its outer wall. The gatehouse is kept dark. */
  #gateGuardroom(inner: Rect): void {
    this.#scatter('weapon-rack', inner, 1, true);
    this.#scatter('spiral-stair-turret', inner, 1, true);
    for (let y = inner.y; y < inner.y + inner.height; y += 2) this.#onWall('arrow-slit-wall', inner.x - 1, y);
  }

  /** The pillar hall: the dwarf king's statue at one end, torches and banners. */
  #pillarHall(inner: Rect): void {
    this.#statue({ x: inner.x + inner.width - 1, y: inner.y, width: 1, height: inner.height });
    if (!this.#b.features.some((f) => f.id === 'dwarf-king-statue')) this.#statue(inner);
    for (let n = 0; n < 3; n++) this.#onRoomWall('wall-torch', inner);
    for (let n = 0; n < 2; n++) this.#onRoomWall('wall-banner', inner);
  }

  /** The keep's hall: the dwarf king's statue facing the gate, banners, braziers. */
  #keepHall(k: Rect): void {
    this.#statue({ x: k.x + k.width - 1, y: k.y, width: 1, height: k.height });
    if (!this.#b.features.some((f) => f.id === 'dwarf-king-statue')) this.#statue(k);
    this.#put('brazier', k.x + 2, k.y, true);
    this.#put('brazier', k.x + 2, k.y + k.height - 1, true);
    this.#onRoomWall('wall-banner', k);
    this.#onRoomWall('wall-banner', k);
    void this.#keepSide;
  }

  /** Torches along the corridors, banners, pressure plates and mushrooms in the stone. */
  atmosphere(): void {
    const b = this.#b;
    let next = between(b.random, TUNING.torchSpacing);
    for (let y = 1; y < b.height - 1; y++) {
      for (let x = 1; x < b.width - 1; x++) {
        if (b.ground(x, y) !== 'wall' || !SIDES.some(([dx, dy]) => b.ground(x + dx, y + dy) === 'corridor')) continue;
        if (--next > 0) continue;
        // The gatehouse stays dark: no torch near a portcullis.
        if (this.#near(x, y, 'portcullis', 4)) continue;
        if (this.#onWallFacing('wall-torch', x, y, 'corridor')) next = between(b.random, TUNING.torchSpacing) * 2;
      }
    }
    const walls: Point[] = [];
    const corridors: Point[] = [];
    const floors: Point[] = [];
    for (let y = 1; y < b.height - 1; y++) {
      for (let x = 1; x < b.width - 1; x++) {
        const g = b.ground(x, y);
        const free = !this.#taken.has(this.#key(x, y)) && !b.items.some((i) => i.x === x && i.y === y);
        if (g === 'corridor' && free && b.at(x, y).made === 'built') corridors.push({ x, y });
        if (g === 'floor' && free && !this.#reserved.has(this.#key(x, y))) floors.push({ x, y });
        if (g === 'wall' && SIDES.some(([dx, dy]) => b.ground(x + dx, y + dy) === 'corridor')) walls.push({ x, y });
      }
    }
    for (const p of b.random.shuffle(walls).slice(0, between(b.random, TUNING.wallBanners))) this.#onWallFacing('wall-banner', p.x, p.y, 'corridor');
    for (const p of b.random.shuffle(corridors).slice(0, between(b.random, TUNING.pressurePlates))) this.#put('pressure-plate', p.x, p.y, false);
    // Mushrooms growing through the stone: on floor beside a wall.
    const byWalls = floors.filter((p) => SIDES.some(([dx, dy]) => b.ground(p.x + dx, p.y + dy) === 'wall'));
    for (const p of b.random.shuffle(byWalls).slice(0, between(b.random, TUNING.castleMushrooms))) this.#put('castle-mushroom', p.x, p.y, false, b.random.int(0, 3));
  }

  #near(x: number, y: number, ground: Ground, distance: number): boolean {
    for (let dy = -distance; dy <= distance; dy++) for (let dx = -distance; dx <= distance; dx++) if (this.#b.ground(x + dx, y + dy) === ground) return true;
    return false;
  }

  #onWallFacing(id: string, x: number, y: number, toward: Ground): boolean {
    const b = this.#b;
    for (const [dx, dy, turn] of [
      [0, 1, 0],
      [-1, 0, 1],
      [0, -1, 2],
      [1, 0, 3],
    ] as const) {
      if (b.ground(x + dx, y + dy) === toward) return this.#put(id, x, y, false, turn);
    }
    return false;
  }

  /** Age and neglect: rubble on room floors, never cutting anything off. */
  damage(): void {
    const b = this.#b;
    const r = b.random;
    for (let n = between(r, TUNING.rubble), tries = 0; n > 0 && tries < 400; tries++) {
      const room = r.pick(this.rooms);
      if (!room) break;
      const x = room.inner.x + r.int(0, room.inner.width - 1);
      const y = room.inner.y + r.int(0, room.inner.height - 1);
      if (b.ground(x, y) !== 'floor' || this.#taken.has(this.#key(x, y)) || this.#reserved.has(this.#key(x, y))) continue;
      if (b.items.some((i) => i.x === x && i.y === y)) continue;
      if (!SIDES.every(([dx, dy]) => !DOORLIKE.has(b.ground(x + dx, y + dy)))) continue;
      if (cutsOff(b, x, y)) continue;
      b.set(x, y, 'rubble', 'built');
      this.#taken.add(this.#key(x, y));
      n--;
    }
  }

  /** Light the squares each torch, brazier and glowing mushroom can see. */
  lightUp(): void {
    const b = this.#b;
    for (const f of b.features) {
      const radius = LIGHTS[f.id];
      if (radius === undefined) continue;
      // A light on a wall shines from the square it faces.
      const turn = f.turn ?? 0;
      const from = b.ground(f.x, f.y) === 'wall' ? { x: f.x + ([0, -1, 0, 1][turn] ?? 0), y: f.y + ([1, 0, -1, 0][turn] ?? 0) } : { x: f.x, y: f.y };
      b.light(f.x, f.y, true);
      const reach = Math.ceil(radius);
      for (let y = from.y - reach; y <= from.y + reach; y++) {
        for (let x = from.x - reach; x <= from.x + reach; x++) {
          if (Math.hypot(x - from.x, y - from.y) > radius || b.ground(x, y) === 'rock') continue;
          if (this.#clearSight(from, { x, y })) b.light(x, y, true);
        }
      }
    }
  }

  /** Whether nothing solid stands on the straight line between two squares (the end may be a wall). */
  #clearSight(a: Point, c: Point): boolean {
    const b = this.#b;
    const steps = Math.max(Math.abs(c.x - a.x), Math.abs(c.y - a.y));
    for (let i = 1; i < steps; i++) {
      const x = Math.round(a.x + ((c.x - a.x) * i) / steps);
      const y = Math.round(a.y + ((c.y - a.y) * i) / steps);
      const g = b.ground(x, y);
      if (g === 'wall' || g === 'rock' || g === 'door' || g === 'secretDoor' || g === 'pillar') return false;
    }
    return true;
  }

  /** The share of walkable squares that are lit. */
  litShare(): number {
    const open = this.#b.walkable();
    return open.length > 0 ? open.filter((p) => this.#b.at(p.x, p.y).lit).length / open.length : 0;
  }
}
