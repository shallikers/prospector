import type { Point } from '../../../grid';
import { LevelBuilder, between, centreOf, type Rect } from '../../level';
import { cut, doorwaysOf, drift, squaresOf, walkDistance, type CutOptions } from './digging';
import { layRails, runOn } from './rails';

/**
 * Old mine workings, laid out like Hack, for the Old Mine and for the
 * workings round the Mine Town: small chambers one to a cell of a rough
 * grid, long single-width winding passages between them, loops, dead-end
 * chambers, dead-end passages, drifts and a rail line.
 */

/** The tuning the workings need, from a biome's data file. */
export interface MineTuning {
  readonly cellWidth: number;
  readonly cellHeight: number;
  readonly chamberWidth: readonly number[];
  readonly chamberHeight: readonly number[];
  readonly builtRoomWidth?: readonly number[];
  readonly builtRoomHeight?: readonly number[];
  readonly naturalPocketSize: readonly number[];
  readonly deadEndRooms: readonly number[];
  readonly deadEndRoomWidth: readonly number[];
  readonly deadEndRoomHeight: readonly number[];
  readonly deadEndRoomReach: readonly number[];
  readonly bendEvery: number;
  readonly mostBends: number;
  readonly bendSwing: readonly number[];
  readonly loops: readonly number[];
  readonly loopReach: number;
  readonly blindPassages: readonly number[];
  readonly blindLength: readonly number[];
  readonly crosscuts: readonly number[];
  readonly crosscutReach: number;
  readonly drifts: readonly number[];
  readonly driftLength: readonly number[];
  readonly driftFindChance: number;
  readonly driftFinds: readonly string[];
  readonly railChance: number;
  readonly railLength: readonly number[];
  readonly railBendCost: number;
  readonly secondCartChance: number;
  readonly bendCost: number;
  readonly besideCost: number;
  readonly nearCost: number;
  readonly wander: number;
  readonly edgeMargin: number;
}

export type Kind = 'chamber' | 'office' | 'store' | 'pocket' | 'side' | 'town';

export interface Working {
  /** The floor's bounding rectangle. */
  readonly rect: Rect;
  readonly kind: Kind;
  readonly lit: boolean;
  readonly built: boolean;
  /** The floor squares. */
  readonly squares: Point[];
}

/** A rail line: the squares it runs along, in order, from one end chamber to the other. */
export interface Rail {
  readonly line: Point[];
}

export type Tree = Map<Working, Set<Working>>;

/** The miners at work on one level: the builder and the tuning, with the digging tools. */
export class Mine {
  readonly b: LevelBuilder;
  readonly t: MineTuning;
  /** A rectangle the workings keep out of, such as the town. */
  readonly avoid: Rect | null;

  constructor(b: LevelBuilder, t: MineTuning, avoid: Rect | null = null) {
    this.b = b;
    this.t = t;
    this.avoid = avoid;
  }

  cutting(extra: Partial<CutOptions> = {}): CutOptions {
    return {
      bend: this.t.bendCost,
      beside: this.t.besideCost,
      near: this.t.nearCost,
      wander: this.t.wander,
      cross: 4,
      margin: this.t.edgeMargin,
      crossable: new Set(['corridor']),
      ...extra,
    };
  }

