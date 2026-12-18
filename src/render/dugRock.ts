import lookLab from '../data/lookLab.json';
import type { Point } from '../rules/grid';
import type { TileMap } from '../rules/tileMap';
import type { FinishMap } from './finish';
import { floorLump, rockPush } from './rockNoise';
import { sweepDistance, UNKNOWN, type OpenField } from './wallPlan';

/** Everything that sets the shape of dug rock, from the look lab's settings and data file. */
export interface DugShape {
  /** How round the corners are: the width of the blur over the floor plan, in squares. */
  readonly rounding: number;
  /** How far rock is pushed in and out at its roughest, in squares. */
  readonly roughness: number;
  /** How far the floor rises and dips at its roughest, in squares. */
  readonly bumps: number;
  readonly wallHeight: number;
  /** How far a wall's face stands back from the edge of its square. */
  readonly setback: number;
  /** How far walls reach below the floor. */
  readonly footing: number;
  /** Samples per square for tracing the outline. */
  readonly perSquare: number;
  /** Facets up a wall. */
  readonly wallRows: number;
  /** Facets across a square of floor, each way. */
  readonly floorPerSquare: number;
  /** Bumps to a square, on the walls and on the floor. */
  readonly noiseScale: number;
  readonly floorNoiseScale: number;
}

/** The dug rock and floor of a level, as flat lists of triangle corners (x, y, z), three corners a triangle. */
export interface DugMeshes {
  /** The faces of the rock that look onto the floor. Each triangle faces the floor. */
  readonly walls: Float32Array;
  /** The open square each corner of the walls looks onto, as x and z, two values a corner. */
  readonly wallFacing: Float32Array;
  /** The top of the rock. */
  readonly tops: Float32Array;
  /** The square each corner of the tops belongs to, before any push, as x and z, two values a corner. */
  readonly topOwners: Float32Array;
  /** The square each corner of the walls belongs to, before any push, as x and z, two values a corner. */
  readonly wallOwners: Float32Array;
  /**
   * The rock cut straight down along each square's edge, one face for each
   * side. A face is drawn only while its own square is seen, so rock that
   * ends at a square not yet seen shows a solid end, not a hollow one.
   */
  readonly caps: Float32Array;
  /** The square each corner of the caps belongs to, as x and z, two values a corner. */
  readonly capOwners: Float32Array;
  /** The square each corner of the caps looks onto, as x and z, two values a corner. */
  readonly capFacing: Float32Array;
  /** The uneven floor of every dug square, running on under the rock. */
  readonly floor: Float32Array;
  /** One value for each corner of the floor: 1 where grid lines are drawn, on open floor, and 0 under the rock. */
  readonly floorGrid: Float32Array;
  /** How far each point is inside the rock, for fading the tops. */
  readonly field: OpenField;
}

const OPEN_KINDS = new Set(['floor', 'corridor', 'door', 'stairsDown', 'chasm', 'well', 'pillar']);

/**
 * Build the dug parts of a level.
 *
 * The floor plan is drawn on a fine grid, 1 for open floor and 0 for rock,
 * and blurred. The wall's foot is where the blurred plan crosses the level
 * that puts a straight wall `setback` back from its square's edge. Blurring
 * rounds every corner, at bends and at junctions alike, by about `rounding`.
 * The outline is then raised into a wall, capped with a top, and every
 * corner of the result is pushed about by noise, more where the rock is
 * rougher. Each corner is pushed by an amount set only by where it is, so
 * pieces that share a corner always meet.
 */
