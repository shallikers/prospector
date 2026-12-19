import { describe, expect, it } from 'vitest';
import { key, type Point } from '../../../src/rules/grid';
import { MAZE_DEPTH, TEMPLE_DEPTH, makeDungeonLevel, stepsFrom } from '../../../src/rules/game/dungeon';
import { Game } from '../../../src/rules/game/game';
import type { Level } from '../../../src/rules/game/level';
import { STATS } from '../game/helpers';

/** A game on the real dungeon, moved to a depth. */
function at(depth: number, seed: number): Game {
  const g = new Game({ seed, stats: { ...STATS }, makeLevel: makeDungeonLevel, noLateArrivals: true });
  if (depth > 1) g.changeLevel(depth, 'fell');
  return g;
}

const AROUND: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** Places where two passages touch only at a corner, with rock between them on both sides. */
function cornerTouches(level: Level): number {
  let n = 0;
  for (const p of level.every((sq) => sq === 'corridor')) {
    for (const dx of [1, -1]) {
      const q = { x: p.x + dx, y: p.y + 1 };
      if (level.square(q) === 'corridor' && level.square({ x: q.x, y: p.y }) === 'rock' && level.square({ x: p.x, y: q.y }) === 'rock') n++;
    }
  }
  return n;
}

function count(level: Level, square: string): number {
  return level.every((sq) => sq === square).length;
}

