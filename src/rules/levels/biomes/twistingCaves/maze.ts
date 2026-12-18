import type { Point } from '../../../grid';
import { between, isWalkable, type LevelBuilder, type Made, type Rect } from '../../level';

/**
 * A maze of twisty little passages, all alike: narrow natural tunnels one
 * square wide that wiggle through the rock like a worm's track, turning
 * every few squares and never running straight for long. Shared by the
 * Twisting Caves and the Darkness.
 *
 * How it works. A few small pockets, where tunnels will meet, are cut
 * first. Then worms grow out of every open place, one square at a time,
 * picking a new heading more often than not. A worm may only cut a square
 * that keeps a square of rock between it and every other tunnel, so the
 * tunnels never merge and each one has rock on both sides. The worms fill
 * the rock until no more can be cut, which leaves many blind ends. Last,
 * single squares of rock between two tunnels are knocked through: first to
 * join every separate tangle into one, then to close loops between tunnels
 * that were far apart.
 */

export interface MazeTuning {
  /** Small pockets where tunnels meet, each pocketSize by pocketSize at most. */
  readonly pockets: readonly number[];
  readonly pocketSize: readonly number[];
  /** Pillar crossroads: a pillar with the eight squares round it open. */
  readonly crossroads: readonly number[];
  /** The share of pockets that get a stalagmite pillar, when there is room. */
  readonly pocketPillarChance: number;
  /** Tunnels leaving each pocket, a least and a most. */
  readonly pocketExits: readonly number[];
  /** Blocks of plain rock, 5 by 5, kept clear of tunnels for artifact rooms. */
  readonly artifactSpaces: readonly number[];
  /** Knots of solid rock left uncut, each knotSize across, so the tangle is not even. */
  readonly knots: readonly number[];
  readonly knotSize: readonly number[];
  /** Squares of rock kept between two tunnels: 1 packs them tight, 2 makes each tunnel a narrow cut in thick rock. */
  readonly gap: number;
  /** The most squares a tunnel runs straight before it must turn. */
  readonly straight: number;
  /** How much a worm prefers to turn rather than go on straight; 1 is no preference. */
  readonly turnWeight: number;
  /** How much a worm likes to take a second step straight after a turn, so it does not zigzag in a staircase. */
  readonly settle: number;
  /** The chance a worm carries on from its newest square, making long winding tunnels, rather than branching from anywhere. */
  readonly newest: number;
  /** Blind stubs shorter than this are filled back in. */
  readonly shortestBlind: number;
  /** Loops closed by knocking through rock between two tunnels. */
  readonly loops: readonly number[];
  /** The least walk between the two sides of a loop's knock-through, so loops are big. */
  readonly loopSpan: number;
}

export interface Maze {
  /** The floor of each pocket and crossroads, and of any places given. */
  readonly pockets: Point[][];
  readonly pillars: Point[];
  readonly loops: number;
  readonly deadEnds: number;
  /** The 5 by 5 blocks of rock kept for artifact rooms. */
  readonly spaces: Rect[];
}

const ROCK = 0;
const OPEN = 1;
/** Rock that may not be cut: kept spaces, knots and pillars. */
const KEEP = 2;
/** Ground that is neither rock nor walkable, such as a chasm: never cut, and tunnels keep their distance from it. */
const AWAY = 3;

const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/**
 * Cut the maze into the builder's rock. Anything already open in the
 * builder (a lair, a bridge) is a place the worms grow from too. Squares
 * of ground that is neither rock nor walkable, such as a chasm, are never
 * cut. `exits` caps the tunnels leaving each given place.
 */
