import { describe, expect, it } from 'vitest';
import lookLab from '../../src/data/lookLab.json';
import { buildDug, dugFloorHeight, type DugShape } from '../../src/render/dugRock';
import { FinishMap } from '../../src/render/finish';
import { isOpaque, isWalkable, TileMap } from '../../src/rules/tileMap';

// A room with a door in its south wall. A corridor runs south from the door, then bends east.
const ROWS = [
  '-----   ',
  '|...|   ',
  '--+--   ',
  '  #     ',
  '  ####  ',
  '        ',
];
const map = TileMap.parse(ROWS);

const SHAPE: DugShape = {
  rounding: 0.35,
  roughness: 0.12,
  bumps: 0.06,
  wallHeight: 0.6,
  setback: lookLab.wallShape.setback,
  footing: lookLab.wallShape.footing,
  perSquare: lookLab.dug.perSquare,
  wallRows: lookLab.dug.wallRows,
  floorPerSquare: lookLab.dug.floorPerSquare,
  noiseScale: lookLab.dug.noiseScale,
  floorNoiseScale: lookLab.dug.floorNoiseScale,
};

/** The corners of a flat list of triangles, three numbers a corner. */
function corners(positions: Float32Array): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i < positions.length; i += 3) out.push([positions[i] ?? 0, positions[i + 1] ?? 0, positions[i + 2] ?? 0]);
  return out;
}

describe('finish map', () => {
  it('makes corridors dug and rough, and rooms built and pristine, unless an area says otherwise', () => {
    const finish = new FinishMap(map);
    expect(finish.ownAt({ x: 2, y: 3 })).toEqual({ made: 'dug', amount: lookLab.finish.dug.rough });
    expect(finish.ownAt({ x: 2, y: 1 })).toEqual({ made: 'built', amount: 0 });
    const builtCorridor = new FinishMap(map, [{ from: [2, 3], to: [5, 4], made: 'built', condition: 'pristine' }]);
    expect(builtCorridor.isDugFloor({ x: 3, y: 4 })).toBe(false);
  });

  it('refuses a condition it does not know', () => {
    expect(() => new FinishMap(map, [{ from: [2, 3], to: [2, 3], made: 'dug', condition: 'shiny' }])).toThrow(/shiny/);
  });

  it('tells dug rock from built rock and from room walls', () => {
    const finish = new FinishMap(map);
    // Rock beside the dug corridor is dug rock.
    expect(finish.isDugRock({ x: 1, y: 3 })).toBe(true);
    // A room wall is never dug rock, even beside the corridor.
    expect(finish.isDugRock({ x: 1, y: 2 })).toBe(false);
    // Rock far from any open square is neither.
    expect(finish.isDugRock({ x: 7, y: 0 })).toBe(false);
    expect(finish.isBuiltRock({ x: 7, y: 0 })).toBe(false);
  });

  it('blends roughness smoothly between squares', () => {
    const finish = new FinishMap(map, [{ from: [3, 4], to: [3, 4], made: 'dug', condition: 'cut' }]);
    const cut = lookLab.finish.dug.cut;
    const rough = lookLab.finish.dug.rough;
    expect(finish.amountAt(3, 4)).toBeCloseTo(cut);
    expect(finish.amountAt(4, 4)).toBeCloseTo(rough);
    const between = finish.amountAt(3.5, 4);
    expect(between).toBeGreaterThan(cut);
    expect(between).toBeLessThan(rough);
  });
});