  /** Whether a rectangle, with a margin, overlaps the rectangle the workings keep out of. */
  #inAvoid(rect: Rect, margin: number): boolean {
    const a = this.avoid;
    if (!a) return false;
    return rect.x - margin < a.x + a.width && rect.x + rect.width + margin > a.x && rect.y - margin < a.y + a.height && rect.y + rect.height + margin > a.y;
  }

  /**
   * The workings, spread out by a rough grid of cells, one to a cell, as Hack
   * spreads its rooms, in the order of the kinds given. Some cells stay
   * empty rock.
   */
  layWorkings(workings: Working[], kinds: readonly Kind[], dark: number): void {
    const { b, t } = this;
    const columns = Math.max(3, Math.floor((b.width - 2) / t.cellWidth));
    const rows = Math.max(2, Math.floor((b.height - 2) / t.cellHeight));
    const cellWidth = (b.width - 2) / columns;
    const cellHeight = (b.height - 2) / rows;
    const area = (c: number): Rect => ({ x: 1 + (c % columns) * cellWidth, y: 1 + Math.floor(c / columns) * cellHeight, width: cellWidth, height: cellHeight });
    // Cells mostly inside the avoided rectangle are left out.
    const cells = this.#spreadOrder(columns, rows).filter((c) => {
      const r = area(c);
      return !this.#inAvoid({ x: r.x + r.width / 4, y: r.y + r.height / 4, width: r.width / 2, height: r.height / 2 }, 0);
    });
    let cell = 0;
    for (const kind of kinds) {
      for (let attempt = 0; attempt < 4; attempt++) {
        const c = cells[cell++];
        if (c === undefined) break;
        if (this.placeWorking(workings, kind, area(c), dark)) break;
      }
    }
  }

  /**
   * The cells in an order that spreads the workings out: each next cell is
   * the one farthest from those already taken, so no wide band is left empty.
   */
  #spreadOrder(columns: number, rows: number): number[] {
    const { b } = this;
    const left = b.random.shuffle([...Array(columns * rows).keys()]);
    const order: number[] = [];
    const far = (c: number): number => Math.min(...order.map((o) => Math.abs((o % columns) - (c % columns)) + Math.abs(Math.floor(o / columns) - Math.floor(c / columns))));
    while (left.length > 0) {
      let best = 0;
      if (order.length > 0) {
        let most = -1;
        left.forEach((c, i) => {
          const d = far(c) + b.random.next() * 0.9;
          if (d > most) {
            most = d;
            best = i;
          }
        });
      }
      order.push(...left.splice(best, 1));
    }
    return order;
  }

  #sizeFor(kind: Kind): { width: number; height: number } {
    const { b, t } = this;
    if (kind === 'pocket') return { width: t.naturalPocketSize[0] ?? 7, height: t.naturalPocketSize[1] ?? 5 };
    if (kind === 'office' || kind === 'store') return { width: between(b.random, t.builtRoomWidth ?? [3, 5]), height: between(b.random, t.builtRoomHeight ?? [3, 3]) };
    if (kind === 'side') return { width: between(b.random, t.deadEndRoomWidth), height: between(b.random, t.deadEndRoomHeight) };
    return { width: between(b.random, t.chamberWidth), height: between(b.random, t.chamberHeight) };
  }

  /** Cut one working at a free spot in an area. Returns it, or null when there was no room. */
  placeWorking(workings: Working[], kind: Kind, area: Rect, dark: number, margin = 2): Working | null {
    const { b } = this;
    const built = kind === 'office' || kind === 'store';
    for (let tries = 0; tries < 25; tries++) {
      const size = this.#sizeFor(kind);
      const left = Math.max(2, Math.floor(area.x));
      const top = Math.max(2, Math.floor(area.y));
      const right = Math.min(b.width - 3 - size.width, Math.floor(area.x + area.width) - size.width);
      const bottom = Math.min(b.height - 3 - size.height, Math.floor(area.y + area.height) - size.height);
      if (right < left || bottom < top) continue;
      const rect = { x: b.random.int(left, right), y: b.random.int(top, bottom), ...size };
      const outer = built ? { x: rect.x - 1, y: rect.y - 1, width: rect.width + 2, height: rect.height + 2 } : rect;
      if (!b.isClear(outer, margin) || this.#inAvoid(outer, 2)) continue;
      // The office and the store are kept lit; the miners work by lamplight.
      const lit = built || !b.random.chance(dark);
      let working: Working;
      if (built) {
        b.room(rect, lit);
        working = { rect, kind, lit, built, squares: squaresOf(rect) };
      } else if (kind === 'pocket') {
        const squares = this.#cavePocket(rect, lit);
        if (squares.length === 0) continue;
        working = { rect, kind, lit, built, squares };
      } else {
        b.fill(rect, 'floor', 'dug', lit);
        working = { rect, kind, lit, built, squares: squaresOf(rect) };
      }
      workings.push(working);
      return working;
    }
    return null;
  }

  /** A small natural cave grown in a rectangle: only its largest part is kept. */
  #cavePocket(rect: Rect, lit: boolean): Point[] {
    const { b } = this;
    b.caves(rect, 0.62, 3, 'natural', lit);
    const inside = new Set(squaresOf(rect).filter((p) => b.ground(p.x, p.y) === 'floor').map((p) => p.y * b.width + p.x));
    let best: Point[] = [];
    const seen = new Set<number>();
    for (const k of inside) {
      if (seen.has(k)) continue;
      const part: Point[] = [];
      const queue = [k];
      seen.add(k);
      while (queue.length > 0) {
        const here = queue.pop()!;
        part.push({ x: here % b.width, y: Math.floor(here / b.width) });
        for (const n of [here + 1, here - 1, here + b.width, here - b.width]) {
          if (inside.has(n) && !seen.has(n)) {
            seen.add(n);
            queue.push(n);
          }
        }
      }
      if (part.length > best.length) best = part;
    }
    const keep = new Set(best.map((p) => p.y * b.width + p.x));
    for (const k of inside) if (!keep.has(k) || best.length < 8) b.set(k % b.width, Math.floor(k / b.width), 'rock', 'natural', false);
    return best.length < 8 ? [] : best;
  }

  /**
   * Turning points for a winding passage between two points: spaced along the
   * straight line between them, each pushed off to one side by a random
   * swing, so the passage zigzags. Only points in solid rock are kept.
   */
  #bendsBetween(p: Point, q: Point): Point[] {
    const { b, t } = this;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const length = Math.abs(dx) + Math.abs(dy);
    const count = Math.min(t.mostBends, Math.floor(length / t.bendEvery));
    const out: Point[] = [];
    // The swing goes across the main way of travel.
    const across = Math.abs(dx) >= Math.abs(dy) ? { x: 0, y: 1 } : { x: 1, y: 0 };
    let side = b.random.chance(0.5) ? 1 : -1;
    for (let i = 1; i <= count; i++) {
      const f = i / (count + 1);
      const swing = between(b.random, t.bendSwing) * side;
      side = b.random.chance(0.75) ? -side : side;
      const x = Math.round(p.x + dx * f + across.x * swing);
      const y = Math.round(p.y + dy * f + across.y * swing);
      const bend = { x: Math.min(b.width - 3, Math.max(2, x)), y: Math.min(b.height - 3, Math.max(2, y)) };
      if (b.isClear({ x: bend.x, y: bend.y, width: 1, height: 1 }, 2)) out.push(bend);
    }
    return out;
  }

  /**
   * Dig a winding passage between two sets of squares, through the turning
   * points between them. Falls back to a plain cut if a leg cannot be dug.
   * Returns the squares it opened, or null when it found no way.
   */
  windingCut(from: readonly Point[], to: readonly Point[], options: CutOptions): Point[] | null {
    const { b } = this;
    const p = from[Math.floor(from.length / 2)] ?? from[0];
    const q = nearestTo(p, to);
    if (!p || !q) return null;
    const opened: Point[] = [];
    let start: readonly Point[] = from;
    for (const bend of this.#bendsBetween(p, q)) {
      if (b.ground(bend.x, bend.y) !== 'rock') continue;
      const leg = cut(b, start, [bend], options);
      if (!leg) break;
      b.set(bend.x, bend.y, 'corridor', 'dug', false);
      opened.push(...leg, bend);
      start = [bend];
    }
    const last = cut(b, start, to, options) ?? (start !== from ? cut(b, from, to, options) : null);
    return last ? [...opened, ...last] : null;
  }

  /** Whether any of these squares is part of a two-by-two block of open ground: a passage that has run against another. */
  #widens(squares: readonly Point[]): boolean {
    const { b } = this;
    const open = (x: number, y: number): boolean => b.ground(x, y) !== 'rock' && b.ground(x, y) !== 'wall';
    return squares.some((p) =>
      [
        [0, 0],
        [-1, 0],
        [0, -1],
        [-1, -1],
      ].some(([dx = 0, dy = 0]) => open(p.x + dx, p.y + dy) && open(p.x + dx + 1, p.y + dy) && open(p.x + dx, p.y + dy + 1) && open(p.x + dx + 1, p.y + dy + 1)),
    );
  }

  /**
   * An optional passage, such as a dead end: dug only if it keeps rock on
   * both sides all along. Returns its squares, or null, leaving the rock as
   * it was, when it found no way or ran against open ground.
   */
  #optionalCut(from: readonly Point[], to: readonly Point[], keep: readonly Point[] = []): Point[] | null {
    const { b } = this;
    // A short passage: search only round its two ends.
    const all = [...from, ...to];
    const pad = 6;
    const x = Math.min(...all.map((p) => p.x)) - pad;
    const y = Math.min(...all.map((p) => p.y)) - pad;
    const within = { x, y, width: Math.max(...all.map((p) => p.x)) + pad - x + 1, height: Math.max(...all.map((p) => p.y)) + pad - y + 1 };
    const dug = this.windingCut(from, to, this.cutting({ cross: Infinity, within }));
    if (!dug) return null;
    for (const p of keep) b.set(p.x, p.y, 'corridor', 'dug', false);
    if (!this.#widens([...dug, ...keep])) return dug;
    for (const p of [...dug, ...keep]) b.set(p.x, p.y, 'rock', 'natural', false);
    return null;
  }

  /** Dig a passage between two workings, through doors where they are built. */
  join(a: Working, c: Working): boolean {
    // Dig from the small working towards the town, not out of the town.
    if (a.kind === 'town') [a, c] = [c, a];
    const doorways = new Set<number>();
    for (const w of [a, c]) if (w.built) for (const k of doorwaysOf(this.b, w.rect)) doorways.add(k);
    return this.windingCut(a.squares, c.squares, this.cutting({ doorways })) !== null;
  }

  /**
   * The rail line: a haulage drift with few bends between two dug chambers
   * far apart across the mine. Returns the line, from one chamber's far end
   * to the other's, or null when no two chambers suit.
   */
  railLine(workings: readonly Working[], tree: Tree): Rail | null {
    const { b, t } = this;
    if (!b.random.chance(t.railChance)) return null;
    const dug = workings.filter((w) => w.kind === 'chamber');
    const span = Math.max(b.width, b.height);
    const reach = span * (t.railLength[1] ?? 0.7);
    const least = span * (t.railLength[0] ?? 0.4);
    const pairs: [Working, Working, number][] = [];
    for (let i = 0; i < dug.length; i++) {
      for (let j = i + 1; j < dug.length; j++) {
        const p = centreOf(dug[i]!.rect);
        const q = centreOf(dug[j]!.rect);
        const d = Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y));
        if (d <= reach) pairs.push([dug[i]!, dug[j]!, d]);
      }
    }
    // Pairs far enough apart first, in a random order; then the rest, farthest first.
    const order = b.random.shuffle(pairs).sort((p, q) => (p[2] >= least ? least : p[2]) - (q[2] >= least ? least : q[2])).reverse();
    // A few tries only: a failed search covers the whole map.
    for (const [p, q] of order.slice(0, 6)) {
      const path = cut(b, p.squares, q.squares, this.cutting({ bend: t.railBendCost, wander: 0.3, cross: Infinity }));
      if (!path || path.length < 4) continue;
      link(tree, p, q);
      // The cut runs from q back to p; turn it round and carry it on into both chambers.
      const line = path.reverse();
      const intoQ = runOn(b, line, 4);
      const intoP = runOn(b, [...line].reverse(), 4).reverse();
      return { line: [...intoP, ...line, ...intoQ] };
    }
    return null;
  }

  /**
   * Lay the track along the rail line, then put a cart at one end; when
   * wrecked, the cart lies part way along under a fall of rubble.
   * Returns the squares with track.
   */
  layTrack(rail: Rail, wrecked: boolean): Set<number> {
    const { b, t } = this;
    const laid = layRails(b, rail.line);
    const free = (p: Point): boolean => {
      const g = b.ground(p.x, p.y);
      return g === 'corridor' || g === 'floor';
    };
    const line = rail.line.filter(free);
    const end = b.random.chance(0.5) ? line[0] : line[line.length - 1];
    if (wrecked) {
      const at = line[Math.floor(line.length * b.random.range(0.35, 0.65))];
      if (at) {
        b.feature('broken-cart', at.x, at.y, false);
        const i = rail.line.indexOf(at);
        for (const n of [rail.line[i + 1], rail.line[i + 2]]) if (n && free(n)) b.setIfSafe(n.x, n.y, 'rubble');
        b.notes.push('A rail line runs through part of the mine. A cart lies wrecked on it under a fall of rock.');
      }
      if (end) b.feature('mine-cart', end.x, end.y, false);
    } else {
      if (end) b.feature('mine-cart', end.x, end.y, false);
      const second = b.random.chance(t.secondCartChance) ? line[Math.floor(line.length * b.random.range(0.3, 0.7))] : undefined;
      if (second && second !== end) b.feature('mine-cart', second.x, second.y, false);
      b.notes.push(`A rail line runs through part of the mine, with ${second ? 'two carts' : 'a cart'} on the track.`);
    }
    return laid;
  }

  /** The main ways: each working joined to its nearest neighbour in the network, as a tree. */
  joinAll(workings: readonly Working[], tree: Tree): void {
    const joined = new Set<Working>();
    const first = workings.find((w) => (tree.get(w)?.size ?? 0) > 0) ?? workings[0];
    if (!first) return;
    joined.add(first);
    for (const q of tree.get(first) ?? []) joined.add(q);
    while (joined.size < workings.length) {
      let best: [Working, Working] | null = null;
      let bestDistance = Infinity;
      for (const p of joined) {
        for (const q of workings) {
          if (joined.has(q)) continue;
          const d = distance(p, q);
          if (d < bestDistance) {
            bestDistance = d;
            best = [p, q];
          }
        }
      }
      if (!best) break;
      joined.add(best[1]);
      if (this.join(best[0], best[1])) link(tree, best[0], best[1]);
    }
  }

  /** Extra passages between workings that are near in the rock but far apart along the tree, so there are ways round. */
  addLoops(workings: readonly Working[], tree: Tree): number {
    const { b, t } = this;
    const wanted = between(b.random, t.loops);
    const pairs: [Working, Working, number][] = [];
    for (let i = 0; i < workings.length; i++) {
      for (let j = i + 1; j < workings.length; j++) {
        const p = workings[i]!;
        const q = workings[j]!;
        if (distance(p, q) > t.loopReach) continue;
        const h = hops(tree, p, q);
        if (h >= 2) pairs.push([p, q, h]);
      }
    }
    // Prefer the pairs that make the longest round trips.
    const order = b.random.shuffle(pairs).sort((p, q) => Math.min(q[2], 6) - Math.min(p[2], 6));
    let made = 0;
    for (const [p, q] of order) {
      if (made >= wanted) break;
      if (this.join(p, q)) {
        made++;
        link(tree, p, q);
      }
    }
    return made;
  }

  corridors(): Point[] {
    const { b } = this;
    const out: Point[] = [];
    for (let y = 1; y < b.height - 1; y++) for (let x = 1; x < b.width - 1; x++) if (b.ground(x, y) === 'corridor') out.push({ x, y });
    return out;
  }

  /**
   * Dead-end chambers: small workings in empty rock, each reached by one
   * winding passage off the nearest passage, and no other way.
   */
  addDeadEndRooms(workings: Working[], dark: number): number {
    const { b, t } = this;
    const wanted = between(b.random, t.deadEndRooms);
    let made = 0;
    for (let tries = 0; tries < 20 + wanted * 10 && made < wanted; tries++) {
      const area = { x: 2, y: 2, width: b.width - 4, height: b.height - 4 };
      const before = workings.length;
      const room = this.placeWorking(workings, 'side', area, dark, 3);
      if (!room) continue;
      const c = centreOf(room.rect);
      const near = this.corridors().filter((p) => {
        const d = Math.abs(p.x - c.x) + Math.abs(p.y - c.y);
        return d >= t.deadEndRoomReach[0]! && d <= t.deadEndRoomReach[1]!;
      });
      if (near.length > 0 && this.#optionalCut(room.squares, near)) {
        made++;
        continue;
      }
      // No way to it: fill it back in.
      for (const p of room.squares) b.set(p.x, p.y, 'rock', 'natural', false);
      workings.length = before;
    }
    return made;
  }

  /**
   * Dead-end passages: long winding passages off the network that lead into
   * the rock and stop. A good place for a find.
   */
  addBlindPassages(): number {
    const { b, t } = this;
    const wanted = between(b.random, t.blindPassages);
    let made = 0;
    let list = this.corridors();
    for (let tries = 0; tries < 20 * wanted && made < wanted; tries++) {
      if (list.length === 0) break;
      const start = b.random.pick(list);
      const length = between(b.random, t.blindLength);
      const angle = b.random.next() * Math.PI * 2;
      const end = { x: Math.round(start.x + Math.cos(angle) * length), y: Math.round(start.y + Math.sin(angle) * length) };
      if (!b.isClear({ x: end.x, y: end.y, width: 1, height: 1 }, 2) || this.#inAvoid({ x: end.x, y: end.y, width: 1, height: 1 }, 1)) continue;
      if (!this.#optionalCut([start], [end], [end])) continue;
      made++;
      list = this.corridors();
      this.#find(end);
    }
    return made;
  }

  /** Something useful, or an ore seam, at the end of a dead end. */
  #find(end: Point): void {
    const { b, t } = this;
    if (b.random.chance(t.driftFindChance)) b.items.push({ id: b.random.pick(t.driftFinds), x: end.x, y: end.y });
    else if (b.random.chance(0.5)) b.feature('ore-seam', end.x, end.y, false);
  }

  /** Short crosscuts between two passages that are close in the rock but a long walk apart. */
  addCrosscuts(): number {
    const { b, t } = this;
    const wanted = between(b.random, t.crosscuts);
    let made = 0;
    let list = this.corridors();
    for (let tries = 0; tries < 300 && made < wanted; tries++) {
      if (list.length < 2) break;
      const p = b.random.pick(list);
      const near = list.filter((q) => {
        const d = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
        return d >= 4 && d <= t.crosscutReach;
      });
      if (near.length === 0) continue;
      const q = b.random.pick(near);
      const d = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
      if (walkDistance(b, p, q, d * 3 + 8) < d * 3 + 8) continue;
      if (cut(b, [p], [q], this.cutting({ cross: Infinity, longest: t.crosscutReach + 2 }))) {
        made++;
        list = this.corridors();
      }
    }
    return made;
  }

  /** Dead-end side drifts off the passages, and adits off the chambers: good places for a find. */
  addDrifts(workings: readonly Working[]): number {
    const { b, t } = this;
    const wanted = between(b.random, t.drifts);
    let made = 0;
    const ways: Point[] = [
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ];
    let list = this.corridors();
    for (let tries = 0; tries < 40 * wanted && made < wanted; tries++) {
      let start: Point;
      if (b.random.chance(0.35)) {
        const dug = workings.filter((w) => !w.built && w.kind !== 'pocket' && w.kind !== 'town');
        if (dug.length === 0) continue;
        start = b.random.pick(b.random.pick(dug).squares);
      } else {
        if (list.length === 0) break;
        start = b.random.pick(list);
      }
      const end = drift(b, start, b.random.pick(ways), between(b.random, t.driftLength), 3);
      if (!end) continue;
      made++;
      list = this.corridors();
      this.#find(end);
    }
    return made;
  }
}

export function link(tree: Tree, p: Working, q: Working): void {
  tree.get(p)?.add(q);
  tree.get(q)?.add(p);
}

/** The square of a set nearest to a point. */
function nearestTo(p: Point | undefined, squares: readonly Point[]): Point | undefined {
  if (!p) return undefined;
  let best: Point | undefined;
  let most = Infinity;
  for (const q of squares) {
    const d = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
    if (d < most) {
      most = d;
      best = q;
    }
  }
  return best;
}

/** How far apart two workings are: the gap between their rectangles, across and down. */
function distance(a: Working, c: Working): number {
  const p = a.rect;
  const q = c.rect;
  const dx = Math.max(0, q.x - (p.x + p.width), p.x - (q.x + q.width));
  const dy = Math.max(0, q.y - (p.y + p.height), p.y - (q.y + q.height));
  return dx + dy;
}

/** Hops between two workings along the tree. */
function hops(tree: Tree, from: Working, to: Working): number {
  const seen = new Map<Working, number>([[from, 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i]!;
    for (const n of tree.get(here) ?? []) {
      if (seen.has(n)) continue;
      seen.set(n, (seen.get(here) ?? 0) + 1);
      queue.push(n);
    }
  }
  return seen.get(to) ?? Infinity;
}