export function twistyMaze(b: LevelBuilder, t: MazeTuning, made: Made, given: readonly { squares: Point[]; exits: number }[] = []): Maze {
  const w = b.width;
  const h = b.height;
  const state = new Uint8Array(w * h);
  const region = new Int32Array(w * h).fill(-1);
  const heading = new Int8Array(w * h).fill(-1);
  const run = new Uint8Array(w * h);
  const exitsLeft: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const g = b.ground(x, y);
      state[y * w + x] = g === 'rock' ? ROCK : isWalkable(g) ? OPEN : g === 'wall' || g === 'pillar' ? KEEP : AWAY;
    }
  }
  const pockets: Point[][] = [];
  const addPlace = (squares: Point[], exits: number): void => {
    const id = exitsLeft.length;
    exitsLeft.push(exits);
    for (const p of squares) {
      state[p.y * w + p.x] = OPEN;
      region[p.y * w + p.x] = id;
    }
    pockets.push(squares);
  };
  for (const g of given) addPlace(g.squares, g.exits);

  // Rock blocks kept whole: spaces for artifact rooms, and knots.
  const taken: Rect[] = [];
  const spaces: Rect[] = [];
  const place = (width: number, height: number, ring: number): Rect | null => {
    let best: Rect | null = null;
    let bestRoom = -1;
    for (let tries = 0, found = 0; tries < 120 && found < 10; tries++) {
      const r = { x: b.random.int(2, w - width - 2), y: b.random.int(2, h - height - 2), width, height };
      if (!allRock(state, w, r, ring)) continue;
      found++;
      const cx = r.x + width / 2;
      const cy = r.y + height / 2;
      const room = Math.min(99, ...taken.map((o) => Math.hypot(o.x + o.width / 2 - cx, o.y + o.height / 2 - cy)));
      if (room > bestRoom) {
        bestRoom = room;
        best = r;
      }
    }
    if (best) taken.push(best);
    return best;
  };
  for (let n = between(b.random, t.artifactSpaces); n > 0; n--) {
    const r = place(5, 5, 2);
    if (!r) break;
    spaces.push(r);
    mark(state, w, r, KEEP);
  }
  for (let n = between(b.random, t.knots); n > 0; n--) {
    const r = place(between(b.random, t.knotSize), between(b.random, t.knotSize), 2);
    if (!r) break;
    mark(state, w, r, KEEP);
  }

  // Pillar crossroads and small pockets, spread over the level.
  const pillars: Point[] = [];
  const exits = (): number => between(b.random, t.pocketExits);
  for (let n = between(b.random, t.crossroads); n > 0; n--) {
    const r = place(3, 3, 2);
    if (!r) break;
    const squares: Point[] = [];
    for (let y = r.y; y < r.y + 3; y++) for (let x = r.x; x < r.x + 3; x++) if (x !== r.x + 1 || y !== r.y + 1) squares.push({ x, y });
    addPlace(squares, Math.max(3, exits()));
    pillars.push({ x: r.x + 1, y: r.y + 1 });
    state[(r.y + 1) * w + r.x + 1] = KEEP;
  }
  for (let n = between(b.random, t.pockets); n > 0; n--) {
    const pw = between(b.random, t.pocketSize);
    const ph = between(b.random, t.pocketSize);
    const r = place(pw, ph, 2);
    if (!r) break;
    const squares: Point[] = [];
    const pillar = pw >= 3 && ph >= 3 && b.random.chance(t.pocketPillarChance) ? { x: r.x + b.random.int(1, pw - 2), y: r.y + b.random.int(1, ph - 2) } : null;
    for (let y = r.y; y < r.y + ph; y++) {
      for (let x = r.x; x < r.x + pw; x++) {
        // A 4 by 4 pocket loses a corner or two, so it is not a box.
        const corner = (x === r.x || x === r.x + pw - 1) && (y === r.y || y === r.y + ph - 1);
        if (corner && pw >= 4 && ph >= 4 && b.random.chance(0.5)) continue;
        if (pillar && x === pillar.x && y === pillar.y) continue;
        squares.push({ x, y });
      }
    }
    addPlace(squares, exits());
    if (pillar) {
      pillars.push(pillar);
      state[pillar.y * w + pillar.x] = KEEP;
    }
  }

  // Grow the worms.
  const active: number[] = [];
  for (const sq of pockets) for (const p of sq) active.push(p.y * w + p.x);
  const order = b.random.shuffle(active);
  active.length = 0;
  active.push(...order);
  const canCut = (p: number, d: number): number => {
    const [dx, dy] = DIRS[d]!;
    const px = p % w;
    const py = (p - px) / w;
    const cx = px + dx;
    const cy = py + dy;
    if (cx < 1 || cy < 1 || cx > w - 2 || cy > h - 2) return -1;
    const c = cy * w + cx;
    if (state[c] !== ROCK) return -1;
    if (heading[p] === d && run[p]! >= t.straight) return -1;
    const sx = -dy;
    const sy = dx;
    // Every square ahead of and beside the new one, out to the gap, must be uncut.
    for (let a = 0; a <= t.gap; a++) {
      for (let s = -t.gap; s <= t.gap; s++) {
        if (a === 0 && s === 0) continue;
        const x = cx + dx * a + sx * s;
        const y = cy + dy * a + sy * s;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const near = state[y * w + x];
        if (near === OPEN || (near === AWAY && Math.abs(s) <= 1 && a <= 1)) return -1;
      }
    }
    return c;
  };
  while (active.length > 0) {
    const i = b.random.chance(t.newest) ? active.length - 1 : b.random.int(0, active.length - 1);
    const p = active[i]!;
    const r = region[p]!;
    const fromPlace = heading[p] === -1;
    if (fromPlace && (exitsLeft[r] ?? 0) <= 0) {
      active.splice(i, 1);
      continue;
    }
    const options: { d: number; c: number; weight: number }[] = [];
    for (let d = 0; d < 4; d++) {
      const c = canCut(p, d);
      if (c >= 0) options.push({ d, c, weight: heading[p] === -1 ? 1 : heading[p] !== d ? t.turnWeight : run[p]! < 2 ? t.settle : 1 });
    }
    if (options.length === 0) {
      active.splice(i, 1);
      continue;
    }
    let roll = b.random.next() * options.reduce((s, o) => s + o.weight, 0);
    const pick = options.find((o) => (roll -= o.weight) < 0) ?? options[options.length - 1]!;
    state[pick.c] = OPEN;
    region[pick.c] = r;
    heading[pick.c] = pick.d;
    run[pick.c] = heading[p] === pick.d ? run[p]! + 1 : 1;
    if (fromPlace) exitsLeft[r] = (exitsLeft[r] ?? 0) - 1;
    active.push(pick.c);
  }

  // Join the separate tangles, then close loops, by knocking through the rock between two tunnels.
  const parent = exitsLeft.map((_, i) => i);
  const find = (a: number): number => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]!]!;
    return a;
  };
  /** A short straight cut through the rock, from open square a to open square z. */
  type Through = { cells: number[]; a: number; z: number; across: number };
  const inLine = (from: number, step: number): number => {
    let n = 0;
    while (n <= t.straight && state[from + step * n] === OPEN) n++;
    return n;
  };
  const fits = (k: Through): boolean => {
    if (state[k.a] !== OPEN || state[k.z] !== OPEN) return false;
    if (!k.cells.every((c) => state[c] === ROCK && state[c + k.across] !== OPEN && state[c - k.across] !== OPEN)) return false;
    // Never join two tunnels end to end into one long straight.
    const step = k.cells.length > 1 ? k.cells[1]! - k.cells[0]! : k.z - k.cells[0]!;
    return inLine(k.a, -step) + k.cells.length + inLine(k.z, step) <= t.straight + 3;
  };
  const found: Through[] = [];
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      for (const [step, across] of [
        [1, w],
        [w, 1],
      ] as const) {
        const cells: number[] = [];
        for (let n = 0; n < t.gap; n++) {
          const c = y * w + x + n * step;
          const cx = c % w;
          const cy = (c - cx) / w;
          if (cx < 2 || cy < 2 || cx > w - 3 || cy > h - 3) break;
          cells.push(c);
          const k = { cells: [...cells], a: y * w + x - step, z: c + step, across };
          if (fits(k)) found.push(k);
        }
      }
    }
  }
  // Short cuts first, in a random order.
  const throughs = b.random.shuffle(found).sort((p, q) => p.cells.length - q.cells.length);
  const knock = (k: Through): void => {
    for (const c of k.cells) {
      state[c] = OPEN;
      region[c] = region[k.a]!;
    }
  };
  for (const k of throughs) {
    if (region[k.a]! < 0 || region[k.z]! < 0 || !fits(k)) continue;
    const ra = find(region[k.a]!);
    const rz = find(region[k.z]!);
    if (ra === rz) continue;
    parent[ra] = rz;
    knock(k);
  }
  // Tangles still apart are joined by short winding cuts.
  const all = b.random.shuffle(Array.from({ length: w * h }, (_, k) => k).filter((k) => state[k] === OPEN && region[k]! >= 0));
  let apart = new Set(all.map((k) => find(region[k]!))).size;
  for (const k of all) {
    if (apart <= 1) break;
    const own = find(region[k]!);
    const cut = shortCut(state, w, h, k, t.gap + 6, (z) => region[z]! >= 0 && find(region[z]!) !== own);
    if (!cut) continue;
    const other = cut[0]!;
    const z = [other + 1, other - 1, other + w, other - w].find((q) => state[q] === OPEN && region[q]! >= 0 && find(region[q]!) !== own);
    if (z === undefined) continue;
    parent[own] = find(region[z]!);
    apart--;
    for (const c of cut) {
      state[c] = OPEN;
      region[c] = region[k]!;
    }
  }
  let loops = 0;
  const wanted = between(b.random, t.loops);
  for (const k of throughs) {
    if (loops >= wanted) break;
    if (!fits(k) || walk(state, w, k.a, k.z, t.loopSpan) <= t.loopSpan) continue;
    knock(k);
    loops++;
  }
  // More loops, by short winding cuts from a tunnel to another far round.
  const tunnels = b.random.shuffle(Array.from({ length: w * h }, (_, k) => k).filter((k) => state[k] === OPEN && heading[k] !== -1));
  for (let i = 0; i < tunnels.length && loops < wanted; i++) {
    const from = tunnels[i]!;
    const cut = shortCut(state, w, h, from, t.gap + 4, (z) => walk(state, w, from, z, t.loopSpan) > t.loopSpan);
    if (!cut) continue;
    for (const c of cut) {
      state[c] = OPEN;
      region[c] = region[from]!;
    }
    loops++;
  }

  // Trim the shortest blind stubs, which read as noise rather than tunnels.
  for (let pass = 0; pass < 2; pass++) {
    for (let k = w; k < w * (h - 1); k++) {
      if (state[k] !== OPEN || heading[k] === -1 || openSides(state, w, k) !== 1) continue;
      const stub = [k];
      let here = k;
      let from = -1;
      for (;;) {
        const next = [here + 1, here - 1, here + w, here - w].find((q) => q !== from && state[q] === OPEN);
        if (next === undefined || heading[next] === -1 || openSides(state, w, next) !== 2) break;
        from = here;
        here = next;
        stub.push(here);
        if (stub.length >= t.shortestBlind) break;
      }
      if (stub.length < t.shortestBlind) for (const q of stub) state[q] = ROCK;
    }
  }

  // Write it into the builder.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (state[k] === OPEN && b.ground(x, y) === 'rock') b.set(x, y, 'corridor', made, false);
    }
  }
  for (const sq of pockets.slice(given.length)) for (const p of sq) b.set(p.x, p.y, 'floor', made, false);
  for (const p of pillars) b.set(p.x, p.y, 'pillar', made, false);

  let deadEnds = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (b.ground(x, y) !== 'corridor') continue;
      const open = DIRS.filter(([dx, dy]) => state[(y + dy) * w + x + dx] === OPEN).length;
      if (open === 1) deadEnds++;
    }
  }
  return { pockets, pillars, loops, deadEnds, spaces };
}

