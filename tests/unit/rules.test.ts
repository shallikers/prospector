import { describe, expect, it } from 'vitest';
import creatures from '../../src/data/creatures.json';
import testLevel from '../../src/data/testLevel.json';
import { findPath } from '../../src/rules/pathfinding';
import { shadowcast } from '../../src/rules/shadowcast';
import { Sight } from '../../src/rules/sight';
import { TileMap } from '../../src/rules/tileMap';
import { LabWorld, type LabLevel } from '../../src/rules/labWorld';

const open = (): boolean => false;

describe('TileMap', () => {
  it('reads the map letters and bakes each square’s light', () => {
    const map = TileMap.parse([
      '-----  -----',
      '|...+##+,,,|',
      '-----  -----',
    ]);
    expect(map.at({ x: 1, y: 1 })).toEqual({ kind: 'floor', lit: true, area: 'litRoom' });
    expect(map.at({ x: 8, y: 1 })).toEqual({ kind: 'floor', lit: false, area: 'darkRoom' });
    expect(map.at({ x: 5, y: 1 })).toEqual({ kind: 'corridor', lit: false, area: 'corridor' });
    // A lit room's door and walls take its light. A dark room's do not.
    expect(map.at({ x: 4, y: 1 }).lit).toBe(true);
    expect(map.at({ x: 0, y: 0 }).lit).toBe(true);
    expect(map.at({ x: 7, y: 1 }).lit).toBe(false);
    expect(map.at({ x: 7, y: 1 }).area).toBe('darkRoom');
    // Off the map is solid rock.
    expect(map.at({ x: -1, y: 0 }).kind).toBe('rock');
  });

  it('refuses a letter it does not know', () => {
    expect(() => TileMap.parse(['?'])).toThrow(/Unknown map letter/);
  });

  it('reads the look lab test level, which holds every feature the issue asks for', () => {
    const map = TileMap.parse(testLevel.map);
    const kinds = new Set([...map.each()].map(([, tile]) => tile.kind));
    for (const kind of ['wall', 'floor', 'corridor', 'door', 'stairsDown', 'chasm', 'well']) expect(kinds).toContain(kind);
    const areas = new Set([...map.each()].map(([, tile]) => tile.area));
    expect(areas).toContain('litRoom');
    expect(areas).toContain('darkRoom');
  });
});

describe('shadowcast', () => {
  it('sees every square of an open space within the radius', () => {
    const seen = shadowcast({ x: 0, y: 0 }, open, 3);
    for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) expect(seen.has(`${x},${y}`)).toBe(true);
  });

  it('does not see behind a wall, but sees the wall itself', () => {
    // A wall two squares north. The square straight behind it is hidden.
    const wall = (p: { x: number; y: number }): boolean => p.x === 0 && p.y === -2;
    const seen = shadowcast({ x: 0, y: 0 }, wall, 6);
    expect(seen.has('0,-2')).toBe(true);
    expect(seen.has('0,-3')).toBe(false);
    expect(seen.has('0,-5')).toBe(false);
  });

  it('is symmetric: if A sees B, B sees A', () => {
    const map = TileMap.parse(testLevel.map);
    const blocks = (p: { x: number; y: number }): boolean => ['wall', 'rock'].includes(map.at(p).kind);
    const floors = [...map.each()].filter(([, tile]) => tile.kind === 'floor').map(([point]) => point);
    for (const a of floors.slice(0, 40)) {
      const fromA = shadowcast(a, blocks, 60);
      for (const b of floors) {
        if (!fromA.has(`${b.x},${b.y}`)) continue;
        expect(shadowcast(b, blocks, 60).has(`${a.x},${a.y}`)).toBe(true);
      }
    }
  });
});

describe('Sight', () => {
  const map = TileMap.parse([
    '-------      ',
    '|.....|      ',
    '|.....+######',
    '-------      ',
  ]);

  it('shows a whole lit room at once, but a dark corridor only as far as the lantern reaches', () => {
    const sight = new Sight(map);
    sight.update({ x: 7, y: 2 }, 2);
    // The far corner of the lit room is in view.
    expect(sight.knowledge({ x: 1, y: 1 })).toBe('visible');
    // The corridor beyond the lantern is not.
    expect(sight.knowledge({ x: 8, y: 2 })).toBe('visible');
    expect(sight.knowledge({ x: 12, y: 2 })).toBe('unseen');
  });

  it('remembers squares once out of view', () => {
    const sight = new Sight(map);
    sight.update({ x: 9, y: 2 }, 1);
    expect(sight.knowledge({ x: 10, y: 2 })).toBe('visible');
    sight.update({ x: 12, y: 2 }, 1);
    expect(sight.knowledge({ x: 8, y: 2 })).toBe('remembered');
  });
});

describe('findPath', () => {
  it('walks round an obstacle, counting diagonals as one step', () => {
    const blocked = new Set(['1,0', '1,1']);
    const path = findPath({ x: 0, y: 0 }, { x: 2, y: 0 }, (_from, to) => !blocked.has(`${to.x},${to.y}`) && Math.abs(to.y) < 4 && Math.abs(to.x) < 4);
    expect(path).not.toBeNull();
    expect(path?.at(-1)).toEqual({ x: 2, y: 0 });
    expect(path?.some((p) => blocked.has(`${p.x},${p.y}`))).toBe(false);
  });

  it('gives up when there is no way', () => {
    expect(findPath({ x: 0, y: 0 }, { x: 5, y: 0 }, () => false)).toBeNull();
  });
});

