import TUNING from '../../../data/levels/defences.json';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between, centreOf, isWalkable, type Ground, type LevelId, type Rect } from '../level';
import { bore, cutsOff, edgeBuilt, passageShare, route, solid, type RouteOptions } from './twistingCaves/network';

/**
 * The Defences, levels 12 and 13: a castle built by the temple builders and
 * held by dwarves gone bad. All built grey stone.
 *
 * A moat of deep water rings the curtain wall. One drawbridge crosses it on
 * the west to the gatehouse: a two-wide gate passage with a portcullis at
 * each end, between two guardrooms with arrow slits. A tower stands at each
 * corner of the wall, round or square, out in the moat. Inside, the gate
 * opens on a courtyard with a well, and two-wide main corridors lead on to
 * the great hall, with its banners and the dais at its far end, and to the
 * barracks, the armoury full of weapon racks, guardrooms and the rest.
 * One-wide side passages loop round and end blind. Outside the moat, dug
 * approach tunnels wind through the rock to the drawbridge, with blocks of
 * plain rock kept beside them for artifact rooms.
 *
 * The dungeons, sealed off behind a third portcullis at the end of a narrow
 * walled passage: a short corridor between two rows of small cells, each
 * shut by a cell door, the gaoler's room, and the torture chamber at the
 * corridor's end. A lever on the wall beside each portcullis works it.
 *
 * Dark, except where the dwarves keep torches lit. Fine stonework, damaged
 * by age: rubble here and there.
 *
 * Variants: castle with a moat, the plain castle; fort with barracks, a
 * parade ground instead of a courtyard and more barracks; pillar hall,
 * whose great hall has two rows of pillars and the dwarf king's statue; and
 * the dwarves' mushroom cellars, with cellars, a tavern and a market.
 */

interface VariantTuning {
  readonly hall: string;
  readonly yard: string;
  readonly rooms: readonly string[];
}

const VARIANTS = TUNING.variants as Readonly<Record<string, VariantTuning>>;
const SIZES = TUNING.roomSizes as unknown as Readonly<Record<string, readonly (readonly number[])[]>>;

/** A built room: its kind, the floor inside its walls, and for a tower its own floor squares. */
interface Room {
  readonly kind: string;
  readonly inner: Rect;
  readonly squares?: readonly Point[];
  readonly round?: boolean;
  /** For a sealed block such as the prison: the only squares a corridor may join it at. */
  readonly entry?: readonly Point[];
}

/**
 * The prison block, laid out in its own frame: u runs along the corridor from
 * the portcullis, v across it. `at` turns a local square into the level's.
 */
interface Prison {
  readonly at: (u: number, v: number) => Point;
  /** A local direction in the level's frame. */
  readonly way: (du: number, dv: number) => readonly [number, number];
  readonly cells: number;
  readonly depth: number;
  /** The last square of the corridor; the torture chamber's door is one beyond. */
  readonly length: number;
  readonly tortureWidth: number;
  /** Half the torture chamber's height, past the corridor's row. */
  readonly tortureHalf: number;
  readonly stub: number;
}

type Side = 'top' | 'bottom' | 'left' | 'right';