describe('dug rock', () => {
  const finish = new FinishMap(map);
  const dug = buildDug(map, finish, SHAPE);

  it('builds walls, tops and floor for a dug corridor', () => {
    expect(dug.walls.length).toBeGreaterThan(0);
    expect(dug.tops.length).toBeGreaterThan(0);
    expect(dug.floor.length).toBeGreaterThan(0);
    expect(dug.floorGrid.length).toBe(dug.floor.length / 3);
  });

  it('builds the same rock every time from the same level', () => {
    const again = buildDug(map, finish, SHAPE);
    expect(Array.from(again.walls)).toEqual(Array.from(dug.walls));
  });

  it('faces every wall towards the open square it looks onto', () => {
    const points = corners(dug.walls);
    for (let t = 0; t < points.length / 3; t++) {
      const [a, b, c] = [points[t * 3], points[t * 3 + 1], points[t * 3 + 2]];
      if (!a || !b || !c) continue;
      // The triangle's normal, from its winding.
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const nx = (u[1] ?? 0) * (v[2] ?? 0) - (u[2] ?? 0) * (v[1] ?? 0);
      const nz = (u[0] ?? 0) * (v[1] ?? 0) - (u[1] ?? 0) * (v[0] ?? 0);
      const fx = dug.wallFacing[t * 6] ?? 0;
      const fz = dug.wallFacing[t * 6 + 1] ?? 0;
      expect(isWalkable(map.at({ x: fx, y: fz }).kind)).toBe(true);
      const cx = (a[0] + b[0] + c[0]) / 3;
      const cz = (a[2] + b[2] + c[2]) / 3;
      // Allow a little slack where the face runs almost side-on to the square, at a rounded corner.
      expect(nx * (fx - cx) + nz * (fz - cz)).toBeGreaterThan(-1e-3);
    }
  });

  it('keeps the top of the rock at one height, with nothing pushed up or down', () => {
    const tops = corners(dug.tops).map(([, y]) => y);
    expect(Math.min(...tops)).toBeCloseTo(SHAPE.wallHeight + lookLab.dug.joinRaise);
    expect(Math.max(...tops)).toBeCloseTo(SHAPE.wallHeight + lookLab.dug.joinRaise);
  });

  it('puts no rock over the room', () => {
    for (const [x, , z] of corners(dug.tops)) {
      const kind = map.at({ x: Math.round(x), y: Math.round(z) }).kind;
      expect(kind === 'floor').toBe(false);
    }
  });

  it('caps a cut only between dug squares side by side, never against a built wall', () => {
    expect(dug.caps.length).toBeGreaterThan(0);
    for (let k = 0; k < dug.capOwners.length; k += 2) {
      const owner = { x: dug.capOwners[k] ?? 0, y: dug.capOwners[k + 1] ?? 0 };
      const facing = { x: dug.capFacing[k] ?? 0, y: dug.capFacing[k + 1] ?? 0 };
      expect(Math.abs(owner.x - facing.x) + Math.abs(owner.y - facing.y)).toBe(1);
      expect(map.at(owner).kind).not.toBe('wall');
      expect(map.at(facing).kind).not.toBe('wall');
    }
  });

  it('rounds the outside of a bend, so no rock stands in the corner square past the bend', () => {
    // The corridor turns at 2,4. Its outer corner is at the square's south-west, where a square-cut wall would meet.
    const near = corners(dug.walls).filter(([x, , z]) => Math.abs(x - 1.75) < 0.05 && Math.abs(z - 4.25) < 0.05);
    expect(near.length).toBe(0);
  });
});

describe('dug floor', () => {
  const finish = new FinishMap(map);
  const heightAt = dugFloorHeight(map, finish, { bumps: 0.15, floorNoiseScale: lookLab.dug.floorNoiseScale });

  it('is flat on built floor and in a doorway', () => {
    expect(Math.abs(heightAt(2, 1))).toBe(0);
    expect(Math.abs(heightAt(2, 2))).toBe(0);
  });

  it('meets the doorway with no step', () => {
    // The edge between the door at 2,2 and the corridor at 2,3.
    for (const x of [1.7, 2, 2.3]) expect(Math.abs(heightAt(x, 2.5))).toBeLessThan(1e-9);
  });

  it('rises and dips away from the edges', () => {
    const heights = [3, 3.2, 3.4, 3.6].map((x) => heightAt(x, 4));
    expect(heights.some((h) => Math.abs(h) > 1e-4)).toBe(true);
  });
});

describe('pillar', () => {
  it('takes the finish of the corridor it stands in, so it has dug floor under it', () => {
    const cave = TileMap.parse(['#I#']);
    const finish = new FinishMap(cave);
    expect(finish.ownAt({ x: 1, y: 0 })).toEqual({ made: 'dug', amount: lookLab.finish.dug.rough });
    const dug = buildDug(cave, finish, SHAPE);
    const underPillar = corners(dug.floor).filter(([x, , z]) => Math.abs(x - 1) < 0.5 && Math.abs(z) < 0.5);
    expect(underPillar.length).toBeGreaterThan(0);
  });

  it('is built in a room', () => {
    expect(new FinishMap(TileMap.parse(['.I.'])).ownAt({ x: 1, y: 0 }).made).toBe('built');
  });

  it('blocks the way but not the view', () => {
    expect(isWalkable('pillar')).toBe(false);
    expect(isOpaque('pillar')).toBe(false);
    expect(TileMap.parse(['I']).at({ x: 0, y: 0 }).kind).toBe('pillar');
  });
});
