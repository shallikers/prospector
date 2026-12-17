import TUNING from '../../../data/levels/defences.json';
import { SeededRandom } from '../../../core/random';
import { biomeFor } from '../../biomes';
import type { Point } from '../../grid';
import type { BiomeGenerator } from '../generate';
import { LevelBuilder, along, between, centreOf, type Ground, type LevelId, type Rect } from '../level';

/**
 * The Defences, levels 12 and 13: the temple builders' fortifications,
 * held by dwarves gone bad. Planned and square. The fortress is a grid of
 * blocks with double-wide corridors between them, and each block holds a
 * set room: a gatehouse with portcullises, barracks, an armoury, a mess
 * hall, a courtyard, the dwarf dealer's shop, and the dwarf town of houses,
 * a market and a tavern round the mushroom cellars. Corner blocks may have
 * a tower in their outer corner.
 *
 * Dark, except where the dwarves keep torches lit and where mushrooms grow
 * through the stone. Fine stonework, damaged by age: rubble here and there.
 *
 * Variants: a castle whose keep is ringed by a moat with one drawbridge; a
 * fort where barracks and a parade ground dominate; a vast pillar hall; and
 * the dwarves' mushroom cellars, many small rooms of mushroom trays.
 */

interface VariantTuning {
  readonly big: string;
  readonly bigSize: readonly number[];
  readonly rooms: readonly string[];
}

const VARIANTS = TUNING.variants as Readonly<Record<string, VariantTuning>>;

/** One block of the grid plan. */
interface Cell {
  readonly c: number;
  readonly r: number;
  /** The block, walls included. */
  readonly rect: Rect;
  /** The floor inside the walls. */
  readonly inner: Rect;
}

/** The variant's big room: several blocks joined, with the corridors between them built over. */
interface Big {
  readonly kind: string;
  readonly c0: number;
  readonly r0: number;
  readonly c1: number;
  readonly r1: number;
  readonly rect: Rect;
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
    const sizer = new SeededRandom(seed ^ 0xd0f);
    const columns = Math.round(along(TUNING.columns, depth, levels));
    const rows = TUNING.rows;
    const cellWidth = Math.min(between(sizer, TUNING.cellWidth), Math.floor((TUNING.maxWidth - 2 - 2 * (columns - 1)) / columns));
    const cellHeight = between(sizer, TUNING.cellHeight);
    const width = 2 + columns * cellWidth + 2 * (columns - 1);
    const height = 2 + rows * cellHeight + 2 * (rows - 1);
    const b = new LevelBuilder(width, height, seed);
    const fort = new Fort(b, columns, rows, cellWidth, cellHeight);

    fort.layCellsAndCorridors();
    const big = fort.placeBig(tuning);
    const plan = fort.assignRooms(tuning, big);
    fort.build(plan, big);
    b.edgeWithWalls('built');
    b.connect({ made: 'built' });
    b.placeStairs();
    fort.furnish(plan, big);
    fort.atmosphere();
    fort.damage();
    fort.lightUp();

