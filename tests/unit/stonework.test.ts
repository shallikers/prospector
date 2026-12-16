import { describe, expect, it } from 'vitest';
import lookLab from '../../src/data/lookLab.json';
import { blocksFor, coveredSquares, hash, joinStrips, kerbsFor, pebblesFor, rocksFor, squareArea, wallFaces } from '../../src/render/stonework';
import { planWalls } from '../../src/render/wallPlan';
import { TileMap } from '../../src/rules/tileMap';

const SIZES = lookLab.stonework;

describe('stonework', () => {
  // A small room with a door in its south wall, and a corridor running south from the door.
  const map = TileMap.parse(['-----', '|...|', '|...|', '--+--', '  #  ', '  #  ']);
  const plan = planWalls(map, 0.25);
  const faces = wallFaces(map, plan);

  it('finds each wall face that looks onto floor, joined along its wall', () => {
    // The room's north wall is one face, three squares long, standing a quarter back from the floor.
    const north = faces.filter((face) => face.kind === 'room' && face.facing === 'south' && face.plane === 0.25);
    expect(north).toHaveLength(1);
    expect(north[0]?.from).toBeCloseTo(0.25);
    expect(north[0]?.to).toBeCloseTo(3.75);
    // The corridor's walls are rock, and face it from both sides.
    expect(faces.some((face) => face.kind === 'corridor' && face.facing === 'east')).toBe(true);
    expect(faces.some((face) => face.kind === 'corridor' && face.facing === 'west')).toBe(true);
    // No face looks into rock: the room wall's outer side has none.
    expect(faces.some((face) => face.facing === 'north' && face.plane === -0.5)).toBe(false);
  });

  it('lays blocks in courses that fill the wall without slivers or overhangs', () => {
    const face = faces.find((f) => f.kind === 'room' && f.facing === 'south' && f.plane === 0.25);
    if (!face) throw new Error('no north wall face');
    const blocks = blocksFor(face, 1.25, SIZES);
    const courses = new Set(blocks.map((b) => b.y.toFixed(3)));
    expect(courses.size).toBe(Math.round(1.25 / SIZES.courseHeight));
    for (const block of blocks) {
      expect(block.width).toBeGreaterThan(SIZES.shortestBlock - SIZES.blockGap);
      expect(block.x - block.width / 2).toBeGreaterThanOrEqual(face.from - 1e-6);
      expect(block.x + block.width / 2).toBeLessThanOrEqual(face.to + 1e-6);
      expect(block.y + block.height / 2).toBeLessThanOrEqual(1.25);
    }
  });

  it('staggers the joints of one course from the next, like brickwork', () => {
    const face = { kind: 'room', facing: 'south', plane: 0, from: 0, to: 4 } as const;
    const joints = (y: number): number[] => blocksFor(face, 1, SIZES).filter((b) => Math.abs(b.y - y) < 1e-6).map((b) => b.x + b.width / 2).filter((j) => j < face.to - 0.1);
    const course = 1 / Math.round(1 / SIZES.courseHeight);
    const first = joints(course / 2);
    const second = joints(course * 1.5);
    expect(first.some((j) => second.some((k) => Math.abs(j - k) < 0.05))).toBe(false);
  });

  it('keeps rocks under the wall top and inside their face', () => {
    for (const face of faces.filter((f) => f.kind === 'corridor')) {
      for (const rock of rocksFor(face, 1.25, SIZES)) {
        const along = face.facing === 'east' || face.facing === 'west' ? rock.z : rock.x;
        expect(along).toBeGreaterThanOrEqual(face.from);
        expect(along).toBeLessThanOrEqual(face.to);
        expect(rock.y).toBeLessThanOrEqual(1.25);
      }
    }
  });

  it('scatters pebbles inside their area, the same way every time', () => {
    const area = squareArea({ x: 2, y: 4 });
    const pebbles = pebblesFor(area, SIZES);
    expect(pebbles.length).toBe(SIZES.pebblesPerSquare);
    for (const pebble of pebbles) {
      expect(pebble.x).toBeGreaterThanOrEqual(area.west);
      expect(pebble.x).toBeLessThanOrEqual(area.east);
      expect(pebble.z).toBeGreaterThanOrEqual(area.north);
      expect(pebble.z).toBeLessThanOrEqual(area.south);
    }
    expect(pebblesFor(area, SIZES)).toEqual(pebbles);
    expect(hash(1, 2, 3)).toBe(hash(1, 2, 3));
  });

  it('joins the strips along a wall into one run, so kerb stones come out even', () => {
    const strips = plan.strips.filter((strip) => strip.beside !== 'corridor');
    const runs = joinStrips(strips);
    expect(runs.length).toBeLessThan(strips.length);
    // The room's west wall strip runs the room's full height, two squares, in one piece.
    const west = runs.find((run) => Math.abs(run.west - 0.25) < 1e-6 && run.east - run.west < 0.3);
    expect(west).toBeDefined();
    expect((west?.south ?? 0) - (west?.north ?? 0)).toBeGreaterThanOrEqual(2);
    const lengths = kerbsFor(west ?? strips[0]!, SIZES).map((k) => k.depth);
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThan(1e-6);
  });

  it('cuts each strip of floor by a room wall into kerb stones that fill it', () => {
    const strips = plan.strips.filter((strip) => strip.beside !== 'corridor');
    expect(strips.length).toBeGreaterThan(0);
    for (const strip of strips) {
      const kerbs = kerbsFor(strip, SIZES);
      const area = kerbs.reduce((sum, k) => sum + (k.width + SIZES.kerbGap) * (k.depth + SIZES.kerbGap), 0);
      expect(area).toBeCloseTo((strip.east - strip.west) * (strip.south - strip.north), 5);
    }
  });
});

describe('stone cover', () => {
  const stone = { cell: { x: 0, y: 0 }, x: 0, y: 0, z: 0, width: 0.3, height: 0.2, depth: 0.1, turn: 0, tilt: [0, 0] as const, tone: 1 };

  it('finds every square a stone reaches into, so a stone near a seen square\'s edge waits for the next square', () => {
    expect(coveredSquares({ ...stone, x: 0.2 })).toEqual([{ x: 0, y: 0 }]);
    expect(coveredSquares({ ...stone, x: 0.45 })).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }]);
  });

  it('turns the footprint with the stone', () => {
    expect(coveredSquares({ ...stone, z: 0.45, turn: Math.PI / 2 })).toEqual([{ x: 0, y: 0 }, { x: 0, y: 1 }]);
  });
});