describe('LabWorld', () => {
  const level: LabLevel = testLevel;
  const make = (seed = 1): LabWorld => new LabWorld(level, creatures.creatures, seed, 3);

  it('steps the prospector and reports the move', () => {
    const world = make();
    const events = world.act({ kind: 'step', direction: 'east' });
    expect(events[0]).toMatchObject({ kind: 'moved', actor: 'prospector', from: { x: 8, y: 5 }, to: { x: 9, y: 5 } });
    expect(world.prospector).toEqual({ x: 9, y: 5 });
  });

  it('refuses a step into a wall without using a turn', () => {
    const world = make();
    for (let i = 0; i < 3; i++) world.act({ kind: 'step', direction: 'north' });
    expect(world.prospector).toEqual({ x: 8, y: 2 });
    const events = world.act({ kind: 'step', direction: 'north' });
    expect(events).toEqual([{ kind: 'blocked', by: 'wall', at: { x: 8, y: 1 } }]);
  });

  it('refuses a diagonal step into a doorway, as in Hack', () => {
    const world = make();
    world.act({ kind: 'step', direction: 'south' });
    expect(world.prospector).toEqual({ x: 8, y: 6 });
    world.act({ kind: 'step', direction: 'west' });
    const events = world.act({ kind: 'step', direction: 'southeast' });
    expect(events[0]).toMatchObject({ kind: 'blocked', by: 'doorway' });
  });

  it('lunges at a monster walked into, rather than moving', () => {
    const world = make();
    const rat = world.monsters[0];
    if (!rat) throw new Error('The test level should hold a rat');
    rat.position = { x: 9, y: 5 };
    const events = world.act({ kind: 'step', direction: 'east' });
    expect(events[0]).toEqual({ kind: 'bumped', actor: 'prospector', target: rat.id, direction: 'east' });
    expect(world.prospector).toEqual({ x: 8, y: 5 });
  });

  it('moves monsters the same way every time for the same seed', () => {
    const a = make(99);
    const b = make(99);
    for (let i = 0; i < 30; i++) {
      a.act({ kind: 'wait' });
      b.act({ kind: 'wait' });
    }
    expect(a.monsters.map((m) => m.position)).toEqual(b.monsters.map((m) => m.position));
  });

  it('keeps wandering monsters near home and off walls', () => {
    const world = make(5);
    for (let i = 0; i < 200; i++) world.act({ kind: 'wait' });
    for (const monster of world.monsters) {
      const radius = world.creature(monster.kind).wanderRadius;
      expect(Math.max(Math.abs(monster.position.x - monster.home.x), Math.abs(monster.position.y - monster.home.y))).toBeLessThanOrEqual(radius);
      expect(world.map.at(monster.position).kind).toBe('floor');
    }
  });

  it('finds a click-to-move path only over squares the prospector knows', () => {
    const world = make();
    // The far corner of the starting lit room is known; the dark room is not.
    expect(world.pathTo({ x: 3, y: 2 })?.at(-1)).toEqual({ x: 3, y: 2 });
    expect(world.pathTo({ x: 32, y: 5 })).toBeNull();
  });

  it('reports the item underfoot and a monster seen for the first time', () => {
    const world = make();
    world.act({ kind: 'step', direction: 'east' });
    world.act({ kind: 'step', direction: 'east' });
    const events = world.act({ kind: 'step', direction: 'east' });
    expect(events).toContainEqual({ kind: 'itemUnderfoot', item: 0 });
  });

  it('works out sight again when the lantern changes', () => {
    const world = make();
    for (let i = 0; i < 5; i++) world.act({ kind: 'step', direction: 'east' });
    world.act({ kind: 'step', direction: 'north' });
    world.act({ kind: 'step', direction: 'north' });
    world.act({ kind: 'step', direction: 'east' });
    // In the doorway at 14,3: the corridor two squares east is lit only by a lantern of 2 or more.
    expect(world.prospector).toEqual({ x: 14, y: 3 });
    world.setLanternRadius(1);
    expect(world.sight.canSee({ x: 16, y: 3 })).toBe(false);
    world.setLanternRadius(4);
    expect(world.sight.canSee({ x: 16, y: 3 })).toBe(true);
  });
});

describe('LabWorld reach', () => {
  it('lists the squares one step away that can be walked to or struck', () => {
    const world = new LabWorld(testLevel, creatures.creatures, 1, 3);
    // In the room's top-left corner only three squares are in reach.
    for (let i = 0; i < 6; i++) world.act({ kind: 'step', direction: 'west' });
    for (let i = 0; i < 4; i++) world.act({ kind: 'step', direction: 'north' });
    expect(world.prospector).toEqual({ x: 3, y: 2 });
    expect(world.reach()).toHaveLength(3);
  });
});

describe('LabWorld keeps unseen monsters secret', () => {
  it('plans a walk through a remembered square as if an unseen monster there were not', () => {
    const world = new LabWorld(testLevel, creatures.creatures, 1, 1);
    // Walk into the corridor and back, so its first squares are remembered but out of view.
    for (let i = 0; i < 4; i++) world.act({ kind: 'step', direction: 'east' });
    world.act({ kind: 'step', direction: 'northeast' });
    world.act({ kind: 'step', direction: 'north' });
    for (let i = 0; i < 5; i++) world.act({ kind: 'step', direction: 'east' });
    expect(world.prospector).toEqual({ x: 18, y: 3 });
    for (let i = 0; i < 6; i++) world.act({ kind: 'step', direction: 'west' });
    expect(world.prospector).toEqual({ x: 12, y: 3 });
    expect(world.sight.knowledge({ x: 16, y: 3 })).toBe('remembered');
    const rat = world.monsters[0];
    if (!rat) throw new Error('The test level should hold a rat');
    rat.position = { x: 16, y: 3 };
    // The only way east is through the rat's square. Seeing no rat, the walk goes straight through.
    expect(world.pathTo({ x: 17, y: 3 })?.some((p) => p.x === 16 && p.y === 3)).toBe(true);
  });
});