export function buildDug(map: TileMap, finish: FinishMap, shape: DugShape): DugMeshes {
  const n = shape.perSquare;
  // Samples sit on a grid whose lines include every square's edges, so no piece of rock straddles two squares
  // and the rock can be cut cleanly at a square's edge.
  const width = map.width * n + 1;
  const height = map.height * n + 1;
  const worldOf = (i: number): number => i / n - 0.5;
  /** The squares a sample touches: one inside a square, two on an edge, four on a corner. */
  const squaresOf = (i: number): number[] => (i % n === 0 ? [i / n - 1, i / n] : [Math.floor(i / n)]);

  // The floor plan, blurred. A sample on a square's edge takes the share of the squares it touches that are open.
  const plan = new Float32Array(width * height);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      let open = 0;
      let count = 0;
      for (const y of squaresOf(j)) {
        for (const x of squaresOf(i)) {
          open += OPEN_KINDS.has(map.at({ x, y }).kind) ? 1 : 0;
          count++;
        }
      }
      plan[j * width + i] = open / count;
    }
  }
  const blurred = blur(plan, width, height, shape.rounding * n);
  const level = normalBelow(-shape.setback / shape.rounding);
  // Above zero is open floor, below is rock. Exactly zero is nudged, so every crossing falls between two samples.
  const value = blurred.map((f) => (f - level === 0 ? 1e-6 : f - level));

  // Each square's answers, worked out once: the samples ask about the same square many times over.
  const keeps = new Uint8Array(map.width * map.height);
  const builts = new Uint8Array(map.width * map.height);
  for (const [cell, tile] of map.each()) {
    const index = cell.y * map.width + cell.x;
    keeps[index] = finish.isDugRock(cell) || (finish.isDugFloor(cell) && tile.kind !== 'door') ? 1 : 0;
    builts[index] = tile.kind === 'wall' || tile.kind === 'door' || finish.isBuiltRock(cell) ? 1 : 0;
  }
  const keep = (x: number, z: number): boolean => {
    const cx = Math.round(x);
    const cz = Math.round(z);
    if (cx < 0 || cz < 0 || cx >= map.width || cz >= map.height) return false;
    return keeps[cz * map.width + cx] === 1;
  };
  // Built walls and door frames are straight, so dug rock smooths out as it comes up to them and meets them flush.
  const isBuilt = (cell: Point): boolean => {
    if (cell.x < 0 || cell.y < 0 || cell.x >= map.width || cell.y >= map.height) return false;
    return builts[cell.y * map.width + cell.x] === 1;
  };
  const smoothNearBuilt = (x: number, z: number): number => {
    const cx = Math.round(x);
    const cz = Math.round(z);
    let nearest = 1;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!isBuilt({ x: cx + dx, y: cz + dz })) continue;
        const gx = Math.max(0, Math.abs(x - (cx + dx)) - 0.5);
        const gz = Math.max(0, Math.abs(z - (cz + dz)) - 0.5);
        nearest = Math.min(nearest, Math.hypot(gx, gz));
      }
    }
    const t = Math.min(1, nearest / lookLab.dug.smoothToBuilt);
    return t * t * (3 - 2 * t);
  };
  // Dug tops sit a hair above built wall tops, so where they meet the dug top can run over the wall's edge.
  const topHeight = shape.wallHeight + lookLab.dug.joinRaise;
  /**
   * Whether a point on a built wall's top lies just past the edge where it meets dug rock. The built wall's back face
   * stands at that edge, and would show as a black hairline, so the rock top runs on over the wall's top as a thin lip.
   */
  const underBuiltEdge = (x: number, z: number): boolean => {
    const cell = { x: Math.round(x), y: Math.round(z) };
    if (!isBuilt(cell)) return false;
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx = 0, dz = 0]) => {
      const beside = { x: cell.x + dx, y: cell.y + dz };
      if (!finish.isDugRock(beside)) return false;
      const toEdge = 0.5 - ((x - cell.x) * dx + (z - cell.y) * dz);
      // One whole row of the fine grid, so the lip's far edge is straight.
      return toEdge < 1 / n;
    });
  };
  const roughAt = (x: number, z: number): number => shape.roughness * finish.amountAt(x, z) * smoothNearBuilt(x, z);
  // Neighbouring triangles share their corners, so each corner's push is worked out once and kept.
  const pushes = new Map<string, readonly [number, number, number, number]>();
  const pushed = (x: number, y: number, z: number, out: number[]): void => {
    // Along the top every corner keeps one height and is not pushed at all, so the top's outline is smooth and the top, the walls and the caps share one edge.
    if (y >= top) {
      out.push(x, topHeight, z);
      return;
    }
    const key = `${Math.round(x * 4096)},${Math.round(y * 4096)},${Math.round(z * 4096)}`;
    let push = pushes.get(key);
    if (!push) {
      const amount = roughAt(x, z);
      const [nx, ny, nz] = amount === 0 ? [0, 0, 0] : rockPush(x, y, z, shape.noiseScale);
      push = [nx, ny, nz, amount];
      pushes.set(key, push);
    }
    const [px, py, pz, amount] = push;
    // The feet keep their depth, so a wall never lifts off the floor; they are still pushed sideways.
    if (y <= bottom) out.push(x + px * amount, y, z + pz * amount);
    else out.push(x + px * amount, y + py * amount, z + pz * amount);
  };

  const top = shape.wallHeight;
  const walls: number[] = [];
  const wallFacing: number[] = [];
  const tops: number[] = [];
  const topOwners: number[] = [];
  const wallOwners: number[] = [];
  const bottom = -shape.footing;
  const rows = Math.max(1, shape.wallRows);

  /** A crossing on the edge between two samples, worked out the same way whichever side asks. */
  const crossing = (a: number, b: number): [number, number] => {
    const [lo, hi] = a < b ? [a, b] : [b, a];
    const vl = value[lo] ?? 0;
    const vh = value[hi] ?? 0;
    const t = vl / (vl - vh);
    const xl = worldOf(lo % width);
    const zl = worldOf(Math.floor(lo / width));
    const xh = worldOf(hi % width);
    const zh = worldOf(Math.floor(hi / width));
    return [xl + (xh - xl) * t, zl + (zh - zl) * t];
  };

  const addTop = (pts: readonly [number, number][]): void => {
    // A fan over the solid part, each triangle wound to face up.
    const first = pts[0];
    if (!first) return;
    for (let k = 1; k + 1 < pts.length; k++) {
      const b = pts[k];
      const c = pts[k + 1];
      if (!b || !c) continue;
      const cx = (first[0] + b[0] + c[0]) / 3;
      const cz = (first[1] + b[1] + c[1]) / 3;
      const lip = !keep(cx, cz) && underBuiltEdge(cx, cz);
      if (!keep(cx, cz) && !lip) continue;
      const up = (b[1] - first[1]) * (c[0] - first[0]) - (b[0] - first[0]) * (c[1] - first[1]);
      const [p, q] = up >= 0 ? [b, c] : [c, b];
      for (const [x, z] of [first, p, q]) tops.push(x, topHeight, z);
      for (let k = 0; k < 3; k++) topOwners.push(Math.round(cx), Math.round(cz));
    }
  };

  const addWall = (p: [number, number], q: [number, number], facing: Point): void => {
    if (!keep((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) return;
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < 6; k++) {
        wallFacing.push(facing.x, facing.y);
        wallOwners.push(Math.round((p[0] + q[0]) / 2), Math.round((p[1] + q[1]) / 2));
      }
      const y0 = bottom + ((top - bottom) * r) / rows;
      const y1 = r + 1 === rows ? top : bottom + ((top - bottom) * (r + 1)) / rows;
      // Wound so each triangle faces the floor: q0, p0, p1 and q0, p1, q1.
      pushed(q[0], y0, q[1], walls);
      pushed(p[0], y0, p[1], walls);
      pushed(p[0], y1, p[1], walls);
      pushed(q[0], y0, q[1], walls);
      pushed(p[0], y1, p[1], walls);
      pushed(q[0], y1, q[1], walls);
    }
  };

  const triangle = (a: number, b: number, c: number): void => {
    const ids = [a, b, c];
    const vs = ids.map((id) => value[id] ?? 0);
    const solid = vs.map((v) => v < 0);
    if (solid.every((s) => !s)) return;
    const point = (id: number): [number, number] => [worldOf(id % width), worldOf(Math.floor(id / width))];
    if (solid.every((s) => s)) {
      addTop(ids.map(point));
      return;
    }
    const polygon: [number, number][] = [];
    const cut: [number, number][] = [];
    for (let k = 0; k < 3; k++) {
      const here = ids[k] ?? 0;
      const next = ids[(k + 1) % 3] ?? 0;
      if (solid[k]) polygon.push(point(here));
      if (solid[k] !== solid[(k + 1) % 3]) {
        const x = crossing(here, next);
        polygon.push(x);
        cut.push(x);
      }
    }
    addTop(polygon);
    const [p, q] = cut;
    if (!p || !q) return;
    // Face the wall towards the open corner of the triangle.
    const openId = ids[solid.indexOf(false)] ?? 0;
    const [ox, oz] = point(openId);
    const facing = (q[1] - p[1]) * (ox - p[0]) - (q[0] - p[0]) * (oz - p[1]);
    // The square the wall looks onto: the one holding the open corner, nudged off a square's edge towards the open side.
    const mx = (p[0] + q[0]) / 2;
    const mz = (p[1] + q[1]) / 2;
    const toward = Math.hypot(ox - mx, oz - mz) || 1;
    const along = (d: number): Point => ({ x: Math.round(mx + ((ox - mx) / toward) * d), y: Math.round(mz + ((oz - mz) / toward) * d) });
    // Step out from the wall until the step lands on open floor: the wall stands back in its rock square, so a short step can land in rock.
    // Failing that, as at a corner beside a doorway, the open square nearest the open side.
    const isOpen = (cell: Point): boolean => OPEN_KINDS.has(map.at(cell).kind);
    const nearestOpen = (): Point | undefined => {
      const around: Point[] = [];
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) around.push({ x: Math.round(ox) + dx, y: Math.round(oz) + dz });
      return around.filter(isOpen).sort((p1, p2) => Math.hypot(p1.x - ox, p1.y - oz) - Math.hypot(p2.x - ox, p2.y - oz))[0];
    };
    const onto = [0.3, 0.5, 0.75, 1].map(along).find(isOpen) ?? nearestOpen() ?? along(0.3);
    if (facing >= 0) addWall(p, q, onto);
    else addWall(q, p, onto);
  };

  // The caps: along every square's edge, the rock between two samples is cut straight down, once for each side.
  const caps: number[] = [];
  const capOwners: number[] = [];
  const capFacing: number[] = [];
  const addCap = (p: [number, number], q: [number, number], owner: Point, towards: [number, number]): void => {
    if (!keep(owner.x, owner.y)) return;
    // Wound to face away from the owner, into the square beside it.
    const facing = (q[1] - p[1]) * towards[0] - (q[0] - p[0]) * towards[1];
    const [a, b] = facing >= 0 ? [p, q] : [q, p];
    for (let r = 0; r < rows; r++) {
      const y0 = bottom + ((top - bottom) * r) / rows;
      const y1 = r + 1 === rows ? top : bottom + ((top - bottom) * (r + 1)) / rows;
      pushed(b[0], y0, b[1], caps);
      pushed(a[0], y0, a[1], caps);
      pushed(a[0], y1, a[1], caps);
      pushed(b[0], y0, b[1], caps);
      pushed(a[0], y1, a[1], caps);
      pushed(b[0], y1, b[1], caps);
      for (let k = 0; k < 6; k++) {
        capOwners.push(owner.x, owner.y);
        capFacing.push(owner.x + towards[0], owner.y + towards[1]);
      }
    }
  };
  const capSegment = (a: number, b: number, across: boolean): void => {
    const va = value[a] ?? 0;
    const vb = value[b] ?? 0;
    if (va >= 0 && vb >= 0) return;
    const point = (id: number): [number, number] => [worldOf(id % width), worldOf(Math.floor(id / width))];
    const p = va < 0 ? point(a) : crossing(a, b);
    const q = vb < 0 ? point(b) : crossing(a, b);
    // The edge runs between two squares: one before it and one after it, across the line.
    const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as const;
    const before = across ? { x: Math.round(mid[0] - 0.5), y: Math.round(mid[1]) } : { x: Math.round(mid[0]), y: Math.round(mid[1] - 0.5) };
    const after = across ? { x: before.x + 1, y: before.y } : { x: before.x, y: before.y + 1 };
    const step: [number, number] = across ? [1, 0] : [0, 1];
    // Where dug rock meets a built wall the wall closes it, so there is no cut to cap.
    if (isBuilt(before) || isBuilt(after)) return;
    addCap(p, q, before, step);
    addCap(p, q, after, [-step[0], -step[1]]);
  };
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const a = j * width + i;
      // A line of samples running down a square's edge, between the squares to its left and right.
      if (i % n === 0 && j + 1 < height) capSegment(a, a + width, true);
      // A line running across a square's edge, between the squares above and below it.
      if (j % n === 0 && i + 1 < width) capSegment(a, a + 1, false);
    }
  }

  for (let j = 0; j + 1 < height; j++) {
    for (let i = 0; i + 1 < width; i++) {
      const a = j * width + i;
      const b = a + 1;
      const c = a + width + 1;
      const d = a + width;
      triangle(a, b, c);
      triangle(a, c, d);
    }
  }

  // How far each sample is inside the rock, for the tops' fade.
  const distance = new Float32Array(width * height);
  value.forEach((v, k) => (distance[k] = v >= 0 ? 0 : UNKNOWN));
  sweepDistance(distance, width, height, 1 / n);

  return {
    walls: new Float32Array(walls),
    wallFacing: new Float32Array(wallFacing),
    tops: new Float32Array(tops),
    topOwners: new Float32Array(topOwners),
    wallOwners: new Float32Array(wallOwners),
    caps: new Float32Array(caps),
    capOwners: new Float32Array(capOwners),
    capFacing: new Float32Array(capFacing),
    ...buildFloor(map, finish, shape),
    field: { width, height, perSquare: n, distance },
  };
}