export const generator: BiomeGenerator = {
  biome: 'defences',
  variants: ['castle with a moat', 'fort with barracks', 'pillar hall', 'mushroom cellars'],
  build(level: LevelId, variant: string, seed: number): LevelBuilder {
    const depth = typeof level === 'number' ? level : 12;
    const levels = biomeFor(depth).levels;
    const tuning = VARIANTS[variant] ?? VARIANTS['castle with a moat'];
    if (!tuning) throw new Error('The Defences have no variants');
    const width = Math.round(along(TUNING.width, depth, levels));
    const height = Math.round(along(TUNING.height, depth, levels));
    const b = new LevelBuilder(width, height, seed);
    const fort = new Fort(b);

    fort.moatAndWalls();
    fort.towers();
    fort.gatehouse();
    fort.approach();
    fort.placeYard(tuning.yard);
    fort.placeHall(tuning.hall);
    fort.placePrison();
    fort.placeRooms(tuning.rooms);
    fort.joinRooms();
    fort.mendDoorRuns();
    fort.joinUp();
    edgeBuilt(b);
    b.connect({ made: 'built' });
    const share = passageShare(b);
    // Furnish before the stairs go in, from the foot of the drawbridge: every piece is checked to leave the whole castle in reach.
    b.start = fort.front;
    fort.furnish();
    fort.atmosphere();
    fort.damage();
    fort.stairs();
    fort.lightUp();

    const kinds = fort.rooms.filter((r) => !['tower', 'hall', 'courtyard', 'parade', 'prison'].includes(r.kind)).map((r) => r.kind);
    const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
    const round = fort.rooms.filter((r) => r.kind === 'tower' && r.round).length;
    const towers = round === 4 ? 'four round towers' : round === 0 ? 'four square towers' : `${plural(round, 'round tower')} and ${plural(4 - round, 'square tower')}`;
    const yard = fort.yard?.kind === 'parade' ? 'a parade ground under banners' : 'a courtyard with a well';
    const hall = fort.hall ? (fort.hall.kind === 'pillar hall' ? "the great hall, pillared, with the dwarf king's statue and his high seat on a dais" : 'the great hall, hung with banners, with a high seat on a dais at its far end') : '';
    b.notes.push(
      `The Defences, ${variant}: a castle of grey stone. A moat of deep water rings its curtain wall, with ${towers} standing out in it at the corners. The moat cannot be waded: the drawbridge is the only way over.`,
      `The drawbridge leads to the gatehouse: a portcullis at each end of a two-wide gate passage, with a guardroom either side behind arrow slits. A lever on the wall beside each portcullis works it. The gate opens on ${yard}${hall ? `, and two-wide corridors lead on to ${hall}` : ''}.`,
      `Rooms: ${roomList(kinds)}. One-wide side passages loop round and end blind. About ${Math.round(share * 100)}% of the ground is passage. Dug approach tunnels wind through the rock outside the moat.${fort.sallyPort ? ' A secret sally port in a tower leads back out to them.' : ''}`,
      ...(fort.cellCount > 0
        ? [
            `The dungeons: a narrow passage leads to a third portcullis, with its lever beside it. Behind it a short corridor runs between ${fort.cellCount} small cells, each shut by a barred cell door, most with a barred window to look in first. Straw, a slop bucket, chains on the wall; some hold bones or a skeleton in shackles. The gaoler's room keeps the keys. At the corridor's end is the torture chamber: the rack, the stocks, a hanging cage, an iron chair, a table of tools and a brazier with irons in it.`,
          ]
        : []),
      `Outside the castle, ${plural(fort.pockets, 'block')} of plain rock 5 squares across ${fort.pockets === 1 ? 'is' : 'are'} kept beside the tunnels for ${fort.pockets === 1 ? 'an artifact room' : 'artifact rooms'}.`,
      `Dark but for the dwarves' torches: about ${Math.round(fort.litShare() * 100)}% of the floor is lit.${fort.secretDoors > 0 ? ` ${plural(fort.secretDoors, 'secret door')}.` : ''}`,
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
    kitchen: ['a kitchen', 'kitchens'],
    chapel: ['a chapel', 'chapels'],
    shop: ["the dwarf dealer's shop", "dealers' shops"],
    tavern: ['a tavern', 'taverns'],
    cellar: ['a mushroom cellar', 'mushroom cellars'],
    market: ['a market', 'markets'],
    house: ["a dwarf's house", "dwarves' houses"],
    guardroom: ['a guardroom', 'guardrooms'],
    'gate guardroom': ['a gate guardroom', 'gate guardrooms'],
    store: ['a storeroom', 'storerooms'],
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
  'brazier-irons': TUNING.brazierRadius,
};

/** The turn that sets a model's front (and a wall piece's face) towards a neighbouring square. */
function turnFacing(dx: number, dy: number): number {
  if (dy > 0) return 0;
  if (dx > 0) return 1;
  if (dy < 0) return 2;
  return 3;
}

class Fort {
  readonly #b: LevelBuilder;
  /** The curtain wall: its west, east, north and south lines. */
  #x0 = 0;
  #x1 = 0;
  #y0 = 0;
  #y1 = 0;
  /** The dungeons, once placed. */
  #prison: Prison | null = null;
  /** The upper of the gate's two rows. */
  #gy = 0;
  /** The rooms inside the walls: towers, the courtyard, the hall, then the rest. */
  readonly rooms: Room[] = [];
  /** The two guardrooms of the gatehouse. */
  readonly #guardrooms: Room[] = [];
  yard: Room | null = null;
  hall: Room | null = null;
  /** Squares kept clear of furniture: in front of doors and along the gate. */
  readonly #reserved = new Set<number>();
  /** Squares something already stands on. */
  readonly #taken = new Set<number>();
  /** Every door, gate and bridge square of the gatehouse. */
  readonly #gate: Point[] = [];
  secretDoors = 0;
  sallyPort = false;
  /** How many blocks of rock are kept for artifact rooms outside the castle. */
  pockets = 0;

  constructor(b: LevelBuilder) {
    this.#b = b;
  }

  #key(x: number, y: number): number {
    return y * this.#b.width + x;
  }

  /** How many cells the prison holds, or 0 if it did not fit. */
  get cellCount(): number {
    return this.#prison ? 2 * this.#prison.cells + 1 : 0;
  }

  /** The road at the foot of the drawbridge. */
  get front(): Point {
    return { x: this.#x0 - TUNING.moatWidth - 1, y: this.#gy };
  }

  /** Whether a square is inside the curtain wall. */
  #inWard(x: number, y: number): boolean {
    return x > this.#x0 && x < this.#x1 && y > this.#y0 && y < this.#y1;
  }

  /**
   * The curtain wall, a line of built wall, and the moat of deep water round
   * it, moatWidth squares wide. Rock lies beyond the moat.
   */
  moatAndWalls(): void {
    const b = this.#b;
    const m = TUNING.moatWidth;
    this.#x0 = between(b.random, TUNING.outside.width) + m + 1;
    this.#x1 = b.width - m - 3;
    this.#y0 = m + 2;
    this.#y1 = b.height - m - 3 - between(b.random, TUNING.outside.south);
    for (let y = this.#y0 - m; y <= this.#y1 + m; y++) {
      for (let x = this.#x0 - m; x <= this.#x1 + m; x++) {
        const out = Math.max(this.#x0 - x, x - this.#x1, this.#y0 - y, y - this.#y1);
        if (out === 0) b.set(x, y, 'wall', 'built', false);
        else if (out > 0) b.set(x, y, 'deepWater', 'built', false);
      }
    }
  }

  /**
   * A tower at each corner of the curtain wall, round or square, standing
   * out into the moat. Each is a room of its own.
   */
  towers(): void {
    const b = this.#b;
    const r = TUNING.towerRadius;
    const corners = [
      { x: this.#x0 + 1, y: this.#y0 + 1 },
      { x: this.#x1 - 1, y: this.#y0 + 1 },
      { x: this.#x0 + 1, y: this.#y1 - 1 },
      { x: this.#x1 - 1, y: this.#y1 - 1 },
    ];
    for (const c of corners) {
      const round = b.random.chance(TUNING.roundTowerChance);
      const reach = Math.ceil(r) + 1;
      const squares: Point[] = [];
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const d = round ? Math.hypot(dx, dy) : Math.max(Math.abs(dx), Math.abs(dy));
          const floor = round ? d <= r : d <= Math.floor(r);
          const wall = round ? d <= r + 1.2 : d <= Math.floor(r) + 1;
          if (floor) {
            b.set(c.x + dx, c.y + dy, 'floor', 'built', false);
            squares.push({ x: c.x + dx, y: c.y + dy });
          } else if (wall) b.set(c.x + dx, c.y + dy, 'wall', 'built', false);
        }
      }
      const f = Math.floor(r);
      this.rooms.push({ kind: 'tower', inner: { x: c.x - f, y: c.y - f, width: 2 * f + 1, height: 2 * f + 1 }, squares, round });
    }
  }

  /**
   * The gatehouse in the middle of the west wall: a drawbridge over the
   * moat, a portcullis in the curtain wall, a two-wide gate passage and a
   * second portcullis, with a guardroom either side of the passage.
   */
  gatehouse(): void {
    const b = this.#b;
    const m = TUNING.moatWidth;
    const x0 = this.#x0;
    const gy = Math.floor((this.#y0 + this.#y1) / 2) + b.random.int(-2, 1);
    this.#gy = gy;
    const depth = TUNING.gatePassage;
    for (const y of [gy, gy + 1]) {
      for (let x = x0 - m; x < x0; x++) b.set(x, y, 'bridge', 'built', false);
      b.set(x0, y, 'portcullis', 'built', false);
      for (let x = x0 + 1; x <= x0 + depth; x++) b.set(x, y, 'corridor', 'built', false);
      b.set(x0 + depth + 1, y, 'portcullis', 'built', false);
      // The road out from the drawbridge into the rock.
      b.set(x0 - m - 1, y, 'corridor', 'dug', false);
      for (let x = x0 - m - 1; x <= x0 + depth + 2; x++) this.#reserve(x, y);
      this.#gate.push({ x: x0, y }, { x: x0 + depth + 1, y });
    }
    // The drawbridge, and the arches over both gates.
    this.#put('drawbridge', x0 - m, gy, false, 1);
    this.#put('drawbridge', x0 - m, gy + 1, false, 1);
    if (m > 1) {
      this.#put('drawbridge', x0 - 1, gy, false, 1);
      this.#put('drawbridge', x0 - 1, gy + 1, false, 1);
    }
    this.#put('gatehouse-arch', x0, gy, false, 1);
    this.#put('gatehouse-arch', x0 + depth + 1, gy, false, 1);
    // A guardroom either side of the passage, its walls those of the passage.
    for (const [top, doorY] of [
      [gy - 4, gy - 1],
      [gy + 3, gy + 2],
    ] as const) {
      const inner = { x: x0 + 1, y: top, width: depth, height: 3 };
      b.room(inner, false, 'built');
      const doorX = x0 + 1 + Math.floor(depth / 2);
      b.set(doorX, doorY, 'door', 'built');
      this.#reserve(doorX, doorY + (doorY < gy ? -1 : 1));
      this.#guardrooms.push({ kind: 'gate guardroom', inner });
    }
    // The passage walls run on to the inner gate.
    for (let x = x0; x <= x0 + depth + 1; x++) {
      if (b.ground(x, gy - 1) === 'rock') b.set(x, gy - 1, 'wall', 'built', false);
      if (b.ground(x, gy + 2) === 'rock') b.set(x, gy + 2, 'wall', 'built', false);
    }
    // A lever on the wall beside each portcullis, in plain sight of the gate passage.
    this.#put('wall-lever-up', x0 + 1, gy - 1, false, turnFacing(0, 1));
    this.#put('wall-lever-up', x0 + depth, gy + 2, false, turnFacing(0, -1));
    // Put back the curtain wall the guardrooms' walls replaced.
    for (let y = this.#y0; y <= this.#y1; y++) if (b.ground(x0, y) === 'rock') b.set(x0, y, 'wall', 'built', false);
  }

  #reserve(x: number, y: number): void {
    this.#reserved.add(this.#key(x, y));
  }

  /** Whether a room's walls fit: inside the curtain wall (or on it), on whole rock, clear of other rooms. */
  #fits(walls: Rect, gap: number = TUNING.roomGap): boolean {
    const b = this.#b;
    if (walls.x < this.#x0 || walls.y < this.#y0 || walls.x + walls.width - 1 > this.#x1 || walls.y + walls.height - 1 > this.#y1) return false;
    for (let y = walls.y - gap; y < walls.y + walls.height + gap; y++) {
      for (let x = walls.x - gap; x < walls.x + walls.width + gap; x++) {
        const ring = Math.max(walls.x - x, x - (walls.x + walls.width - 1), walls.y - y, y - (walls.y + walls.height - 1));
        const g = b.ground(x, y);
        const curtain = x === this.#x0 || x === this.#x1 || y === this.#y0 || y === this.#y1 || !this.#inWard(x, y);
        // Its floor on rock; its walls on rock or the curtain wall; rock between it and other rooms, room for a corridor.
        if (ring < 0 && g !== 'rock') return false;
        if (ring === 0 && g !== 'rock' && !(curtain && g === 'wall')) return false;
        if (ring > 0 && g !== 'rock' && !curtain) return false;
      }
    }
    return true;
  }

  /**
   * A quick first test of where a room may go, for searching many places:
   * false if anything but rock lies strictly inside the curtain wall within
   * the room's walls or its gap. What passes still needs #fits.
   */
  #quickFits(): (walls: Rect, gap: number) => boolean {
    const b = this.#b;
    const w = b.width + 1;
    const sums = new Int32Array(w * (b.height + 1));
    for (let y = 0; y < b.height; y++) {
      let row = 0;
      for (let x = 0; x < b.width; x++) {
        if (b.ground(x, y) !== 'rock' && this.#inWard(x, y)) row++;
        sums[(y + 1) * w + x + 1] = (sums[y * w + x + 1] ?? 0) + row;
      }
    }
    const at = (x: number, y: number): number => sums[Math.max(0, Math.min(b.height, y)) * w + Math.max(0, Math.min(b.width, x))] ?? 0;
    return (walls, gap) => {
      const x0 = walls.x - gap;
      const y0 = walls.y - gap;
      const x1 = walls.x + walls.width + gap;
      const y1 = walls.y + walls.height + gap;
      return at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0) === 0;
    };
  }

  /** The courtyard (or the parade ground) just inside the gate, with the gate passage opening into it. */
  placeYard(kind: string): void {
    const b = this.#b;
    const size = kind === 'parade' ? TUNING.parade : TUNING.courtyard;
    const x = this.#x0 + TUNING.gatePassage + 4;
    for (let shrink = 0; shrink < 4; shrink++) {
      const w = Math.max(5, between(b.random, size.width) - shrink);
      const h = Math.max(4, between(b.random, size.height) - shrink);
      for (let tries = 0; tries < 10; tries++) {
        const y = this.#gy + 1 - b.random.int(1, h - 1);
        const inner = { x, y, width: w, height: h };
        if (y > this.#gy || y + h - 1 < this.#gy + 1) continue;
        if (!this.#fits({ x: x - 1, y: y - 1, width: w + 2, height: h + 2 }, 1)) continue;
        b.room(inner, false, 'built');
        // The gate passage runs straight in: an open arch two wide.
        for (const gy of [this.#gy, this.#gy + 1]) {
          b.set(x - 2, gy, 'corridor', 'built', false);
          b.set(x - 1, gy, 'corridor', 'built', false);
          this.#reserve(x, gy);
        }
        this.yard = { kind, inner };
        this.rooms.push(this.yard);
        return;
      }
    }
  }

  /** The great hall, towards the east, as far from the gate as it fits. */
  placeHall(kind: string): void {
    const b = this.#b;
    if (!kind) return;
    const size = TUNING.hall;
    for (let shrink = 0; shrink < 4; shrink++) {
      const w = Math.max(7, between(b.random, size.width) - shrink);
      const h = Math.max(5, between(b.random, size.height) - (shrink > 1 ? 1 : 0));
      const fits: Rect[] = [];
      for (let y = this.#y0 + 3; y <= this.#y1 - h - 3; y++) {
        for (let x = this.#x1 - w - 10; x <= this.#x1 - w - 3; x++) {
          const inner = { x, y, width: w, height: h };
          if (this.#fits({ x: x - 1, y: y - 1, width: w + 2, height: h + 2 })) fits.push(inner);
        }
      }
      if (fits.length === 0) continue;
      const inner = b.random.pick(fits);
      b.room(inner, false, 'built');
      this.hall = { kind, inner };
      this.rooms.push(this.hall);
      if (kind === 'pillar hall') this.#pillars(inner);
      return;
    }
  }

  /** Two rows of pillars down the pillar hall, each with all its neighbours open. */
  #pillars(inner: Rect): void {
    const b = this.#b;
    for (const y of [inner.y + 1, inner.y + inner.height - 2]) {
      for (let x = inner.x + 2; x <= inner.x + inner.width - 4; x += TUNING.pillarPitch) {
        b.set(x, y, 'pillar', 'built');
        this.#taken.add(this.#key(x, y));
      }
    }
  }

  /**
   * The dungeons: a prison block sealed off from the rest of the castle. A
   * narrow walled passage leads to a portcullis; behind it a short corridor
   * runs between two rows of small cells, each shut by a cell door. The
   * gaoler's room takes the place of the last cell on one side, and at the
   * corridor's end a door opens on the torture chamber. Placed as far from
   * the gate as it fits, turned whichever way suits.
   */
  placePrison(): void {
    const b = this.#b;
    const P = TUNING.prison;
    const wanted = between(b.random, P.cells);
    const deep = between(b.random, P.cellDepth);
    const tw = between(b.random, P.tortureWidth);
    const stub = between(b.random, P.stub);
    const cw = P.cellWidth;
    const gate = { x: this.#x0, y: this.#gy };
    for (const [n, cd] of [
      [wanted, deep],
      [wanted, 2],
      [2, 2],
    ] as const) {
      const length = (cw + 1) * n + 4;
      const far = length + 2 + tw;
      const half = cd + 2;
      const tortureHalf = Math.min(cd + 1, 3);
      let best: { at: (u: number, v: number) => Point; way: (du: number, dv: number) => readonly [number, number]; rect: Rect; score: number } | null = null;
      const quick = this.#quickFits();
      for (let o = 0; o < 4; o++) {
        const way = (du: number, dv: number): readonly [number, number] => (o === 0 ? [du, dv] : o === 1 ? [-dv, du] : o === 2 ? [-du, -dv] : [dv, -du]);
        for (let oy = this.#y0 + 1; oy < this.#y1; oy++) {
          for (let ox = this.#x0 + 1; ox < this.#x1; ox++) {
            const at = (u: number, v: number): Point => {
              const [dx, dy] = way(u, v);
              return { x: ox + dx, y: oy + dy };
            };
            const a = at(-stub, -half);
            const c = at(far, half);
            const rect = { x: Math.min(a.x, c.x), y: Math.min(a.y, c.y), width: Math.abs(a.x - c.x) + 1, height: Math.abs(a.y - c.y) + 1 };
            if (rect.x <= this.#x0 || rect.y <= this.#y0 || rect.x + rect.width > this.#x1 || rect.y + rect.height > this.#y1) continue;
            // The way in must open on rock inside the ward, clear of the curtain wall.
            const out = [at(-stub - 1, 0), at(-stub - 2, 0)];
            if (!out.every((q) => this.#inWard(q.x, q.y) && b.ground(q.x, q.y) === 'rock')) continue;
            if (!quick(rect, TUNING.roomGap) || !this.#fits(rect)) continue;
            const centre = at(far / 2, 0);
            const score = Math.abs(centre.x - gate.x) + Math.abs(centre.y - gate.y) + b.random.next() * 8;
            if (!best || score > best.score) best = { at, way, rect, score };
          }
        }
      }
      if (!best) continue;
      const { at, way, rect } = best;
      const put = (u: number, v: number, ground: Ground): void => {
        const q = at(u, v);
        b.set(q.x, q.y, ground, 'built', false);
      };
      // Solid masonry first, then the spaces cut out of it.
      for (let u = 0; u <= far; u++) for (let v = -half; v <= half; v++) put(u, v, 'wall');
      for (let u = -stub; u < 0; u++) {
        put(u, -1, 'wall');
        put(u, 1, 'wall');
        put(u, 0, 'corridor');
      }
      put(0, 0, 'portcullis');
      for (let u = 1; u <= length; u++) put(u, 0, 'corridor');
      for (const side of [-1, 1]) {
        const count = side < 0 ? n : n + 1;
        for (let i = 0; i < count; i++) {
          const u0 = 1 + (cw + 1) * i;
          for (let du = 0; du < cw; du++) for (let dv = 2; dv <= cd + 1; dv++) put(u0 + du, side * dv, 'floor');
          put(u0 + this.#cellDoor(i, side), side, 'door');
        }
      }
      // The gaoler's room, in place of the last cell on the north side.
      const g0 = 1 + (cw + 1) * n;
      for (let u = g0; u <= length; u++) for (let dv = 2; dv <= cd + 1; dv++) put(u, -dv, 'floor');
      put(g0 + 1, -1, 'door');
      // The torture chamber across the corridor's end.
      for (let u = length + 2; u <= length + 1 + tw; u++) for (let v = -tortureHalf; v <= tortureHalf; v++) put(u, v, 'floor');
      put(length + 1, 0, 'door');
      for (let u = -stub; u <= length + 2; u++) {
        const q = at(u, 0);
        this.#reserve(q.x, q.y);
      }
      this.#prison = { at, way, cells: n, depth: cd, length, tortureWidth: tw, tortureHalf, stub };
      this.rooms.push({ kind: 'prison', inner: { x: rect.x + 1, y: rect.y + 1, width: rect.width - 2, height: rect.height - 2 }, entry: [at(-stub, 0)] });
      return;
    }
  }

  /** Which of a cell's two front squares holds its door: they alternate along the row. */
  #cellDoor(i: number, side: number): number {
    return (i + (side > 0 ? 1 : 0)) % 2;
  }

  /**
   * Each room of the variant's list, packed in where it fits: of all the
   * places it fits, one of those snuggest against the walls and rooms
   * already there, a square of rock apart, so a passage can run between.
   * A room that will not fit is left out.
   */
  placeRooms(kinds: readonly string[]): void {
    const b = this.#b;
    const fillers = Array.from({ length: Math.max(0, TUNING.maxRooms - kinds.length) }, () => b.random.pick(TUNING.fillers));
    let placed = 0;
    for (const [index, kind] of [...kinds, ...fillers].entries()) {
      // Fillers squeeze in closer, with room for a one-wide side passage between.
      const gap = index < kinds.length ? TUNING.roomGap : TUNING.fillerGap;
      if (placed >= TUNING.maxRooms) break;
      const [ws = [4, 5], hs = [3, 3]] = SIZES[kind] ?? [];
      for (let shrink = 0; shrink < 3; shrink++) {
        const w = Math.max(3, between(b.random, ws) - shrink);
        const h = Math.max(3, between(b.random, hs) - (shrink > 1 ? 1 : 0));
        const fits: { walls: Rect; score: number }[] = [];
        const quick = this.#quickFits();
        const open: Rect[] = [];
        for (let y = this.#y0; y <= this.#y1 - h - 1; y++) {
          for (let x = this.#x0; x <= this.#x1 - w - 1; x++) {
            const walls = { x, y, width: w + 2, height: h + 2 };
            if (quick(walls, gap)) open.push(walls);
          }
        }
        // Weigh up a sample of the places, for speed.
        for (const walls of b.random.shuffle(open).slice(0, TUNING.roomSamples)) {
          if (this.#fits(walls, gap)) fits.push({ walls, score: this.#snug(walls) + b.random.next() * 4 });
        }
        if (fits.length === 0) continue;
        fits.sort((p, q) => q.score - p.score);
        const choice = b.random.pick(fits.slice(0, 5));
        const inner = { x: choice.walls.x + 1, y: choice.walls.y + 1, width: w, height: h };
        b.room(inner, false, 'built');
        this.rooms.push({ kind, inner });
        placed++;
        break;
      }
    }
  }

  /** How snugly a room's walls would sit: against the curtain wall, one square of rock from other rooms. */
  #snug(walls: Rect): number {
    const b = this.#b;
    let score = 0;
    for (let y = walls.y - 2; y < walls.y + walls.height + 2; y++) {
      for (let x = walls.x - 2; x < walls.x + walls.width + 2; x++) {
        const ring = Math.max(walls.x - x, x - (walls.x + walls.width - 1), walls.y - y, y - (walls.y + walls.height - 1));
        const g = b.ground(x, y);
        if (ring === 0 && g === 'wall') score += 1.5;
        else if (ring === 2 && g === 'wall') score += 1;
      }
    }
    return score;
  }

  /** A room's floor and the doors already in its walls: where a corridor to it may start or end. */
  #region(room: Room): Point[] {
    const b = this.#b;
    if (room.entry) return [...room.entry];
    const squares: Point[] = [...(room.squares ?? [])];
    const { inner } = room;
    if (!room.squares) {
      for (let y = inner.y - 1; y <= inner.y + inner.height; y++) {
        for (let x = inner.x - 1; x <= inner.x + inner.width; x++) {
          const g = b.ground(x, y);
          if (g === 'floor' || g === 'door' || g === 'secretDoor') squares.push({ x, y });
        }
      }
    }
    return squares;
  }

  /** The wall squares a corridor may break through into a room: inside the curtain wall, between floor and rock, not corners. */
  #doorable(room: Room): number[] {
    const b = this.#b;
    const keys: number[] = [];
    if (room.entry) return keys;
    const { inner } = room;
    const near = room.squares ? 4 : 1;
    for (let y = inner.y - near; y < inner.y + inner.height + near; y++) {
      for (let x = inner.x - near; x < inner.x + inner.width + near; x++) {
        if (b.ground(x, y) !== 'wall' || !this.#inWard(x, y)) continue;
        // A straight wall: floor of this room on one side, rock on the other.
        const across = (dx: number, dy: number): boolean => b.ground(x + dx, y + dy) === 'floor' && b.ground(x - dx, y - dy) === 'rock';
        if (!(across(1, 0) || across(-1, 0) || across(0, 1) || across(0, -1))) continue;
        if (room.squares ? !room.squares.some((p) => Math.abs(p.x - x) + Math.abs(p.y - y) === 1) : x !== inner.x - 1 && x !== inner.x + inner.width && y !== inner.y - 1 && y !== inner.y + inner.height) continue;
        keys.push(this.#key(x, y));
      }
    }
    return keys;
  }

  /**
   * Join the rooms. The main ways, a tree from the courtyard out to every
   * room and tower, are two wide. Side passages one wide close a few loops,
   * some through a secret door, and blind passages end in the rock.
   */
  joinRooms(): void {
    const b = this.#b;
    const c = TUNING.corridors;
    const inside = (x: number, y: number): boolean => this.#inWard(x, y);
    const base: RouteOptions = { made: 'built', turnCost: c.turnCost, spacing: 1, crowdCost: 30, margin: 2, allowed: inside };
    const rooms = this.rooms;
    const centres = rooms.map((r) => centreOf(r.inner));
    const count = rooms.length;
    const pairs: { i: number; j: number; weight: number }[] = [];
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const p = centres[i];
        const q = centres[j];
        if (!p || !q) continue;
        pairs.push({ i, j, weight: (Math.abs(p.x - q.x) + Math.abs(p.y - q.y)) * (0.7 + b.random.next() * 0.6) });
      }
    }
    pairs.sort((p, q) => p.weight - q.weight);
    const parent = Array.from({ length: count }, (_, i) => i);
    const root = (i: number): number => {
      while (parent[i] !== i) i = parent[i] ?? i;
      return i;
    };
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
    const regionOf = (i: number): Point[] => this.#region(rooms[i] ?? { kind: '', inner: { x: 0, y: 0, width: 0, height: 0 } });
    const doorableOf = (i: number): number[] => this.#doorable(rooms[i] ?? { kind: '', inner: { x: 0, y: 0, width: 0, height: 0 } });
    // The main ways first, the longest last, so the short ones get the straight runs.
    for (const [i, j] of tree) {
      const doorable = new Set([...doorableOf(i), ...doorableOf(j)]);
      const options = { ...base, doorable };
      // The strict tries search only the ground round the two rooms, so a try that fails gives up quickly.
      const strict = { ...options, crowdCost: Infinity, allowed: this.#around(rooms[i], rooms[j]) };
      const cut = route(b, regionOf(i), regionOf(j), { ...strict, spacing: 2 }) ?? route(b, regionOf(i), regionOf(j), strict) ?? route(b, regionOf(i), regionOf(j), options);
      if (cut) this.#widen(cut, doorable); else ((globalThis as any).FAIL ??= []).push([rooms[i]?.kind, rooms[i]?.inner, rooms[j]?.kind, rooms[j]?.inner, doorableOf(i).length, doorableOf(j).length]);
    }
    // Side passages: one wide, closing loops between rooms that are not yet joined directly.
    const shop = rooms.findIndex((r) => r.kind === 'shop');
    const loops = b.random.shuffle(spare.filter(([i, j]) => i !== shop && j !== shop).slice(0, 14)).slice(0, between(b.random, c.loops));
    for (const [i, j] of loops) {
      const secret = b.random.chance(c.secretDoorChance);
      const cut = route(b, regionOf(i), regionOf(j), { ...base, crowdCost: Infinity, allowed: this.#around(rooms[i], rooms[j]), doorable: new Set([...doorableOf(i), ...doorableOf(j)]), door: secret ? 'secretDoor' : 'door' });
      if (cut && secret) this.secretDoors += cut.filter((p) => b.ground(p.x, p.y) === 'secretDoor').length;
    }
    // Blind passages off the corridors: a good place for something left behind.
    const corridors = b.walkable().filter((p) => b.ground(p.x, p.y) === 'corridor' && inside(p.x, p.y) && !this.#reserved.has(this.#key(p.x, p.y)));
    for (let n = between(b.random, c.deadEnds), tries = 0; n > 0 && tries < 60 && corridors.length > 0; tries++) {
      const cut = this.#blind(b.random.pick(corridors), between(b.random, c.deadEndLength));
      if (!cut) continue;
      n--;
      const end = cut[cut.length - 1];
      if (end && b.random.chance(0.6)) b.items.push({ id: b.random.pick(['spear', 'shield', 'helmet', 'short-sword', 'potion', 'scroll']), x: end.x, y: end.y });
    }
  }

  /**
   * A blind passage one wide from a corridor square out into the rock: it
   * runs straight, perhaps turns once halfway, and stops. Every square it
   * cuts has rock on both sides and ahead, so it joins nothing else.
   * Returns its squares, or null if there is no room.
   */
  #blind(from: Point, length: number): Point[] | null {
    const b = this.#b;
    const rockAt = (x: number, y: number): boolean => b.ground(x, y) === 'rock' && this.#inWard(x, y);
    // Rock ahead of a step, and on both sides of it, and beyond.
    const clear = (x: number, y: number, dx: number, dy: number): boolean =>
      rockAt(x, y) && rockAt(x + dy, y + dx) && rockAt(x - dy, y - dx) && rockAt(x + dx, y + dy) && rockAt(x + dx + dy, y + dy + dx) && rockAt(x + dx - dy, y + dy - dx);
    for (const [dx, dy] of b.random.shuffle([...SIDES])) {
      const cut: Point[] = [];
      let x = from.x;
      let y = from.y;
      let hx = dx;
      let hy = dy;
      const bend = b.random.chance(0.5) ? Math.floor(length / 2) : -1;
      for (let step = 0; step < length; step++) {
        if (step === bend && step > 1) {
          // Turn left or right, if the rock allows.
          const turns: [number, number][] = b.random.shuffle([
            [hy, hx],
            [-hy, -hx],
          ]);
          const turn = turns.find(([tx, ty]) => clear(x + tx, y + ty, tx, ty));
          if (turn) [hx, hy] = turn;
        }
        if (!clear(x + hx, y + hy, hx, hy)) break;
        x += hx;
        y += hy;
        cut.push({ x, y });
      }
      if (cut.length < 3) continue;
      for (const p of cut) b.set(p.x, p.y, 'corridor', 'built', false);
      return cut;
    }
    return null;
  }

  /**
   * Where a corridor ran along a room's wall it can leave a row of doors.
   * Keep two side by side, a double door, and put the wall back over the
   * rest. Anything this cuts off is joined up again afterwards.
   */
  mendDoorRuns(): void {
    const b = this.#b;
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
    ] as const) {
      for (let y = 1; y < b.height - 1; y++) {
        for (let x = 1; x < b.width - 1; x++) {
          if (b.ground(x, y) !== 'door' || b.ground(x - dx, y - dy) === 'door') continue;
          let n = 0;
          while (b.ground(x + n * dx, y + n * dy) === 'door') n++;
          for (let i = 2; i < n; i++) b.set(x + i * dx, y + i * dy, 'wall', 'built');
        }
      }
    }
  }

  /**
   * Any part of the castle the corridors left cut off is joined to the rest
   * by a corridor through the rock, entering rooms by their doors. Only if
   * that fails does the level's own joining, which cuts through walls, have
   * anything left to do.
   */
  joinUp(): void {
    const b = this.#b;
    const inside = (x: number, y: number): boolean => this.#inWard(x, y);
    const doorable = new Set(this.rooms.flatMap((r) => this.#doorable(r)));
    for (let guard = 0; guard < 10; guard++) {
      const regions = b.regions();
      const [main, other] = regions;
      if (!main || !other) return;
      const cut = route(b, other, main, { made: 'built', turnCost: 2, spacing: 1, crowdCost: 3, margin: 2, allowed: inside, doorable });
      if (!cut) return;
    }
  }

  /** Squares inside the ward and within a few squares of the box round two rooms: where a corridor between them may run. */
  #around(p: Room | undefined, q: Room | undefined): (x: number, y: number) => boolean {
    const reach = TUNING.corridors.searchMargin;
    const rects = [p?.inner, q?.inner].filter((r): r is Rect => r !== undefined);
    const x0 = Math.min(...rects.map((r) => r.x)) - reach;
    const y0 = Math.min(...rects.map((r) => r.y)) - reach;
    const x1 = Math.max(...rects.map((r) => r.x + r.width)) + reach;
    const y1 = Math.max(...rects.map((r) => r.y + r.height)) + reach;
    return (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && this.#inWard(x, y);
  }

  /**
   * Make a corridor two wide: each square gets a partner on the same side,
   * below a run across and right of a run down, so it stays two wide round
   * its bends. Where the corridor meets a room, its door is doubled too.
   */
  #widen(path: readonly Point[], doorable: ReadonlySet<number>): void {
    const b = this.#b;
    const extra: Point[] = [];
    path.forEach((p, i) => {
      const prev = path[i - 1];
      const next = path[i + 1];
      const across = (prev && prev.y === p.y) || (next && next.y === p.y) || (!prev && !next);
      const down = (prev && prev.x === p.x) || (next && next.x === p.x);
      if (across) extra.push({ x: p.x, y: p.y + 1 });
      if (down) extra.push({ x: p.x + 1, y: p.y });
      if (across && down) extra.push({ x: p.x + 1, y: p.y + 1 });
    });
    for (const q of extra) {
      const g = b.ground(q.x, q.y);
      if (!this.#inWard(q.x, q.y)) continue;
      if (g === 'rock') b.set(q.x, q.y, 'corridor', 'built', false);
      else if (g === 'wall' && doorable.has(this.#key(q.x, q.y)) && path.some((p) => b.ground(p.x, p.y) === 'door' && Math.abs(p.x - q.x) + Math.abs(p.y - q.y) === 1)) b.set(q.x, q.y, 'door', 'built');
    }
  }

  /** The first rock row south of the moat that the approach tunnels may use. */
  get #southRow(): number {
    return this.#y1 + TUNING.moatWidth + 2;
  }

  /** Whether a square lies in the rock outside the moat, west or south, where the approach tunnels run. */
  #outside(x: number, y: number): boolean {
    return x <= this.#x0 - TUNING.moatWidth - 3 || y >= this.#southRow;
  }

  /**
   * Dug approach tunnels in the rock west and south of the moat: they leave
   * the drawbridge road, wind and fork between a few small dug chambers, and
   * some end blind. Perhaps one reaches a secret sally port in a tower. A few
   * blocks of plain rock are kept out of their way for artifact rooms.
   */
  approach(): void {
    const b = this.#b;
    const o = TUNING.outside;
    const limit = this.#x0 - TUNING.moatWidth - 3;
    // The blocks kept for artifact rooms, with a square of rock round each.
    const keep: Rect[] = [];
    const size = o.pocketSize;
    for (let tries = 0; keep.length < o.pockets && tries < 200; tries++) {
      const rect = { x: b.random.int(3, b.width - size - 4), y: b.random.int(3, b.height - size - 4), width: size, height: size };
      const corners = [
        [rect.x - 1, rect.y - 1],
        [rect.x + size, rect.y + size],
        [rect.x - 1, rect.y + size],
        [rect.x + size, rect.y - 1],
      ];
      if (!corners.every(([x = 0, y = 0]) => this.#outside(x, y))) continue;
      if (!solid(b, rect, 2) || keep.some((k) => Math.abs(k.x - rect.x) < size + 4 && Math.abs(k.y - rect.y) < size + 4)) continue;
      keep.push(rect);
    }
    const kept = (x: number, y: number): boolean => keep.some((k) => x >= k.x - 1 && x <= k.x + k.width && y >= k.y - 1 && y <= k.y + k.height);
    const allowed = (x: number, y: number): boolean => this.#outside(x, y) && !kept(x, y);
    const road: Point[] = [];
    for (const y of [this.#gy, this.#gy + 1]) {
      for (let x = limit + 1; x >= limit - 1; x--) {
        b.set(x, y, 'corridor', 'dug', false);
        road.push({ x, y });
      }
    }
    const places: Point[][] = [road];
    const wanted = between(b.random, o.chambers);
    // A chamber or two dug first, one of them south of the moat, for the tunnels to make for. The rest open off blind tunnel ends later.
    for (let tries = 0; places.length <= o.firstChambers && tries < 300; tries++) {
      const w = between(b.random, o.chamberWidth);
      const h = between(b.random, o.chamberHeight);
      // The first in the rock south of the moat, if there is a band of it wide enough; then one north of the road and one south of it, far from it.
      const south = places.length === 1 && this.#southRow + h + 2 < b.height - 3;
      const north = !south && places.length % 2 === 1;
      const [top, bottom] = south ? [this.#southRow + 1, b.height - h - 3] : north ? [3, Math.max(3, this.#gy - 10)] : [Math.min(this.#gy + 10, b.height - h - 3), b.height - h - 3];
      const rect = { x: b.random.int(3, b.width - w - 4), y: b.random.int(top, bottom), width: w, height: h };
      if (!allowed(rect.x - 1, rect.y - 1) || !allowed(rect.x + w, rect.y + h) || !allowed(rect.x - 1, rect.y + h) || !allowed(rect.x + w, rect.y - 1)) continue;
      if (!solid(b, rect, o.spacing)) continue;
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
      allowed,
    });
    // The other chambers open off blind tunnel ends.
    this.#endChambers(wanted - (places.length - 1), allowed);
    // Anything out here the tunnels left apart is joined to the drawbridge road through the rock, never across the moat.
    const home = new Set(b.distances(road[0] ?? this.front).keys());
    for (const region of b.regions()) {
      const first = region[0];
      if (!first || home.has(first.y * b.width + first.x) || !region.every((q) => this.#outside(q.x, q.y))) continue;
      const reach = [...home].map((k) => ({ x: k % b.width, y: Math.floor(k / b.width) })).filter((q) => this.#outside(q.x, q.y));
      const cut = route(b, region, reach, { made: 'dug', jitter: 1.5, spacing: 1, crowdCost: 20, margin: 2, allowed });
      if (cut) for (const k of b.distances(first).keys()) home.add(k);
      else for (const q of region) b.set(q.x, q.y, 'rock', 'natural', false);
    }
    // A kept block counts once a tunnel passes within two squares of it and it is still whole rock.
    this.pockets = keep.filter((k) => solid(b, k, 1) && this.#nearOpen(k, 3)).length;
    if (!b.random.chance(o.sallyPortChance)) return;
    // The sally port: a secret door in the west wall of a west tower, and a tunnel round the moat's end to the others.
    const outside = b.walkable().filter((p) => p.x <= limit);
    for (const tower of b.random.shuffle(this.rooms.filter((r) => r.kind === 'tower' && r.inner.x < this.#x0 + 4))) {
      const y = tower.inner.y + Math.floor(tower.inner.height / 2);
      let x = tower.inner.x;
      while (b.ground(x - 1, y) === 'floor') x--;
      const door = { x: x - 1, y };
      if (b.ground(door.x, door.y) !== 'wall') continue;
      // Beyond the tower wall the moat lies; the port opens on a ledge where it ends.
      let ox = door.x - 1;
      while (b.ground(ox, y) === 'deepWater' || b.ground(ox, y) === 'wall') ox--;
      if (ox < 2) continue;
      const out = { x: ox, y };
      if (b.ground(out.x, out.y) !== 'rock') continue;
      b.set(out.x, out.y, 'corridor', 'dug');
      const cut = route(b, [out], outside, { made: 'dug', jitter: 1.5, spacing: o.spacing, crowdCost: 40, margin: 2, allowed: (cx, cy) => cx <= limit + 1 && !kept(cx, cy) });
      if (!cut) {
        b.set(out.x, out.y, 'rock', 'natural');
        continue;
      }
      // A narrow causeway of stepping stones under the water: a bridge across the moat.
      for (let bx = door.x - 1; bx > ox; bx--) b.set(bx, y, b.ground(bx, y) === 'deepWater' ? 'bridge' : 'corridor', 'built');
      b.set(door.x, door.y, 'secretDoor', 'built');
      this.#reserve(door.x + 1, door.y);
      this.secretDoors++;
      this.sallyPort = true;
      return;
    }
  }

  /** Small dug chambers at the blind ends of approach tunnels, where the rock allows. */
  #endChambers(count: number, allowed: (x: number, y: number) => boolean): void {
    const b = this.#b;
    const o = TUNING.outside;
    const ends: { x: number; y: number; dx: number; dy: number }[] = [];
    for (let y = 1; y < b.height - 1; y++) {
      for (let x = 1; x < b.width - 1; x++) {
        if (b.ground(x, y) !== 'corridor' || !allowed(x, y)) continue;
        const open = SIDES.filter(([dx, dy]) => isWalkable(b.ground(x + dx, y + dy)));
        const [only] = open;
        if (open.length === 1 && only) ends.push({ x, y, dx: -only[0], dy: -only[1] });
      }
    }
    let made = 0;
    for (const e of b.random.shuffle(ends)) {
      if (made >= count) break;
      const w = between(b.random, o.chamberWidth);
      const h = between(b.random, o.chamberHeight);
      // The chamber lies beyond the end, centred across the tunnel's line.
      const along = e.dx !== 0;
      const rect = along
        ? { x: e.dx > 0 ? e.x + 1 : e.x - w, y: e.y - Math.floor(h / 2), width: w, height: h }
        : { x: e.x - Math.floor(w / 2), y: e.dy > 0 ? e.y + 1 : e.y - h, width: w, height: h };
      let ok = true;
      for (let y = rect.y - 1; ok && y <= rect.y + rect.height; y++) {
        for (let x = rect.x - 1; ok && x <= rect.x + rect.width; x++) {
          if (x === e.x && y === e.y) continue;
          if (b.ground(x, y) !== 'rock' || !allowed(x, y) || !b.interior(x, y)) ok = false;
        }
      }
      if (!ok) continue;
      b.fill(rect, 'floor', 'dug');
      made++;
    }
  }

  /** Whether an open square lies within some distance of a rectangle. */
  #nearOpen(rect: Rect, distance: number): boolean {
    const b = this.#b;
    for (let y = rect.y - distance; y < rect.y + rect.height + distance; y++) {
      for (let x = rect.x - distance; x < rect.x + rect.width + distance; x++) if (isWalkable(b.ground(x, y))) return true;
    }
    return false;
  }

  /** The stairs up at the far end of the approach tunnels; the stairs down in the tower farthest in. */
  stairs(): void {
    const b = this.#b;
    const front = this.front;
    let up = front;
    let most = -1;
    for (const [k, steps] of b.distances(front)) {
      const p = { x: k % b.width, y: Math.floor(k / b.width) };
      const g = b.ground(p.x, p.y);
      if (this.#outside(p.x, p.y) && (g === 'corridor' || g === 'floor') && !this.#busy(k) && steps > most) {
        most = steps;
        up = p;
      }
    }
    b.set(up.x, up.y, 'stairsUp');
    b.start = up;
    const reach = b.distances(up);
    let down = up;
    most = -1;
    const towers = this.rooms.filter((r) => r.kind === 'tower');
    for (const tower of towers) {
      for (const p of tower.squares ?? []) {
        const k = this.#key(p.x, p.y);
        const steps = reach.get(k);
        if (steps === undefined || b.ground(p.x, p.y) !== 'floor' || this.#reserved.has(k) || this.#busy(k)) continue;
        // Keep the middle of the tower for its stair turret.
        if (p.x === tower.inner.x + Math.floor(tower.inner.width / 2) && p.y === tower.inner.y + Math.floor(tower.inner.height / 2)) continue;
        if (steps > most) {
          most = steps;
          down = p;
        }
      }
    }
    if (most < 0) {
      for (const [k, steps] of reach) {
        const p = { x: k % b.width, y: Math.floor(k / b.width) };
        if (b.ground(p.x, p.y) === 'floor' && !this.#busy(k) && steps > most) {
          most = steps;
          down = p;
        }
      }
    }
    b.set(down.x, down.y, 'stairsDown');
    b.exit = down;
    this.#taken.add(this.#key(up.x, up.y));
    this.#taken.add(this.#key(down.x, down.y));
  }

  /** Whether something already stands or lies on a square. */
  #busy(k: number): boolean {
    return this.#taken.has(k) || this.#b.items.some((i) => this.#key(i.x, i.y) === k);
  }

  #blockable(x: number, y: number): boolean {
    const b = this.#b;
    if (b.ground(x, y) !== 'floor' || this.#reserved.has(this.#key(x, y)) || this.#taken.has(this.#key(x, y))) return false;
    return SIDES.every(([dx, dy]) => !DOORLIKE.has(b.ground(x + dx, y + dy)));
  }

  /**
   * Whether making a square solid would cut anything off. Quick when the
   * open squares round it join up among themselves: then nothing can be cut
   * off. Otherwise the whole level is searched.
   */
  #cuts(x: number, y: number): boolean {
    const b = this.#b;
    const blocked = new Set(b.features.filter((f) => f.blocks).map((f) => this.#key(f.x, f.y)));
    const ring: Point[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx || dy) && isWalkable(b.ground(x + dx, y + dy)) && !blocked.has(this.#key(x + dx, y + dy))) ring.push({ x: x + dx, y: y + dy });
      }
    }
    if (ring.length <= 1) return false;
    const joined = [ring[0]!];
    const rest = ring.slice(1);
    for (let i = 0; i < joined.length; i++) {
      const p = joined[i]!;
      for (let j = rest.length - 1; j >= 0; j--) {
        const q = rest[j]!;
        if (Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) === 1) {
          joined.push(q);
          rest.splice(j, 1);
        }
      }
    }
    return rest.length > 0 && cutsOff(b, x, y);
  }

  /** Place a piece if the square is free. A blocking piece never cuts anything off. */
  #put(id: string, x: number, y: number, blocks: boolean, turn = 0): boolean {
    const b = this.#b;
    const k = this.#key(x, y);
    if (this.#taken.has(k)) return false;
    if (blocks && (!this.#blockable(x, y) || this.#cuts(x, y))) return false;
    if (!b.feature(id, x, y, blocks, turn)) return false;
    this.#taken.add(k);
    return true;
  }

  /** The way a piece on a wall faces: towards the open square beside it. */
  #facing(x: number, y: number): { turn: number; open: Point } | null {
    const b = this.#b;
    const ways: [number, number, number][] = [
      [0, 1, 0],
      [-1, 0, 3],
      [0, -1, 2],
      [1, 0, 1],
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
      const turn = [0, 2, 1, 3][side] ?? 0;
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
    this.#furnishPrison();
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
      else if (room.kind === 'pillar hall') this.#greatHall(inner, true);
      else if (room.kind === 'hall') this.#greatHall(inner, false);
      else if (room.kind === 'parade') this.#courtyard(inner, true);
      else if (room.kind === 'tower') this.#tower(room);
      else if (room.kind === 'kitchen') this.#kitchen(inner);
      else if (room.kind === 'chapel') this.#chapel(inner);
      else if (room.kind === 'store') this.#store(inner);
    }
    if (!this.#b.features.some((f) => f.id === 'dwarf-king-statue')) {
      const yard = this.rooms.find((r) => r.kind === 'mess' || r.kind === 'armoury' || r.kind === 'barracks' || r.kind === 'tavern');
      if (yard) this.#statue(yard.inner);
    }
  }

  /**
   * The dungeons. A lever by the portcullis. Each cell: a cell door, often a
   * barred window beside it, straw, a slop bucket, chains on the back wall
   * or a skeleton in shackles, sometimes bones. The gaoler's room: the key
   * rack, a table, a weapon rack and a torch. The torture chamber: the rack,
   * the stocks, a hanging cage, the iron chair, a table of tools, a brazier
   * with irons in it and chains on the walls. Nothing on the devices.
   */
  #furnishPrison(): void {
    const p = this.#prison;
    if (!p) return;
    const b = this.#b;
    const P = TUNING.prison;
    const cw = P.cellWidth;
    const turn = (du: number, dv: number): number => {
      const [dx, dy] = p.way(du, dv);
      return turnFacing(dx, dy);
    };
    const put = (id: string, u: number, v: number, blocks: boolean, t: number): boolean => {
      const q = p.at(u, v);
      return this.#put(id, q.x, q.y, blocks, t);
    };
    put('wall-lever-up', -1, -1, false, turn(0, 1));
    const cd = p.depth;
    for (const side of [-1, 1]) {
      const count = side < 0 ? p.cells : p.cells + 1;
      const inward = turn(0, -side);
      for (let i = 0; i < count; i++) {
        const u0 = 1 + (cw + 1) * i;
        const door = u0 + this.#cellDoor(i, side);
        const other = door === u0 ? u0 + 1 : u0;
        put('cell-door', door, side, false, inward);
        if (b.random.chance(P.windowChance)) put('barred-window', other, side, false, inward);
        // The back of the cell: a skeleton chained to the wall, or the chains alone.
        const corner = b.random.chance(0.5) ? u0 : u0 + 1;
        const back = side * (cd + 1);
        if (b.random.chance(P.skeletonChance)) put('shackled-skeleton', corner, back, false, inward);
        else put('wall-chains', corner, side * (cd + 2), false, inward);
        put('straw-pile', corner === u0 ? u0 + 1 : u0, back, false, b.random.int(0, 3));
        put('slop-bucket', other, side * 2, false, b.random.int(0, 3));
        if (b.random.chance(P.bonesChance)) put('bone-pile', door, side * 2, false, b.random.int(0, 3));
        if (b.random.chance(0.4)) put('wall-chains', u0 - 1, back, false, turn(1, 0));
      }
    }
    // The gaoler's room.
    const g0 = 1 + (cw + 1) * p.cells;
    put('barred-window', g0 + 3, -1, false, turn(0, 1));
    put('key-rack', g0 + 1, -(cd + 2), false, turn(0, 1));
    put('torch-sconce', p.length + 1, -2, false, turn(-1, 0));
    put('weapon-rack', g0 + 3, -(cd + 1), true, turn(0, 1));
    put('table-and-stools', g0 + 2, -2 - (cd > 2 ? 1 : 0), true, 0);
    put('barrel', g0, -(cd + 1), true, 0);
    // The torture chamber.
    const t0 = p.length + 2;
    const t1 = p.length + 1 + p.tortureWidth;
    const h = p.tortureHalf;
    // The rack runs east to west as made: turn it a quarter if the corridor runs north to south.
    const along = turn(1, 0) % 2 === 1 ? 0 : 1;
    put('brazier-irons', t0 + 2, 0, true, 0);
    put('iron-chair', t1, 0, true, turn(-1, 0));
    put('torture-rack', t0 + 2, -h + 1, true, along) || put('torture-rack', t0 + 3, -h + 1, true, along);
    put('tool-table', t1 - 1, h, true, turn(0, -1));
    put('stocks', t0 + 1, h, true, turn(0, -1));
    put('hanging-cage', t1, -h, true, turn(-1, 0));
    put('wall-chains', t1 - 1, -h - 1, false, turn(0, 1));
    put('wall-chains', t1 + 1, h - 1, false, turn(-1, 0));
    put('wall-chains', t0 - 1, h - 1, false, turn(1, 0));
    put('torch-sconce', t0 + 1, -h - 1, false, turn(0, 1));
  }

  #barracks(inner: Rect): void {
    const top = inner.y;
    const bottom = inner.y + inner.height - 1;
    for (let x = inner.x + 1; x < inner.x + inner.width - 1; x += 2) {
      this.#put('bunk-bed', x, top, true, 0);
      this.#put('bunk-bed', x, bottom, true, 2);
    }
    const mid = inner.y + Math.floor(inner.height / 2);
    this.#put('weapon-rack', inner.x, mid, true, 1);
    this.#put('weapon-rack', inner.x + inner.width - 1, mid, true, 3);
    this.#onRoomWall('torch-sconce', inner);
    if (this.#b.random.chance(0.5)) this.#onRoomWall('wall-banner', inner);
  }

  /** The armoury: weapon racks all round its walls, an anvil, and a few weapons left out. */
  #armoury(inner: Rect): void {
    const b = this.#b;
    for (let x = inner.x; x < inner.x + inner.width; x++) {
      this.#put('weapon-rack', x, inner.y, true, 0);
      this.#put('weapon-rack', x, inner.y + inner.height - 1, true, 2);
    }
    for (let y = inner.y + 1; y < inner.y + inner.height - 1; y++) {
      this.#put('weapon-rack', inner.x, y, true, 1);
      this.#put('weapon-rack', inner.x + inner.width - 1, y, true, 3);
    }
    const c = centreOf(inner);
    if (inner.width >= 5 && inner.height >= 4) this.#put('anvil', c.x, c.y, true, b.random.int(0, 3));
    this.#onRoomWall('torch-sconce', inner);
    this.#onRoomWall('wall-banner', inner);
    for (let n = b.random.int(1, 3); n > 0; n--) {
      const p = this.#spot(inner, false);
      if (p) {
        this.#taken.add(this.#key(p.x, p.y));
        b.items.push({ id: b.random.pick(['spear', 'shield', 'helmet', 'short-sword', 'axe', 'mace', 'broadsword']), x: p.x, y: p.y });
      }
    }
  }

  /** A kitchen: barrels and crates, a table, a brazier for the fire. */
  #kitchen(inner: Rect): void {
    const b = this.#b;
    this.#put('brazier', inner.x + Math.floor(inner.width / 2), inner.y, true);
    this.#put('barrel', inner.x, inner.y, true);
    this.#put('barrel', inner.x, inner.y + inner.height - 1, true);
    this.#put('crate', inner.x + inner.width - 1, inner.y + inner.height - 1, true);
    this.#scatter('table-and-stools', { x: inner.x + 1, y: inner.y + 1, width: inner.width - 2, height: inner.height - 2 }, 1, true);
    if (b.random.chance(0.5)) this.#onRoomWall('torch-sconce', inner);
  }

  /** The castle chapel: an altar at one end between braziers, benches before it. */
  #chapel(inner: Rect): void {
    const x = inner.x + Math.floor(inner.width / 2);
    this.#put('altar', x, inner.y, true, 0);
    this.#put('temple-brazier', x - 1, inner.y, true);
    this.#put('temple-brazier', x + 1, inner.y, true);
    for (let y = inner.y + 2; y < inner.y + inner.height; y += 2) {
      this.#put('carved-bench', x - 1, y, true, 2);
      this.#put('carved-bench', x + 1, y, true, 2);
    }
    this.#onRoomWall('wall-banner', inner);
  }

  /** A storeroom: barrels and crates against the walls. */
  #store(inner: Rect): void {
    const b = this.#b;
    for (let n = b.random.int(3, 5); n > 0; n--) {
      const p = this.#spot(inner, true);
      if (p && (p.x === inner.x || p.y === inner.y || p.x === inner.x + inner.width - 1 || p.y === inner.y + inner.height - 1)) this.#put(b.random.pick(['barrel', 'crate']), p.x, p.y, true);
    }
  }

  /**
   * A corner tower: a spiral stair turret in the middle up to the wall walk,
   * arrow slits all round its outer wall, a torch inside.
   */
  #tower(room: Room): void {
    const b = this.#b;
    const c = centreOf(room.inner);
    if (b.ground(c.x, c.y) === 'floor') this.#put('spiral-stair-turret', c.x, c.y, true);
    // Arrow slits in the wall squares that face out over the moat.
    for (const p of room.squares ?? []) {
      for (const [dx, dy] of SIDES) {
        const x = p.x + dx;
        const y = p.y + dy;
        if (b.ground(x, y) !== 'wall' || this.#inWard(x, y) || this.#taken.has(this.#key(x, y))) continue;
        if ((x + y) % 2 === 0) this.#onWall('arrow-slit-wall', x, y);
      }
    }
    this.#onRoomWall('torch-sconce', room.inner);
    if (b.random.chance(0.5)) this.#scatter('weapon-rack', room.inner, 1, true);
  }

  #mess(inner: Rect): void {
    for (let y = inner.y + 1; y < inner.y + inner.height - 1; y += 2) {
      for (let x = inner.x + 1; x < inner.x + inner.width - 1; x += 3) this.#put('table-and-stools', x, y, true, 0);
    }
    this.#put('barrel', inner.x, inner.y, true);
    this.#put('barrel', inner.x + inner.width - 1, inner.y, true);
    this.#onRoomWall('torch-sconce', inner);
    this.#onRoomWall('torch-sconce', inner);
  }

  /** The courtyard: a well in the middle, banners at the corners, worn flagstones. The parade ground has a mosaic, braziers, more banners and the king's statue. */
  #courtyard(inner: Rect, parade: boolean): void {
    const b = this.#b;
    const c = centreOf(inner);
    if (parade) {
      this.#put('compass-mosaic', c.x, c.y, false);
      this.#put('brazier', inner.x + 2, c.y, true);
      this.#put('brazier', inner.x + inner.width - 3, c.y, true);
      this.#statue(inner);
    } else this.#put('well-winch', c.x, c.y, true);
    const corners = [
      { x: inner.x + 1, y: inner.y },
      { x: inner.x + inner.width - 2, y: inner.y },
      { x: inner.x + 1, y: inner.y + inner.height - 1 },
      { x: inner.x + inner.width - 2, y: inner.y + inner.height - 1 },
    ];
    for (const p of corners) this.#put('banner-pole', p.x, p.y, true);
    this.#onRoomWall('wall-banner', inner);
    this.#onRoomWall('wall-banner', inner);
    this.#onRoomWall('torch-sconce', inner);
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
    this.#onRoomWall('torch-sconce', inner);
    this.#onRoomWall('torch-sconce', inner);
  }

  #tavern(inner: Rect): void {
    const b = this.#b;
    const end = b.random.chance(0.5) ? inner.x : inner.x + inner.width - 1;
    for (let y = inner.y; y < inner.y + inner.height; y++) if (b.random.chance(0.6)) this.#put('barrel', end, y, true);
    const from = end === inner.x ? inner.x + 2 : inner.x + 1;
    for (let y = inner.y + 1; y < inner.y + inner.height - 1; y += 2) {
      for (let x = from; x < from + inner.width - 3; x += 3) this.#put('table-and-stools', x, y, true, b.random.int(0, 3));
    }
    this.#onRoomWall('torch-sconce', inner);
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

  /** A guardroom inside the walls: weapon racks, a table, a torch, arrow slits where it meets the curtain wall. */
  #guardroom(inner: Rect): void {
    this.#put('weapon-rack', inner.x, inner.y, true, 0);
    this.#put('weapon-rack', inner.x + inner.width - 1, inner.y, true, 0);
    this.#scatter('table-and-stools', inner, 1, true);
    this.#onRoomWall('torch-sconce', inner);
    // Arrow slits where the guardroom stands against the curtain wall.
    for (let y = inner.y - 1; y <= inner.y + inner.height; y++) {
      for (let x = inner.x - 1; x <= inner.x + inner.width; x++) {
        if ((x === this.#x0 || x === this.#x1 || y === this.#y0 || y === this.#y1) && (x + y) % 2 === 0) this.#onWall('arrow-slit-wall', x, y);
      }
    }
  }

  /** A gatehouse guardroom: arrow slits in its outer wall over the moat, a weapon rack, the gate winch and a torch. */
  #gateGuardroom(inner: Rect): void {
    for (let y = inner.y; y < inner.y + inner.height; y++) this.#onWall('arrow-slit-wall', inner.x - 1, y);
    this.#put('weapon-rack', inner.x + inner.width - 1, inner.y + 1, true, 3);
    this.#scatter('gate-winch', inner, 1, true);
    this.#scatter('table-and-stools', inner, 1, true);
    this.#onRoomWall('torch-sconce', inner);
  }

  /**
   * The great hall: the dais across its far end, with the high seat between
   * banner poles and braziers, long tables down the hall, and banners all
   * along its walls. The pillar hall has the dwarf king's statue too.
   */
  #greatHall(inner: Rect, pillars: boolean): void {
    const b = this.#b;
    const east = inner.x + inner.width - 1;
    const mid = inner.y + Math.floor(inner.height / 2);
    // The dais: the last column of the hall, flagged, with the high seat facing down the hall.
    for (let y = inner.y; y < inner.y + inner.height; y++) {
      if (y !== mid) this.#put('worn-flagstones', east, y, false, 1);
    }
    this.#put('carved-bench', east, mid, true, 3);
    this.#put('banner-pole', east, mid - 1, true);
    this.#put('banner-pole', east, mid + 1, true);
    this.#put('brazier', east, inner.y, true);
    this.#put('brazier', east, inner.y + inner.height - 1, true);
    if (pillars) {
      const statue = { x: inner.x, y: inner.y, width: 1, height: inner.height };
      this.#put('dwarf-king-statue', inner.x, mid, true, 1);
      void statue;
    } else {
      // Two long tables down the hall.
      for (const y of [mid - 1, mid + 1]) {
        if (y <= inner.y || y >= inner.y + inner.height - 1) continue;
        for (let x = inner.x + 2; x < east - 2; x += 2) this.#put('table-and-stools', x, y, true, 0);
      }
    }
    // Banners all along the long walls, torches between.
    for (let x = inner.x; x < inner.x + inner.width; x++) {
      for (const y of [inner.y - 1, inner.y + inner.height]) {
        if ((x - inner.x) % 2 === 0) this.#onWallFacing('wall-banner', x, y, 'floor');
        else if ((x - inner.x) % 4 === 1) this.#onWallFacing('torch-sconce', x, y, 'floor');
      }
    }
    this.#onWallFacing('wall-banner', east + 1, mid, 'floor');
    void b;
  }

  /** Torches along the corridors, banners and pressure plates. */
  atmosphere(): void {
    const b = this.#b;
    let next = between(b.random, TUNING.torchSpacing);
    for (let y = 1; y < b.height - 1; y++) {
      for (let x = 1; x < b.width - 1; x++) {
        if (b.ground(x, y) !== 'wall' || !SIDES.some(([dx, dy]) => b.ground(x + dx, y + dy) === 'corridor')) continue;
        if (--next > 0) continue;
        // The gatehouse stays dark: no torch near a portcullis.
        if (this.#near(x, y, 'portcullis', 4)) continue;
        if (this.#onWallFacing('torch-sconce', x, y, 'corridor')) next = between(b.random, TUNING.torchSpacing) * 2;
      }
    }
    const walls: Point[] = [];
    const corridors: Point[] = [];
    for (let y = 1; y < b.height - 1; y++) {
      for (let x = 1; x < b.width - 1; x++) {
        const g = b.ground(x, y);
        const free = !this.#taken.has(this.#key(x, y)) && !b.items.some((i) => i.x === x && i.y === y);
        if (g === 'corridor' && free && b.at(x, y).made === 'built') corridors.push({ x, y });
        if (g === 'wall' && SIDES.some(([dx, dy]) => b.ground(x + dx, y + dy) === 'corridor')) walls.push({ x, y });
      }
    }
    for (const p of b.random.shuffle(walls).slice(0, between(b.random, TUNING.wallBanners))) this.#onWallFacing('wall-banner', p.x, p.y, 'corridor');
    for (const p of b.random.shuffle(corridors).slice(0, between(b.random, TUNING.pressurePlates))) this.#put('pressure-plate', p.x, p.y, false);
  }

  #near(x: number, y: number, ground: Ground, distance: number): boolean {
    for (let dy = -distance; dy <= distance; dy++) for (let dx = -distance; dx <= distance; dx++) if (this.#b.ground(x + dx, y + dy) === ground) return true;
    return false;
  }

  #onWallFacing(id: string, x: number, y: number, toward: Ground): boolean {
    const b = this.#b;
    for (const [dx, dy, turn] of [
      [0, 1, 0],
      [-1, 0, 3],
      [0, -1, 2],
      [1, 0, 1],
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
      if (room.kind === 'prison') continue;
      const x = room.inner.x + r.int(0, room.inner.width - 1);
      const y = room.inner.y + r.int(0, room.inner.height - 1);
      if (b.ground(x, y) !== 'floor' || this.#taken.has(this.#key(x, y)) || this.#reserved.has(this.#key(x, y))) continue;
      if (b.items.some((i) => i.x === x && i.y === y)) continue;
      if (!SIDES.every(([dx, dy]) => !DOORLIKE.has(b.ground(x + dx, y + dy)))) continue;
      if (this.#cuts(x, y)) continue;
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
      const from = b.ground(f.x, f.y) === 'wall' ? { x: f.x + ([0, 1, 0, -1][turn] ?? 0), y: f.y + ([1, 0, -1, 0][turn] ?? 0) } : { x: f.x, y: f.y };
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