    const names = [...plan.values()];
    const count = (kind: string): number => names.filter((n) => n === kind).length;
    b.notes.push(
      `The Defences, ${variant}: ${columns} by ${rows} blocks joined by double-wide corridors. ${count('gatehouse')} dark ${count('gatehouse') === 1 ? 'gatehouse' : 'gatehouses'} with portcullises, ${count('barracks')} barracks, the dwarf dealer's shop.`,
      `The dwarf town: houses, a market and a tavern round the mushroom cellars (${count('cellar') + count('cellars')} ${count('cellar') + count('cellars') === 1 ? 'block' : 'blocks'} of cellars).`,
      `Dark but for the dwarves' torches and the mushrooms in the stone: about ${Math.round(fort.litShare() * 100)}% of the floor is lit.${fort.towers > 0 ? ` ${fort.towers} corner ${fort.towers === 1 ? 'tower' : 'towers'}.` : ''}${fort.secretDoors > 0 ? ` ${fort.secretDoors} secret ${fort.secretDoors === 1 ? 'door' : 'doors'}.` : ''}`,
    );
    if (big?.kind === 'keep') b.notes.push('The keep stands in a moat of deep water. One drawbridge crosses it to the keep gate.');
    if (big?.kind === 'parade') b.notes.push('A parade ground under banners fills two blocks.');
    if (big?.kind === 'pillar hall') b.notes.push('A vast pillar hall fills four blocks. The dwarf king stands at its end.');
    return b;
  },
};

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
  readonly #columns: number;
  readonly #rows: number;
  readonly #cw: number;
  readonly #ch: number;
  readonly cells: Cell[] = [];
  /** Squares kept clear of furniture: in front of doors, inside towers, along lanes. */
  readonly #reserved = new Set<number>();
  /** Squares something already stands on. */
  readonly #taken = new Set<number>();
  /** Doors each block was given, for the furniture to keep clear of. */
  readonly #doorSides = new Map<Cell, Side[]>();
  towers = 0;
  secretDoors = 0;

  constructor(b: LevelBuilder, columns: number, rows: number, cw: number, ch: number) {
    this.#b = b;
    this.#columns = columns;
    this.#rows = rows;
    this.#cw = cw;
    this.#ch = ch;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const rect = { x: 1 + c * (cw + 2), y: 1 + r * (ch + 2), width: cw, height: ch };
        this.cells.push({ c, r, rect, inner: { x: rect.x + 1, y: rect.y + 1, width: cw - 2, height: ch - 2 } });
      }
    }
  }

  #key(x: number, y: number): number {
    return y * this.#b.width + x;
  }

  cell(c: number, r: number): Cell | undefined {
    return this.cells[r * this.#columns + c];
  }

  /** Every block a dark room for now, and the double-wide corridors between them. */
  layCellsAndCorridors(): void {
    const b = this.#b;
    for (const cell of this.cells) b.room(cell.inner, false, 'built');
    for (let c = 0; c < this.#columns - 1; c++) {
      const x = 1 + c * (this.#cw + 2) + this.#cw;
      b.fill({ x, y: 1, width: 2, height: b.height - 2 }, 'corridor', 'built');
    }
    for (let r = 0; r < this.#rows - 1; r++) {
      const y = 1 + r * (this.#ch + 2) + this.#ch;
      b.fill({ x: 1, y, width: b.width - 2, height: 2 }, 'corridor', 'built');
    }
  }

  /** Where the variant's big room goes: blocks inside the plan, joined across the corridors between them. */
  placeBig(tuning: VariantTuning): Big | null {
    const [w = 0, h = 0] = tuning.bigSize;
    if (!tuning.big || w <= 0 || h <= 0) return null;
    const r = this.#b.random;
    // Keep a column clear on each side where there is room, so the corridors still go all the way round.
    const c0 = this.#columns - w >= 2 ? r.int(1, this.#columns - w - 1) : r.int(0, this.#columns - w);
    const r0 = r.int(0, this.#rows - h);
    const first = this.cell(c0, r0);
    const last = this.cell(c0 + w - 1, r0 + h - 1);
    if (!first || !last) return null;
    const rect = { x: first.rect.x, y: first.rect.y, width: last.rect.x + last.rect.width - first.rect.x, height: last.rect.y + last.rect.height - first.rect.y };
    return { kind: tuning.big, c0, r0, c1: c0 + w - 1, r1: r0 + h - 1, rect };
  }

  #inBig(cell: Cell, big: Big | null): boolean {
    return !!big && cell.c >= big.c0 && cell.c <= big.c1 && cell.r >= big.r0 && cell.r <= big.r1;
  }

  /**
   * Which set room each block holds. The gatehouse goes where corridors run
   * on both sides of it; the cellars next, and the rest of the dwarf town in
   * the blocks nearest them; then the variant's other rooms in turn.
   */
  assignRooms(tuning: VariantTuning, big: Big | null): Map<Cell, string> {
    const r = this.#b.random;
    const plan = new Map<Cell, string>();
    const free = (): Cell[] => this.cells.filter((cell) => !plan.has(cell) && !this.#inBig(cell, big));
    const wanted = [...tuning.rooms];
    // Gatehouses first: they need corridors to the left and right.
    for (let i = 0; i < wanted.length; i++) {
      if (wanted[i] !== 'gatehouse') continue;
      const spots = free().filter((cell) => cell.c > 0 && cell.c < this.#columns - 1);
      if (spots.length === 0) continue;
      plan.set(r.pick(spots), 'gatehouse');
      wanted.splice(i--, 1);
    }
    // The dwarf town, round the first cellars: the cellar block with the most free blocks round it.
    const town = ['houses', 'market', 'tavern'];
    const cellarAt = wanted.findIndex((w) => w === 'cellar' || w === 'cellars');
    if (cellarAt >= 0) {
      const around = (cell: Cell): number => free().filter((o) => Math.abs(o.c - cell.c) + Math.abs(o.r - cell.r) === 1).length;
      const spots = r.shuffle(free()).sort((p, q) => around(q) - around(p));
      const cellar = spots[0];
      if (cellar) {
        plan.set(cellar, wanted[cellarAt] ?? 'cellar');
        wanted.splice(cellarAt, 1);
        for (const part of town) {
          const at = wanted.indexOf(part);
          if (at < 0) continue;
          const near = r.shuffle(free()).sort((p, q) => Math.abs(p.c - cellar.c) + Math.abs(p.r - cellar.r) - (Math.abs(q.c - cellar.c) + Math.abs(q.r - cellar.r)))[0];
          if (!near) break;
          plan.set(near, part);
          wanted.splice(at, 1);
        }
      }
    }
    for (const kind of wanted) {
      const spots = free();
      if (spots.length === 0) break;
      plan.set(r.pick(spots), kind);
    }
    for (const cell of free()) plan.set(cell, r.pick(TUNING.fillers));
    return plan;
  }

  /** Carve each set room's walls and doors, and the big room. */
  build(plan: Map<Cell, string>, big: Big | null): void {
    const b = this.#b;
    if (big) {
      b.room({ x: big.rect.x + 1, y: big.rect.y + 1, width: big.rect.width - 2, height: big.rect.height - 2 }, false, 'built');
      if (big.kind === 'keep') this.#keep(big);
      else this.#bigDoors(big);
    }
    for (const [cell, kind] of plan) {
      if (kind === 'gatehouse') this.#gatehouse(cell);
      else if (kind === 'houses') this.#houses(cell);
      else {
        if (kind === 'cellars') this.#subdivide(cell);
        else if (kind !== 'shop' && this.#isCorner(cell) && b.random.chance(TUNING.towerChance)) this.#tower(cell);
        this.#doors(cell, kind === 'shop' ? 1 : 1 + (b.random.chance(TUNING.extraDoorChance) ? 1 : 0), kind !== 'shop');
      }
    }
  }

  #isCorner(cell: Cell): boolean {
    return (cell.c === 0 || cell.c === this.#columns - 1) && (cell.r === 0 || cell.r === this.#rows - 1);
  }

  /** The sides of a block that have a corridor beyond them. */
  #corridorSides(cell: Cell): Side[] {
    const sides: Side[] = [];
    if (cell.r > 0) sides.push('top');
    if (cell.r < this.#rows - 1) sides.push('bottom');
    if (cell.c > 0) sides.push('left');
    if (cell.c < this.#columns - 1) sides.push('right');
    return sides;
  }

  /** The wall squares along one side of a rectangle's walls, not the corners, with the step outwards. */
  #wallOf(rect: Rect, side: Side): { squares: Point[]; out: Point } {
    const squares: Point[] = [];
    if (side === 'top' || side === 'bottom') {
      const y = side === 'top' ? rect.y : rect.y + rect.height - 1;
      for (let x = rect.x + 1; x < rect.x + rect.width - 1; x++) squares.push({ x, y });
      return { squares, out: { x: 0, y: side === 'top' ? -1 : 1 } };
    }
    const x = side === 'left' ? rect.x : rect.x + rect.width - 1;
    for (let y = rect.y + 1; y < rect.y + rect.height - 1; y++) squares.push({ x, y });
    return { squares, out: { x: side === 'left' ? -1 : 1, y: 0 } };
  }

  /** Doors in a block's walls onto the corridors beyond. The second may be a secret door. */
  #doors(cell: Cell, count: number, secretAllowed: boolean, sides = this.#corridorSides(cell)): void {
    const b = this.#b;
    const chosen = b.random.shuffle(sides).slice(0, Math.max(1, count));
    chosen.forEach((side, i) => {
      const { squares, out } = this.#wallOf(cell.rect, side);
      const fits = squares.filter(
        (p) => b.ground(p.x + out.x, p.y + out.y) === 'corridor' && b.ground(p.x - out.x, p.y - out.y) === 'floor' && !this.#reserved.has(this.#key(p.x - out.x, p.y - out.y)),
      );
      if (fits.length === 0) return;
      const door = b.random.pick(fits);
      const secret = secretAllowed && i > 0 && b.random.chance(TUNING.secretDoorChance);
      if (secret) this.secretDoors++;
      this.#door(door.x, door.y, secret ? 'secretDoor' : 'door', out);
    });
    this.#doorSides.set(cell, chosen);
  }

  /** A door, with the squares either side of it kept clear. */
  #door(x: number, y: number, ground: Ground, out: Point): void {
    this.#b.set(x, y, ground, 'built');
    this.#reserved.add(this.#key(x + out.x, y + out.y));
    this.#reserved.add(this.#key(x - out.x, y - out.y));
  }

  /** Doors into the big room from every side a corridor meets it. */
  #bigDoors(big: Big): void {
    const b = this.#b;
    for (const side of ['top', 'bottom', 'left', 'right'] as const) {
      const { squares, out } = this.#wallOf(big.rect, side);
      const fits = squares.filter((p) => b.ground(p.x + out.x, p.y + out.y) === 'corridor' && b.ground(p.x - out.x, p.y - out.y) === 'floor');
      // Doors where the corridors that ran through the big room now end, and one more along the side.
      const ends = fits.filter((p) => {
        const along = out.x === 0 ? { x: 1, y: 0 } : { x: 0, y: 1 };
        const n1 = b.ground(p.x + out.x + along.x * 2, p.y + out.y + along.y * 2);
        return b.ground(p.x + out.x * 2, p.y + out.y * 2) === 'corridor' && n1 === 'corridor';
      });
      const picks = b.random.shuffle(ends.length > 0 ? ends : fits).slice(0, 2);
      for (const p of picks) this.#door(p.x, p.y, 'door', out);
    }
  }

  /**
   * A gatehouse: a two-wide passage straight through the block, with a
   * portcullis at each end, its lever beside it and the arch over it.
   * Guardrooms either side, with arrow slits onto the passage.
   */
  #gatehouse(cell: Cell): void {
    const b = this.#b;
    const { rect, inner } = cell;
    const py = inner.y + Math.floor(inner.height / 2) - 1;
    b.fill({ x: inner.x, y: py - 1, width: inner.width, height: 1 }, 'wall', 'built');
    b.fill({ x: inner.x, y: py + 2, width: inner.width, height: 1 }, 'wall', 'built');
    for (const [x, outX] of [
      [rect.x, -1],
      [rect.x + rect.width - 1, 1],
    ] as const) {
      for (const y of [py, py + 1]) {
        this.#door(x, y, 'portcullis', { x: outX, y: 0 });
        this.#put('gatehouse-arch', x, y, false, outX < 0 ? 1 : 3);
      }
      this.#put('wall-lever-up', x, py - 1, false, outX < 0 ? 1 : 3);
    }
    // Guardroom doors off the passage, and arrow slits in the passage walls.
    const guard = (wallY: number, out: number): void => {
      const x = inner.x + b.random.int(2, inner.width - 3);
      this.#door(x, wallY, 'door', { x: 0, y: out });
      for (let sx = inner.x + 1; sx < inner.x + inner.width - 1; sx += 3) {
        if (sx !== x && b.ground(sx, wallY) === 'wall') this.#put('arrow-slit-wall', sx, wallY, false, out < 0 ? 0 : 2);
      }
    };
    guard(py - 1, -1);
    guard(py + 2, 1);
    for (let x = inner.x; x < inner.x + inner.width; x++) for (const y of [py, py + 1]) this.#reserved.add(this.#key(x, y));
    this.#doorSides.set(cell, ['left', 'right']);
  }

  /** Houses along both sides of a lane, each with its door onto the lane. */
  #houses(cell: Cell): void {
    const b = this.#b;
    const { inner } = cell;
    const lane = inner.y + Math.floor((inner.height - 2) / 2);
    const bands = [
      { y: inner.y, height: lane - 1 - inner.y, wallY: lane - 1, out: -1 },
      { y: lane + 3, height: inner.y + inner.height - (lane + 3), wallY: lane + 2, out: 1 },
    ];
    for (const band of bands) {
      b.fill({ x: inner.x, y: band.wallY, width: inner.width, height: 1 }, 'wall', 'built');
      if (band.height < 1) {
        b.fill({ x: inner.x, y: band.y, width: inner.width, height: Math.max(0, band.height) }, 'wall', 'built');
        continue;
      }
      let x = inner.x;
      while (x < inner.x + inner.width) {
        let w = b.random.int(3, 4);
        const left = inner.x + inner.width - x;
        if (left - w < 3) w = left;
        if (w < 2) {
          b.fill({ x, y: band.y, width: left, height: band.height }, 'wall', 'built');
          break;
        }
        const house = { x, y: band.y, width: w, height: band.height };
        b.room(house, false, 'built');
        const doorX = x + b.random.int(0, w - 1);
        this.#door(doorX, band.wallY, 'door', { x: 0, y: -band.out });
        this.#houseRooms.push(house);
        x += w + 1;
      }
    }
    for (let x = inner.x; x < inner.x + inner.width; x++) for (const y of [lane, lane + 1]) this.#reserved.add(this.#key(x, y));
    // The lane runs through the block: doors at its ends, where corridors meet it.
    const sides: Side[] = [];
    for (const [side, x, out] of [
      ['left', cell.rect.x, -1],
      ['right', cell.rect.x + cell.rect.width - 1, 1],
    ] as const) {
      if (b.ground(x + out, lane) !== 'corridor') continue;
      this.#door(x, lane + b.random.int(0, 1), 'door', { x: out, y: 0 });
      sides.push(side);
    }
    if (sides.length === 0) this.#doors(cell, 1, false);
    else this.#doorSides.set(cell, sides);
  }

  readonly #houseRooms: Rect[] = [];

  /** A block split into four small rooms, each opening onto the next. */
  #subdivide(cell: Cell): void {
    const b = this.#b;
    const { inner } = cell;
    const mx = inner.x + Math.floor(inner.width / 2);
    const my = inner.y + Math.floor(inner.height / 2);
    b.fill({ x: mx, y: inner.y, width: 1, height: inner.height }, 'wall', 'built');
    b.fill({ x: inner.x, y: my, width: inner.width, height: 1 }, 'wall', 'built');
    this.#door(mx, inner.y + b.random.int(0, my - inner.y - 1), 'door', { x: 1, y: 0 });
    this.#door(mx, my + 1 + b.random.int(0, inner.y + inner.height - my - 2), 'door', { x: 1, y: 0 });
    this.#door(inner.x + b.random.int(0, mx - inner.x - 1), my, 'door', { x: 0, y: 1 });
    this.#door(mx + 1 + b.random.int(0, inner.x + inner.width - mx - 2), my, 'door', { x: 0, y: 1 });
  }

  /** A tower in a corner block's outer corner: a small square room with a spiral stair, and arrow slits. */
  #tower(cell: Cell): void {
    const b = this.#b;
    const { inner } = cell;
    const right = cell.c === this.#columns - 1;
    const bottom = cell.r === this.#rows - 1;
    const tx = right ? inner.x + inner.width - 3 : inner.x;
    const ty = bottom ? inner.y + inner.height - 3 : inner.y;
    const wallX = right ? tx - 1 : tx + 3;
    const wallY = bottom ? ty - 1 : ty + 3;
    b.fill({ x: wallX, y: Math.min(ty, wallY), width: 1, height: 4 }, 'wall', 'built');
    b.fill({ x: Math.min(tx, wallX), y: wallY, width: 4, height: 1 }, 'wall', 'built');
    const door = b.random.chance(0.5) ? { x: wallX, y: ty + 1 } : { x: tx + 1, y: wallY };
    this.#door(door.x, door.y, 'door', door.x === wallX ? { x: right ? -1 : 1, y: 0 } : { x: 0, y: bottom ? -1 : 1 });
    for (let y = Math.min(ty, wallY); y <= Math.max(ty + 2, wallY); y++) {
      for (let x = Math.min(tx, wallX); x <= Math.max(tx + 2, wallX); x++) this.#reserved.add(this.#key(x, y));
    }
    this.#towerSpots.push({ x: right ? tx + 2 : tx, y: bottom ? ty + 2 : ty }, { x: right ? cell.rect.x + cell.rect.width - 1 : cell.rect.x, y: ty + 1 });
    this.towers++;
  }

  /** Each tower's stair corner, then an outer wall square for an arrow slit. */
  readonly #towerSpots: Point[] = [];

  /**
   * The castle's keep: a moat of deep water two wide round the big room's
   * edge, one drawbridge across it to a portcullis gate, and inside, a hall
   * with a tower in each corner.
   */
  #keep(big: Big): void {
    const b = this.#b;
    const { rect } = big;
    for (let y = rect.y; y < rect.y + rect.height; y++) {
      for (let x = rect.x; x < rect.x + rect.width; x++) {
        const ring = Math.min(x - rect.x, y - rect.y, rect.x + rect.width - 1 - x, rect.y + rect.height - 1 - y);
        if (ring <= 1) b.set(x, y, 'deepWater', 'built', false);
        else if (ring === 2) b.set(x, y, 'wall', 'built', false);
        else b.set(x, y, 'floor', 'built', false);
      }
    }
    // The drawbridge, on a side with a corridor beyond, in the middle.
    const sides: Side[] = [];
    if (big.r1 < this.#rows - 1) sides.push('bottom');
    if (big.r0 > 0) sides.push('top');
    if (big.c0 > 0) sides.push('left');
    if (big.c1 < this.#columns - 1) sides.push('right');
    const side = b.random.pick(sides);
    const vertical = side === 'top' || side === 'bottom';
    const mid = vertical ? rect.x + Math.floor(rect.width / 2) - 1 : rect.y + Math.floor(rect.height / 2) - 1;
    const turn = side === 'bottom' ? 0 : side === 'left' ? 1 : side === 'top' ? 2 : 3;
    for (let ring = 0; ring <= 2; ring++) {
      for (const along of [mid, mid + 1]) {
        const x = vertical ? along : side === 'left' ? rect.x + ring : rect.x + rect.width - 1 - ring;
        const y = vertical ? (side === 'top' ? rect.y + ring : rect.y + rect.height - 1 - ring) : along;
        if (ring < 2) {
          b.set(x, y, 'bridge', 'built', false);
          this.#reserved.add(this.#key(x, y));
          this.#put('drawbridge', x, y, false, turn);
        } else {
          const out = vertical ? { x: 0, y: side === 'top' ? -1 : 1 } : { x: side === 'left' ? -1 : 1, y: 0 };
          this.#door(x, y, 'portcullis', out);
          this.#put('gatehouse-arch', x, y, false, turn);
          if (along === mid) this.#put('wall-lever-up', x - (vertical ? 1 : 0), y - (vertical ? 0 : 1), false, turn);
        }
      }
    }
    this.#keepRect = { x: rect.x + 3, y: rect.y + 3, width: rect.width - 6, height: rect.height - 6 };
    this.#keepSide = side;
    // Towers in the keep's four corners.
    const k = this.#keepRect;
    for (const [right, bottom] of [
      [false, false],
      [true, false],
      [false, true],
      [true, true],
    ] as const) {
      const tx = right ? k.x + k.width - 3 : k.x;
      const ty = bottom ? k.y + k.height - 3 : k.y;
      const wallX = right ? tx - 1 : tx + 3;
      const wallY = bottom ? ty - 1 : ty + 3;
      b.fill({ x: wallX, y: Math.min(ty, wallY), width: 1, height: 4 }, 'wall', 'built');
      b.fill({ x: Math.min(tx, wallX), y: wallY, width: 4, height: 1 }, 'wall', 'built');
      const doorAt = { x: tx + 1, y: wallY };
      this.#door(doorAt.x, doorAt.y, 'door', { x: 0, y: bottom ? -1 : 1 });
      for (let y = Math.min(ty, wallY); y <= Math.max(ty + 2, wallY); y++) {
        for (let x = Math.min(tx, wallX); x <= Math.max(tx + 2, wallX); x++) this.#reserved.add(this.#key(x, y));
      }
      this.#towerSpots.push({ x: right ? tx + 2 : tx, y: bottom ? ty + 2 : ty }, { x: right ? k.x + k.width : k.x - 1, y: ty + 1 });
      this.towers++;
    }
  }

  #keepRect: Rect | null = null;
  #keepSide: Side = 'bottom';

  /** Whether furniture that blocks may stand here: plain floor, kept clear of doors, gates and bridges. */
  #blockable(x: number, y: number): boolean {
    const b = this.#b;
    if (b.ground(x, y) !== 'floor' || this.#reserved.has(this.#key(x, y)) || this.#taken.has(this.#key(x, y))) return false;
    return SIDES.every(([dx, dy]) => !DOORLIKE.has(b.ground(x + dx, y + dy)));
  }

  /** Place a piece if the square is free. */
  #put(id: string, x: number, y: number, blocks: boolean, turn = 0): boolean {
    const b = this.#b;
    const k = this.#key(x, y);
    if (this.#taken.has(k)) return false;
    if (blocks && !this.#blockable(x, y)) return false;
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

  /** Dress every set room. */
  furnish(plan: Map<Cell, string>, big: Big | null): void {
    for (const spot of this.#towerSpots.filter((_, i) => i % 2 === 0)) this.#put('spiral-stair-turret', spot.x, spot.y, true);
    for (const spot of this.#towerSpots.filter((_, i) => i % 2 === 1)) this.#onWall('arrow-slit-wall', spot.x, spot.y);
    for (const [cell, kind] of plan) {
      const inner = cell.inner;
      if (kind === 'barracks') this.#barracks(inner);
      else if (kind === 'armoury') this.#armoury(inner);
      else if (kind === 'mess') this.#mess(inner);
      else if (kind === 'courtyard') this.#courtyard(inner, false);
      else if (kind === 'shop') this.#shop(cell);
      else if (kind === 'market') this.#market(inner);
      else if (kind === 'tavern') this.#tavern(inner);
      else if (kind === 'cellar' || kind === 'cellars') this.#cellar(cell, kind === 'cellars');
      else if (kind === 'houses') this.#furnishHouses(inner);
      else if (kind === 'gatehouse') this.#guardrooms(inner);
    }
    if (big) {
      const inner = { x: big.rect.x + 1, y: big.rect.y + 1, width: big.rect.width - 2, height: big.rect.height - 2 };
      if (big.kind === 'pillar hall') this.#pillarHall(inner);
      else if (big.kind === 'parade') this.#courtyard(inner, true);
      else if (big.kind === 'keep' && this.#keepRect) this.#keepHall(this.#keepRect);
    }
    if (!this.#b.features.some((f) => f.id === 'dwarf-king-statue')) {
      const yard = [...plan].find(([, kind]) => kind === 'courtyard' || kind === 'mess' || kind === 'armoury');
      if (yard) this.#statue(yard[0].inner);
    }
  }

  #barracks(inner: Rect): void {
    const top = inner.y;
    const bottom = inner.y + inner.height - 1;
    for (let x = inner.x + 1; x < inner.x + inner.width - 1; x += 2) {
      this.#put('bunk-bed', x, top, true, 0);
      this.#put('bunk-bed', x, bottom, true, 2);
    }
    if (inner.height >= 8) {
      const mid = inner.y + Math.floor(inner.height / 2);
      for (let x = inner.x + 3; x < inner.x + inner.width - 3; x += 2) this.#put('bunk-bed', x, mid, true, x % 4 === 0 ? 0 : 2);
    }
    const mid = inner.y + Math.floor(inner.height / 2) - 1;
    this.#put('weapon-rack', inner.x, mid, true, 3);
    this.#put('weapon-rack', inner.x + inner.width - 1, mid, true, 1);
    this.#onRoomWall('wall-torch', inner);
    if (this.#b.random.chance(0.5)) this.#onRoomWall('wall-banner', inner);
  }

  #armoury(inner: Rect): void {
    const b = this.#b;
    for (let x = inner.x + 1; x < inner.x + inner.width - 1; x += 2) {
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
    for (let y = inner.y + 2; y < inner.y + inner.height - 2; y += 3) {
      for (let x = inner.x + 2; x < inner.x + inner.width - 2; x += 3) this.#put('table-and-stools', x, y, true, 0);
    }
    this.#put('barrel', inner.x, inner.y, true);
    this.#put('barrel', inner.x + inner.width - 1, inner.y, true);
    this.#onRoomWall('wall-torch', inner);
    this.#onRoomWall('torch-sconce', inner);
  }

  /** An open courtyard: a brazier, banners, worn flagstones. The parade ground is a big one, ringed with banners. */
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
      for (let x = inner.x + 4; x < inner.x + inner.width - 4; x += 4) {
        this.#put('banner-pole', x, inner.y + 1, true);
        this.#put('banner-pole', x, inner.y + inner.height - 2, true);
      }
      this.#put('brazier', inner.x + 2, c.y, true);
      this.#put('brazier', inner.x + inner.width - 3, c.y, true);
      this.#statue({ x: inner.x, y: inner.y, width: inner.width, height: 1 });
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

  /** The dwarf dealer's shop: shelves on the back wall, a counter before them, the dealer between, goods in front. */
  #shop(cell: Cell): void {
    const b = this.#b;
    const inner = cell.inner;
    const door = (this.#doorSides.get(cell) ?? ['bottom'])[0] ?? 'bottom';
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
    const gap = b.random.chance(0.5) ? 1 : length - 2;
    for (let u = 1; u < length - 1; u++) {
      if (u === gap) continue;
      const p = at(u, 2);
      this.#put('shop-counter', p.x, p.y, true, facing);
    }
    const keeper = at(Math.floor(length / 2), 1);
    this.#put('shopkeeper', keeper.x, keeper.y, false, facing);
    for (let n = between(b.random, TUNING.shopGoods), u = 2; n > 0 && u < length - 2; n--, u += 2) {
      const p = at(u, 3);
      if (b.ground(p.x, p.y) !== 'floor' || this.#taken.has(this.#key(p.x, p.y))) continue;
      this.#taken.add(this.#key(p.x, p.y));
      b.items.push({ id: b.random.pick(['broadsword', 'mail-shirt', 'plate-cuirass', 'helmet', 'shield', 'axe', 'mace', 'spear']), x: p.x, y: p.y });
    }
    if (depth > 5) this.#scatter('barrel', { ...at(0, depth - 1), width: 1, height: 1 }, 1, true);
    this.#onRoomWall('torch-sconce', inner);
    this.#onRoomWall('torch-sconce', inner);
  }

  #market(inner: Rect): void {
    const b = this.#b;
    for (const [y, turn] of [
      [inner.y + 1, 0],
      [inner.y + inner.height - 2, 2],
    ] as const) {
      for (let x = inner.x + 1 + b.random.int(0, 1); x < inner.x + inner.width - 1; x += 3) this.#put('market-stall', x, y, true, turn);
    }
    this.#scatter('crate', inner, b.random.int(1, 3), true);
    this.#scatter('barrel', inner, b.random.int(1, 2), true);
    this.#onRoomWall('notice-board', inner);
    this.#onRoomWall('wall-torch', inner);
    this.#onRoomWall('wall-torch', inner);
  }

  #tavern(inner: Rect): void {
    const b = this.#b;
    const end = b.random.chance(0.5) ? inner.x : inner.x + inner.width - 1;
    for (let y = inner.y; y < inner.y + inner.height; y += 1) if (b.random.chance(0.7)) this.#put('barrel', end, y, true);
    const from = end === inner.x ? inner.x + 2 : inner.x + 1;
    for (let y = inner.y + 1; y < inner.y + inner.height - 1; y += 3) {
      for (let x = from + ((y - inner.y) % 2); x < from + inner.width - 3; x += 3) this.#put('table-and-stools', x, y, true, b.random.int(0, 3));
    }
    this.#onRoomWall('wall-torch', inner);
    this.#onRoomWall('wall-torch', inner);
    this.#onRoomWall('torch-sconce', inner);
  }

  /** Mushroom cellars: trays in rows with aisles between, castle mushrooms in the stone, an odd giant mushroom. */
  #cellar(cell: Cell, split: boolean): void {
    const b = this.#b;
    const inner = cell.inner;
    const mx = inner.x + Math.floor(inner.width / 2);
    const my = inner.y + Math.floor(inner.height / 2);
    const rooms = split
      ? [
          { x: inner.x, y: inner.y, width: mx - inner.x, height: my - inner.y },
          { x: mx + 1, y: inner.y, width: inner.x + inner.width - mx - 1, height: my - inner.y },
          { x: inner.x, y: my + 1, width: mx - inner.x, height: inner.y + inner.height - my - 1 },
          { x: mx + 1, y: my + 1, width: inner.x + inner.width - mx - 1, height: inner.y + inner.height - my - 1 },
        ]
      : [inner];
    for (const room of rooms) {
      for (let y = room.y + 1; y < room.y + room.height - 1; y += 2) {
        for (let x = room.x + 1; x < room.x + room.width - 1; x++) {
          if ((x - room.x) % 3 !== 0) this.#put('mushroom-tray', x, y, true, 1);
        }
      }
      this.#scatter('castle-mushroom', room, b.random.int(1, 3), false);
    }
    this.#scatter('giant-mushroom', inner, split ? 2 : 1, true);
  }

  #furnishHouses(inner: Rect): void {
    const b = this.#b;
    for (const house of this.#houseRooms.filter((h) => h.x >= inner.x && h.x < inner.x + inner.width && h.y >= inner.y && h.y < inner.y + inner.height)) {
      this.#scatter(b.random.pick(['table-and-stools', 'barrel', 'crate', 'bunk-bed']), house, 1, true);
      if (b.random.chance(0.5)) this.#onRoomWall('torch-sconce', house);
    }
    if (b.random.chance(0.6)) this.#onRoomWall('wall-torch', inner);
  }

  /** The gatehouse's guardrooms: a weapon rack each. The gatehouse is kept dark. */
  #guardrooms(inner: Rect): void {
    const py = inner.y + Math.floor(inner.height / 2) - 1;
    this.#scatter('weapon-rack', { x: inner.x, y: inner.y, width: inner.width, height: py - 1 - inner.y }, 1, true);
    this.#scatter('spiral-stair-turret', { x: inner.x, y: py + 3, width: inner.width, height: inner.y + inner.height - py - 3 }, 1, true);
  }

  /** A vast hall of pillars, each with its eight neighbours open; the dwarf king's statue at one end. */
  #pillarHall(inner: Rect): void {
    const b = this.#b;
    const pitch = TUNING.pillarPitch;
    for (let y = inner.y + 2; y <= inner.y + inner.height - 3; y += pitch) {
      for (let x = inner.x + 2; x <= inner.x + inner.width - 3; x += pitch) {
        if (this.#reserved.has(this.#key(x, y)) || b.ground(x, y) !== 'floor') continue;
        b.setIfSafe(x, y, 'pillar', 'built');
        this.#taken.add(this.#key(x, y));
        for (const [dx, dy] of [...SIDES, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) this.#reserved.add(this.#key(x + dx, y + dy));
      }
    }
    this.#statue(inner);
    for (let n = 0; n < 4; n++) this.#onRoomWall('wall-torch', inner);
    for (let n = 0; n < 3; n++) this.#onRoomWall('wall-banner', inner);
  }

  /** The keep's hall: the dwarf king's statue facing the gate, banners, braziers. */
  #keepHall(k: Rect): void {
    const statueY = this.#keepSide === 'top' ? k.y + k.height - 1 : k.y;
    const hall = { x: k.x + 4, y: k.y, width: k.width - 8, height: k.height };
    if (this.#keepSide === 'top' || this.#keepSide === 'bottom') this.#statue({ x: hall.x, y: statueY, width: hall.width, height: 1 });
    else this.#statue(hall);
    this.#put('brazier', k.x + Math.floor(k.width / 2) - 3, k.y + Math.floor(k.height / 2), true);
    this.#put('brazier', k.x + Math.floor(k.width / 2) + 3, k.y + Math.floor(k.height / 2), true);
    this.#scatter('banner-pole', hall, 2, true);
    this.#onRoomWall('wall-banner', k);
    this.#onRoomWall('wall-banner', k);
  }

  /** Torches along the corridors, banners, pressure plates and mushrooms in the stone. */
  atmosphere(): void {
    const b = this.#b;
    // Torches on the corridor walls, every few squares.
    let next = between(b.random, TUNING.torchSpacing);
    for (let y = 1; y < b.height - 1; y++) {
      for (let x = 1; x < b.width - 1; x++) {
        if (b.ground(x, y) !== 'wall' || !SIDES.some(([dx, dy]) => b.ground(x + dx, y + dy) === 'corridor')) continue;
        if (--next > 0) continue;
        // The gatehouses stay dark: no torch near a portcullis.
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
        if (g === 'corridor' && !this.#taken.has(this.#key(x, y))) corridors.push({ x, y });
        if (g === 'floor' && !this.#taken.has(this.#key(x, y)) && !this.#reserved.has(this.#key(x, y))) floors.push({ x, y });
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

  /** Age and neglect: rubble on corridors and floors, never cutting the stairs apart. */
  damage(): void {
    const b = this.#b;
    const r = b.random;
    for (let n = between(r, TUNING.rubble), tries = 0; n > 0 && tries < 400; tries++) {
      const x = r.int(1, b.width - 2);
      const y = r.int(1, b.height - 2);
      const g = b.ground(x, y);
      if ((g !== 'corridor' && g !== 'floor') || this.#taken.has(this.#key(x, y)) || this.#reserved.has(this.#key(x, y))) continue;
      if (!SIDES.every(([dx, dy]) => !DOORLIKE.has(b.ground(x + dx, y + dy)))) continue;
      if (b.setIfSafe(x, y, 'rubble', 'built')) {
        this.#taken.add(this.#key(x, y));
        n--;
      }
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
