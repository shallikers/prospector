import { describe, expect, it } from 'vitest';
import { DIRECTIONS } from '../../../src/rules/grid';
import type { Action } from '../../../src/rules/game/action';
import { POTION_IDS, RING_IDS, SCROLL_IDS, WAND_IDS } from '../../../src/rules/game/data';
import { Game } from '../../../src/rules/game/game';
import { Level } from '../../../src/rules/game/level';
import { STAGE_0_MONSTERS } from '../../../src/rules/game/monster';
import { STATS } from './helpers';

/**
 * Random play against every stage 0 monster, with every kind of item in the
 * bag. It checks nothing breaks and the numbers stay sane, not that the
 * play is good.
 */

const ROOM = (lit: boolean): string[] => {
  const f = lit ? '.' : ',';
  const rows = ['-'.repeat(40)];
  for (let y = 0; y < 18; y++) rows.push(`|${f.repeat(38)}|`);
  rows.push('-'.repeat(40));
  rows[3] = `|${f.repeat(5)}<${f.repeat(10)}0${f.repeat(10)}{${f.repeat(10)}|`;
  rows[15] = `|${f.repeat(20)}>${f.repeat(8)}:${f.repeat(8)}|`;
  return rows;
};

function soak(seed: number, steps: number): Game {
  const g = new Game({ seed, stats: { ...STATS, constitution: 18 }, makeLevel: (d) => Level.parse(d, ROOM(d % 2 === 1)) });
  const p = g.prospector;
  // Below half health, so resting is tried too.
  p.maxHealth = 250000;
  p.health = 100000;
  const random = g.random;
  const placeAll = (): void => {
    for (const [kind] of STAGE_0_MONSTERS) {
      const at = g.randomFreeSquare();
      if (at && random.next() < 0.15) g.spawn(kind, at, g.newGroup(), random.next() < 0.5);
    }
  };
  placeAll();
  for (const id of POTION_IDS) p.bag.push(g.factory.potion(id));
  for (const id of SCROLL_IDS) p.bag.push(g.factory.scroll(id));
  for (const id of WAND_IDS) p.bag.push(g.factory.wand(id));
  for (const id of RING_IDS.slice(0, 2)) p.bag.push(g.factory.ring(id));
  p.bag.push(g.factory.weapon('spear', 1), g.factory.weapon('bow', 2), g.factory.ammo('arrow', 20), g.factory.weapon('dagger', 1));
  let depth = g.depth;
  for (let i = 0; i < steps && !g.ending; i++) {
    const d = DIRECTIONS[random.int(0, 7)]!;
    const it = p.bag[random.int(0, Math.max(0, p.bag.length - 1))];
    const choices: Action[] = [
      { kind: 'move', direction: d },
      { kind: 'move', direction: d },
      { kind: 'move', direction: d },
      { kind: 'attack', direction: d },
      { kind: 'wait' },
      { kind: 'wait' },
      { kind: 'rest' },
      { kind: 'pickUp' },
      { kind: 'descend' },
      { kind: 'readObelisk' },
      { kind: 'drinkWell' },
      { kind: 'dig', direction: d },
      { kind: 'fire', direction: d },
    ];
    if (it) {
      choices.push(
        { kind: 'drink', item: it.uid },
        { kind: 'read', item: it.uid },
        { kind: 'zap', item: it.uid, aim: random.next() < 0.1 ? 'down' : d },
        { kind: 'throw', item: it.uid, direction: d },
        { kind: 'wield', item: it.uid },
        { kind: 'wear', item: it.uid },
        { kind: 'putOn', item: it.uid },
        { kind: 'drop', item: it.uid },
      );
    }
    const events = g.act(choices[random.int(0, choices.length - 1)]!);
    expect(Array.isArray(events)).toBe(true);
    if (g.depth !== depth) {
      depth = g.depth;
      placeAll();
    }
    // Health is held to one decimal place.
    expect(Math.abs(p.health * 10 - Math.round(p.health * 10))).toBeLessThan(1e-6);
    for (const m of g.level.monsters) {
      expect(Number.isFinite(m.health), m.kind).toBe(true);
      expect(g.level.inside(m.pos), m.kind).toBe(true);
    }
  }
  return g;
}

describe('random play against every monster', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    it(`runs without breaking, seed ${seed}`, () => {
      const g = soak(seed, 1500);
      // Many random actions are refused and take no time, so this only checks the run kept going.
      expect(g.turn).toBeGreaterThan(300);
    });
  }
});
