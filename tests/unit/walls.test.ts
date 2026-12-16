import { describe, expect, it } from 'vitest';
import { lightSources, openField, planWalls, VOID, type OpenField, type WallBox } from '../../src/render/wallPlan';
import { TileMap } from '../../src/rules/tileMap';

/** Whether any wall block covers a point, in world units. */
function solidAt(boxes: readonly WallBox[], x: number, y: number): boolean {
  return boxes.some((b) => x > b.west && x < b.east && y > b.north && y < b.south);
}

describe('wall plan', () => {
  // A small room with a door in its south wall, and a corridor running south from the door.
  const map = TileMap.parse([
    '-----',
    '|...|',
    '|...|',
    '--+--',
    '  #  ',
    '  #  ',
  ]);
  const plan = planWalls(map, 0.25);
  const { boxes, ledges } = plan;

  it('stands a room wall back a quarter of a square from the floor', () => {
    // The north wall, at row 0: solid up to a quarter short of the room, open beyond.
    expect(solidAt(boxes, 2, 0.2)).toBe(true);
    expect(solidAt(boxes, 2, 0.3)).toBe(false);
    // The wall's outer edge faces rock, so it stays solid to its edge.
    expect(solidAt(boxes, 2, -0.45)).toBe(true);
  });

  it('cuts the inside corner of a room so the two walls meet cleanly', () => {
    // The north-west corner square: open where it touches the room diagonally, solid elsewhere.
    expect(solidAt(boxes, 0.4, 0.4)).toBe(false);
    expect(solidAt(boxes, 0, 0.4)).toBe(true);
    expect(solidAt(boxes, 0.4, 0)).toBe(true);
  });

  it('runs a wall straight into a door frame', () => {
    // The wall square west of the door, at 1,3: solid right up to the door's edge on its line.
    expect(solidAt(boxes, 1.4, 3)).toBe(true);
    // But set back from the room on its north side.
    expect(solidAt(boxes, 1.4, 2.6)).toBe(false);
  });

  it('puts a header over each door, set in from both faces of the wall', () => {
    const { headers } = planWalls(map, 0.25, 0.1);
    expect(headers).toHaveLength(1);
    // The door at 2,3 runs north to south; its header spans the doorway and stands 0.35 in from each side.
    expect(headers[0]).toMatchObject({ west: 1.5, east: 2.5 });
    expect(headers[0]?.north).toBeCloseTo(2.85);
    expect(headers[0]?.south).toBeCloseTo(3.15);
  });

  it('gives corridors walls of their own, set back from the floor', () => {
    // Rock beside the corridor at 1,4 and 3,4 becomes wall, a quarter short of the corridor.
    expect(solidAt(boxes, 1, 4)).toBe(true);
    expect(solidAt(boxes, 1.3, 4)).toBe(false);
    expect(solidAt(boxes, 3, 5)).toBe(true);
    expect(solidAt(boxes, 2.7, 5)).toBe(false);
    // The corridor itself is clear.
    expect(solidAt(boxes, 2, 4.5)).toBe(false);
  });

  it('leaves rock with nothing open around it as plain rock', () => {
    const buried = TileMap.parse(['     ', '     ', '  #  ', '     ', '     ']);
    const plan = planWalls(buried, 0.25);
    // Only the eight squares around the corridor square get walls.
    expect(plan.boxes.every((b) => Math.abs(b.cell.x - 2) <= 1 && Math.abs(b.cell.y - 2) <= 1)).toBe(true);
    expect(solidAt(plan.boxes, 0, 0)).toBe(false);
  });

  it('puts floor in front of every set-back wall, coloured like the floor beside it', () => {
    const at = (x: number, y: number) => ledges.find((l) => l.cell.x === x && l.cell.y === y);
    expect(at(2, 0)?.beside).toBe('floor');
    expect(at(1, 4)?.beside).toBe('corridor');
    // A wall with no set-back strip needs no floor under it: there is none at the far corner rock.
    expect(at(0, 5)).toBeUndefined();
  });

  describe('open field', () => {
    const field = openField(map, plan, 8);
    /** The field's value at a point, in world units. */
    const at = (f: OpenField, x: number, y: number): number =>
      f.distance[Math.floor((y + 0.5) * f.perSquare) * f.width + Math.floor((x + 0.5) * f.perSquare)] ?? Number.NaN;

    it('marks floor, and the strip in front of a wall, as open', () => {
      expect(at(field, 2, 1)).toBe(0);
      expect(at(field, 2, 0.4)).toBe(0);
    });

    it('measures how far a point lies inside a wall', () => {
      // The north wall's face is at 0.25. A point at 0.0 is a quarter of a square in, within a sample.
      expect(at(field, 2, 0)).toBeGreaterThan(0.15);
      expect(at(field, 2, 0)).toBeLessThan(0.35);
      expect(at(field, 2, -0.4)).toBeGreaterThan(at(field, 2, 0));
    });

    it('marks rock with no wall in it as rock', () => {
      expect(at(field, 0, 5)).toBe(VOID);
    });
    it('counts the header over a door as wall, so wall tops fade straight across it', () => {
      const inset = openField(map, planWalls(map, 0.25, 0.1), 8);
      // Under the header, in the middle of the doorway, a point is as deep in wall as beside the door.
      expect(at(inset, 2, 3)).toBeGreaterThan(0);
      expect(at(inset, 2, 3)).toBeCloseTo(at(inset, 1, 3) - 0.1, 1);
      // In front of the header, inside the doorway, is open.
      expect(at(inset, 2, 2.7)).toBe(0);
    });
  });
});

describe('wall light', () => {
  // A corridor that bends: east along row 1, then south down column 2.
  const bend = TileMap.parse([
    '     ',
    ' ##  ',
    '  #  ',
    '     ',
  ]);

  it('lights a wall from the open squares beside it', () => {
    expect(lightSources(bend, { x: 1, y: 0 })).toEqual([{ x: 1, y: 1 }]);
  });

  it('never lights a wall from a square further along the corridor, so walls stop at the last seen square', () => {
    // Rock south of the corridor's first square: the bend square is diagonal, with open floor between.
    expect(lightSources(bend, { x: 1, y: 2 })).not.toContainEqual({ x: 2, y: 1 });
  });

  it('lights the rock at an inside corner from the corner square, so the corner shows', () => {
    // The outer corner of the bend touches the floor only diagonally, with rock on both sides between.
    expect(lightSources(bend, { x: 3, y: 0 })).toEqual([{ x: 2, y: 1 }]);
  });

  it('gives floor no other light than its own', () => {
    expect(lightSources(bend, { x: 1, y: 1 })).toEqual([]);
  });
});