/**
 * The height of the dug floor at a point: 0 on built floor and doors, rising and dipping on dug floor. It eases to 0
 * towards the edge of any square that is not dug ground, so dug floor meets a door's or a room's flat floor with no step.
 */
export function dugFloorHeight(
  map: TileMap,
  finish: FinishMap,
  shape: Pick<DugShape, 'bumps' | 'floorNoiseScale'>,
): (x: number, z: number) => number {
  return (x, z) => {
    const cx = Math.round(x);
    const cz = Math.round(z);
    let nearest = Infinity;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (isDugGround(finish, map, { x: cx + dx, y: cz + dz })) continue;
        const gx = Math.max(0, Math.abs(x - (cx + dx)) - 0.5);
        const gz = Math.max(0, Math.abs(z - (cz + dz)) - 0.5);
        nearest = Math.min(nearest, Math.hypot(gx, gz));
      }
    }
    const t = Math.min(1, nearest / lookLab.dug.floorEdgeFade);
    return shape.bumps * finish.amountAt(x, z) * floorLump(x, z, shape.floorNoiseScale) * t * t * (3 - 2 * t);
  };
}

/** The uneven floor of every dug square and the rock beside it, so it runs on under the walls. */
function buildFloor(map: TileMap, finish: FinishMap, shape: DugShape): { floor: Float32Array; floorGrid: Float32Array } {
  const heightAt = dugFloorHeight(map, finish, shape);
  const f = Math.max(1, shape.floorPerSquare);
  const corners: number[] = [];
  const grid: number[] = [];
  let lined = 0;
  const corner = (x: number, z: number): void => {
    corners.push(x, heightAt(x, z), z);
    grid.push(lined);
  };
  for (const [point, tile] of map.each()) {
    if (!isDugGround(finish, map, point)) continue;
    lined = finish.isDugFloor(point) && tile.kind !== 'pillar' ? 1 : 0;
    for (let b = 0; b < f; b++) {
      for (let a = 0; a < f; a++) {
        const x0 = point.x - 0.5 + a / f;
        const z0 = point.y - 0.5 + b / f;
        const x1 = x0 + 1 / f;
        const z1 = z0 + 1 / f;
        // Wound to face up.
        corner(x0, z0);
        corner(x0, z1);
        corner(x1, z0);
        corner(x1, z0);
        corner(x0, z1);
        corner(x1, z1);
      }
    }
  }
  return { floor: new Float32Array(corners), floorGrid: new Float32Array(grid) };
}