describe('levels 1 to 18', () => {
  const cases: [number, number][] = [];
  for (const depth of [1, 2, 5, 9, 13, 18]) for (const seed of [1, 2, 3, 4]) cases.push([depth, seed]);

  it.each(cases)('level %i, seed %i, is square, joined up and edged with rock', (depth, seed) => {
    const level = at(depth, seed).level;
    expect(level.width).toBe(level.height);
    if (depth === 1) expect(level.width).toBe(56);
    if (depth === 18) expect(level.width).toBe(64);
    if (depth === 9) expect(level.width).toBe(60);
    // Every square that can be walked on, or opened, can be reached from the stairs up.
    const steps = stepsFrom(level, level.arrival);
    const open = level.every((sq) => ['floor', 'corridor', 'door', 'stairsDown', 'stairsUp'].includes(sq));
    for (const p of open) expect(steps.has(key(p)), `${p.x},${p.y}`).toBe(true);
    for (let i = 0; i < level.width; i++) {
      for (const p of [{ x: i, y: 0 }, { x: 0, y: i }, { x: i, y: level.height - 1 }, { x: level.width - 1, y: i }]) expect(level.square(p)).toBe('rock');
    }
  });

  it.each(cases)('level %i, seed %i, has one obelisk, the stairs and its traps', (depth, seed) => {
    const level = at(depth, seed).level;
    expect(count(level, 'obelisk')).toBe(1);
    expect(count(level, 'stairsUp')).toBe(1);
    expect(level.square(level.arrival)).toBe('stairsUp');
    const downs = count(level, 'stairsDown');
    expect(downs).toBeGreaterThanOrEqual(1);
    expect(downs).toBeLessThanOrEqual(depth < 9 ? 2 : 3);
    expect(level.traps.size).toBeGreaterThanOrEqual(1);
  });

  it.each(cases)('level %i, seed %i, can be drawn in 3D: passages one wide, meeting rooms only at doors', (depth, seed) => {
    const level = at(depth, seed).level;
    const passage = (p: Point): boolean => level.square(p) === 'corridor';
    const roomFloor = (p: Point): boolean => level.room(p) !== -1 && level.square(p) !== 'corridor';
    for (let y = 0; y < level.height - 1; y++) {
      for (let x = 0; x < level.width - 1; x++) {
        const block = [{ x, y }, { x: x + 1, y }, { x, y: y + 1 }, { x: x + 1, y: y + 1 }];
        expect(block.every(passage), `a passage two wide at ${x},${y}`).toBe(false);
      }
    }
    for (const p of level.every((sq) => sq === 'corridor')) {
      for (const s of AROUND) expect(roomFloor({ x: p.x + s.x, y: p.y + s.y }), `a passage beside a room at ${p.x},${p.y}`).toBe(false);
    }
    expect(cornerTouches(level)).toBe(0);
  });

  it('keeps every square reachable, by the doorway rule, and no passages touching at a corner, across many seeds', { timeout: 60000 }, () => {
    for (let seed = 200; seed < 208; seed++) {
      for (let depth = 1; depth <= 18; depth++) {
        const level = at(depth, seed).level;
        const steps = stepsFrom(level, level.arrival);
        const open = level.every((sq) => ['floor', 'corridor', 'door', 'stairsDown'].includes(sq));
        expect(open.filter((p) => !steps.has(key(p))), `seed ${seed}, level ${depth}`).toEqual([]);
        expect(cornerTouches(level), `seed ${seed}, level ${depth}`).toBe(0);
      }
    }
  });

  it('never has more traps than the table gives, counting those hidden in dead ends', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(at(1, seed).level.traps.size).toBeLessThanOrEqual(1);
      expect(at(18, seed).level.traps.size).toBeLessThanOrEqual(5);
    }
  });

  it('holds the same things whatever happened before the prospector arrived', () => {
    const contents = (game: Game): string => {
      game.changeLevel(3, 'fell');
      const items = [...game.level.items.entries()].map(([k, list]) => `${k}:${list.map((i) => `${i.kind}/${'type' in i ? String(i.type) : ''}`).join('+')}`);
      const monsters = game.level.monsters.map((m) => `${m.kind}@${key(m.pos)}:${m.conditions.asleep > 0}`);
      return [...items.sort(), ...monsters.sort()].join(' ');
    };
    const plain = at(1, 5);
    const busy = at(1, 5);
    for (let i = 0; i < 7; i++) busy.random.next();
    busy.act({ kind: 'wait' });
    expect(contents(busy)).toBe(contents(plain));
  });

  it('puts no monster within 7 steps of the stairs up', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      for (const depth of [1, 6, 12, 18]) {
        const level = at(depth, seed).level;
        const steps = stepsFrom(level, level.arrival);
        expect(level.monsters.length).toBeGreaterThan(0);
        for (const m of level.monsters) expect(steps.get(key(m.pos)) ?? 99).toBeGreaterThanOrEqual(7);
      }
    }
  });

  it('places loose items, more of them deeper', () => {
    let shallow = 0;
    let deep = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      shallow += [...at(1, seed).level.items.values()].flat().length;
      deep += [...at(18, seed).level.items.values()].flat().length;
    }
    expect(shallow / 8).toBeGreaterThan(6);
    expect(deep).toBeGreaterThan(shallow);
  });

  it('makes the same level from the same seed', () => {
    const draw = (level: Level): string => level.every(() => true).map((p) => level.square(p)[0]).join('');
    expect(draw(at(7, 42).level)).toBe(draw(at(7, 42).level));
    expect(draw(at(7, 42).level)).not.toBe(draw(at(7, 43).level));
  });

  it('lands each stairs down somewhere different on the level below', () => {
    let checked = 0;
    for (let seed = 1; seed <= 40 && checked < 3; seed++) {
      const g = at(17, seed);
      const downs = g.level.every((sq) => sq === 'stairsDown');
      if (downs.length < 2) continue;
      const landings = downs.map((down) => {
        const game = at(17, seed);
        game.prospector.pos = down;
        game.act({ kind: 'descend' });
        expect(game.depth).toBe(18);
        return key(game.prospector.pos);
      });
      expect(new Set(landings).size).toBe(downs.length);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('the Maze', () => {
  it.each([1, 2, 3, 4, 5, 6])('seed %i: one minotaur, the hero’s spear, an obelisk and a way down', (seed) => {
    const level = at(MAZE_DEPTH, seed).level;
    expect(level.width).toBe(59);
    expect(level.monsters.filter((m) => m.kind === 'minotaur')).toHaveLength(1);
    const spear = [...level.items.values()].flat().find((i) => i.kind === 'weapon' && i.baneOf === 'minotaur');
    expect(spear).toBeDefined();
    expect(count(level, 'obelisk')).toBe(1);
    // Loose items are spread through the passages, not heaped in the minotaur's chamber.
    const itemSquares = [...level.items.keys()].map((k) => k.split(',').map(Number) as [number, number]);
    expect(itemSquares.filter(([x, y]) => level.square({ x, y }) === 'corridor').length).toBeGreaterThan(itemSquares.length / 2);
    const steps = stepsFrom(level, level.arrival);
    for (const down of level.every((sq) => sq === 'stairsDown')) expect(steps.has(key(down))).toBe(true);
    expect(level.diggable({ x: 1, y: 5 })).toBe(false);
    // Every portcullis has a lever, and starts raised.
    expect(level.gates.size).toBeGreaterThan(0);
    for (const [at, gate] of level.gates) {
      expect(gate.open).toBe(true);
      // Each gate has its own lever: no gate is worked by two.
      expect([...level.levers.values()].filter((g) => g.includes(at))).toHaveLength(1);
    }
  });

  it('cannot be dug down through, so the Temple is entered only by its stairs', () => {
    const g = at(MAZE_DEPTH, 1);
    const wand = g.factory.wand('digging');
    g.prospector.bag.push(wand);
    for (let i = 0; i < 4; i++) g.act({ kind: 'zap', item: wand.uid, aim: 'down' });
    expect(g.depth).toBe(MAZE_DEPTH);
    // The same digging on level 18 goes down.
    const above = at(MAZE_DEPTH - 1, 1);
    const other = above.factory.wand('digging');
    above.prospector.bag.push(other);
    above.prospector.maxHealth = above.prospector.health = 1000;
    for (let i = 0; i < 4; i++) above.act({ kind: 'zap', item: other.uid, aim: 'down' });
    expect(above.depth).toBe(MAZE_DEPTH);
  });

  it('lands a fall from above in its passages, not only in the minotaur’s chamber', () => {
    const squares = [1, 2, 3, 4, 5, 6].map((seed) => {
      const g = at(MAZE_DEPTH - 1, seed);
      g.changeLevel(MAZE_DEPTH, 'fell');
      return g.level.square(g.prospector.pos);
    });
    expect(squares).toContain('corridor');
  });
});

describe('the Temple', () => {
  it('holds the amulet on the altar behind a let-down gate, the guardians asleep and the portal', () => {
    const g = at(TEMPLE_DEPTH, 1);
    const level = g.level;
    expect(level.width).toBe(56);
    expect(level.noDigging).toBe(true);
    const altar = level.every((sq) => sq === 'altar')[0]!;
    expect(level.itemsAt(altar).map((i) => i.kind)).toEqual(['amulet']);
    expect(level.monsters.map((m) => m.kind).sort()).toEqual(['elder-dragon', 'gem-golem', 'the-collector']);
    for (const m of level.monsters) expect(m.conditions.asleep).toBe(Number.POSITIVE_INFINITY);
    expect(count(level, 'portal')).toBe(1);
    expect(count(level, 'ironDoor')).toBeGreaterThan(0);
    expect(count(level, 'obelisk')).toBe(1);
    expect([...level.gates.values()].some((gate) => !gate.open)).toBe(true);
  });

  it('opens the altar gate with its lever, so the amulet can be reached', () => {
    const g = at(TEMPLE_DEPTH, 1);
    const level = g.level;
    const altar = level.every((sq) => sq === 'altar')[0]!;
    const walkTo = (to: Point): boolean => {
      const seen = new Set([key(level.arrival)]);
      const queue = [level.arrival];
      for (let i = 0; i < queue.length; i++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const n = { x: queue[i]!.x + dx, y: queue[i]!.y + dy };
            if (seen.has(key(n)) || !level.walkable(n)) continue;
            seen.add(key(n));
            queue.push(n);
          }
        }
      }
      return seen.has(key(to));
    };
    expect(walkTo(altar)).toBe(false);
    const [leverKey] = [...level.levers.entries()].find(([, gates]) => gates.some((k) => !level.gates.get(k)!.open))!;
    const [lx, ly] = leverKey.split(',').map(Number) as [number, number];
    // Stand beside the lever, on a square that can be walked to, and pull it.
    const beside = AROUND.map((s) => ({ x: lx + s.x, y: ly + s.y })).find((p) => level.walkable(p) && walkTo(p))!;
    expect(beside).toBeDefined();
    g.prospector.pos = beside;
    const direction = (['east', 'west', 'south', 'north'] as const)[AROUND.findIndex((s) => beside.x + s.x === lx && beside.y + s.y === ly)]!;
    const events = g.act({ kind: 'move', direction });
    expect(events.find((e) => e.kind === 'leverPulled')).toMatchObject({ open: true });
    expect(walkTo(altar)).toBe(true);
  });
});

describe('the whole dungeon', () => {
  it('can be walked down by the stairs from level 1 to the Temple', () => {
    for (const seed of [1, 2, 3]) {
      const g = new Game({ seed, stats: { ...STATS }, makeLevel: makeDungeonLevel, noLateArrivals: true });
      for (let depth = 1; depth < TEMPLE_DEPTH; depth++) {
        const down = g.level.every((sq) => sq === 'stairsDown')[0]!;
        const steps = stepsFrom(g.level, g.prospector.pos);
        expect(steps.has(key(down)), `level ${depth}`).toBe(true);
        g.prospector.pos = down;
        g.level.monsterAt(down)?.pos && (g.level.monsterAt(down)!.alive = false);
        g.act({ kind: 'descend' });
        expect(g.depth).toBe(depth + 1);
      }
    }
  });
});

describe('portcullises', () => {
  /** The Temple's let-down gate, its lever, and a square beside the lever the prospector can stand on. */
  function altarGate(g: Game): { gate: Point; lever: Point; beside: Point; pull: 'east' | 'west' | 'south' | 'north' } {
    const level = g.level;
    const [leverKey, gates] = [...level.levers.entries()].find(([, keys]) => keys.some((k) => !level.gates.get(k)!.open))!;
    const [lx, ly] = leverKey.split(',').map(Number) as [number, number];
    const [gx, gy] = gates[0]!.split(',').map(Number) as [number, number];
    const i = AROUND.findIndex((s) => level.walkable({ x: lx - s.x, y: ly - s.y }));
    const s = AROUND[i]!;
    return { gate: { x: gx, y: gy }, lever: { x: lx, y: ly }, beside: { x: lx - s.x, y: ly - s.y }, pull: (['east', 'west', 'south', 'north'] as const)[i]! };
  }

  it('cannot be walked through while let down', () => {
    const g = at(TEMPLE_DEPTH, 2);
    const { gate } = altarGate(g);
    const i = AROUND.findIndex((s) => g.level.walkable({ x: gate.x - s.x, y: gate.y - s.y }));
    g.prospector.pos = { x: gate.x - AROUND[i]!.x, y: gate.y - AROUND[i]!.y };
    const events = g.act({ kind: 'move', direction: (['east', 'west', 'south', 'north'] as const)[i]! });
    expect(events).toContainEqual(expect.objectContaining({ kind: 'blocked', why: 'gateDown' }));
    expect(g.prospector.pos).not.toEqual(gate);
  });

  it('goes up and down with its lever, and will not come down on anyone', () => {
    const g = at(TEMPLE_DEPTH, 2);
    const { gate, beside, pull } = altarGate(g);
    g.prospector.pos = beside;
    expect(g.act({ kind: 'move', direction: pull })).toContainEqual(expect.objectContaining({ kind: 'leverPulled', open: true }));
    expect(g.level.walkable(gate)).toBe(true);
    const m = g.spawn('jackal', gate, g.newGroup());
    m.conditions.asleep = Number.POSITIVE_INFINITY;
    expect(g.act({ kind: 'move', direction: pull })).toContainEqual(expect.objectContaining({ kind: 'blocked', why: 'gateBlocked' }));
    // Once nobody stands under it, the gate comes down.
    m.alive = false;
    expect(g.act({ kind: 'move', direction: pull })).toContainEqual(expect.objectContaining({ kind: 'leverPulled', open: false }));
    expect(g.level.walkable(gate)).toBe(false);
  });
});

describe('random play on the Maze and the Temple', () => {
  it.each([[MAZE_DEPTH, 1], [MAZE_DEPTH, 2], [TEMPLE_DEPTH, 1]])('level %i, seed %i, runs without breaking', (depth, seed) => {
    const g = at(depth, seed);
    g.prospector.maxHealth = g.prospector.health = 100000;
    const directions = ['north', 'south', 'east', 'west', 'northeast', 'northwest', 'southeast', 'southwest'] as const;
    for (let i = 0; i < 600 && !g.ending; i++) {
      const d = directions[g.random.int(0, 7)]!;
      g.act(g.random.next() < 0.9 ? { kind: 'move', direction: d } : { kind: 'wait' });
      for (const m of g.level.monsters) expect(g.level.inside(m.pos)).toBe(true);
    }
    expect(g.turn).toBeGreaterThan(100);
  });
});