function openSides(state: Uint8Array, w: number, k: number): number {
  return (state[k + 1] === OPEN ? 1 : 0) + (state[k - 1] === OPEN ? 1 : 0) + (state[k + w] === OPEN ? 1 : 0) + (state[k - w] === OPEN ? 1 : 0);
}

function allRock(state: Uint8Array, w: number, r: Rect, ring: number): boolean {
  for (let y = r.y - ring; y < r.y + r.height + ring; y++) {
    for (let x = r.x - ring; x < r.x + r.width + ring; x++) {
      if (state[y * w + x] !== ROCK) return false;
    }
  }
  return true;
}

function mark(state: Uint8Array, w: number, r: Rect, value: number): void {
  for (let y = r.y; y < r.y + r.height; y++) for (let x = r.x; x < r.x + r.width; x++) state[y * w + x] = value;
}

/**
 * The shortest cut through plain rock, at most `most` squares long, from
 * an open square to another open square that `wanted` accepts. Each square
 * of the cut touches no open ground but the cut itself and its two ends.
 * Returns the cut, its last square first, or null.
 */
function shortCut(state: Uint8Array, w: number, h: number, from: number, most: number, wanted: (z: number) => boolean): number[] | null {
  const back = new Map<number, number>([[from, -1]]);
  let layer = [from];
  for (let depth = 0; depth < most && layer.length > 0; depth++) {
    const next: number[] = [];
    for (const here of layer) {
      for (const q of [here + 1, here - 1, here + w, here - w]) {
        if (back.has(q) || state[q] !== ROCK) continue;
        const x = q % w;
        const y = (q - x) / w;
        if (x < 2 || y < 2 || x > w - 3 || y > h - 3) continue;
        const touching = [q + 1, q - 1, q + w, q - w].filter((n) => n !== here && state[n] === OPEN);
        if (touching.length > 1) continue;
        const z = touching[0];
        if (z === undefined) {
          if (depth === 0 && [q + 1, q - 1, q + w, q - w].some((n) => n !== here && state[n] !== ROCK && state[n] !== KEEP)) continue;
          back.set(q, here);
          next.push(q);
          continue;
        }
        if (depth === 0 || !wanted(z)) continue;
        const cut = [q];
        for (let k = here; k !== from; k = back.get(k)!) cut.push(k);
        return cut;
      }
    }
    layer = next;
  }
  return null;
}

/** Steps from one open square to another along open squares, giving up past a limit. */
function walk(state: Uint8Array, w: number, from: number, to: number, limit: number): number {
  const seen = new Map<number, number>([[from, 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i]!;
    const steps = seen.get(here)!;
    if (here === to) return steps;
    if (steps >= limit) continue;
    for (const next of [here + 1, here - 1, here + w, here - w]) {
      if (state[next] !== OPEN || seen.has(next)) continue;
      seen.set(next, steps + 1);
      queue.push(next);
    }
  }
  return limit + 1;
}