/** Whether a square has dug floor on it, or under the rock beside dug floor. */
export function isDugGround(finish: FinishMap, map: TileMap, point: Point): boolean {
  return (finish.isDugFloor(point) && map.at(point).kind !== 'door') || finish.isDugRock(point);
}

/** A Gaussian blur, across then down. `sigma` is in samples. */
export function blur(source: Float32Array, width: number, height: number, sigma: number): Float32Array {
  const reach = Math.max(1, Math.ceil(sigma * 3));
  const weights: number[] = [];
  let total = 0;
  for (let k = -reach; k <= reach; k++) {
    const w = Math.exp(-(k * k) / (2 * sigma * sigma));
    weights.push(w);
    total += w;
  }
  const kernel = weights.map((w) => w / total);
  const across = new Float32Array(width * height);
  const down = new Float32Array(width * height);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) {
        const ii = Math.min(width - 1, Math.max(0, i + k));
        sum += (source[j * width + ii] ?? 0) * (kernel[k + reach] ?? 0);
      }
      across[j * width + i] = sum;
    }
  }
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) {
        const jj = Math.min(height - 1, Math.max(0, j + k));
        sum += (across[jj * width + i] ?? 0) * (kernel[k + reach] ?? 0);
      }
      down[j * width + i] = sum;
    }
  }
  return down;
}

/** The share of a normal spread that lies below `z` standard widths. */
function normalBelow(z: number): number {
  // Abramowitz and Stegun's approximation of the error function, good to about one part in ten million.
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}
