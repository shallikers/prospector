import { describe, expect, it } from 'vitest';
import { criticalFor, exchange, finalDamage, scaleFor } from '../../../src/rules/game/combat';
import { attackNumbers, newProspector, wielding } from '../../../src/rules/game/prospector';
import { SeededRandom } from '../../../src/core/random';
import { MONSTERS, monsterStats } from '../../../src/rules/monsterStats';
import { ItemFactory } from '../../../src/rules/game/items';
import { fixedD100, STATS } from './helpers';

describe('the worked example in the spec (section 6.7)', () => {
  const random = new SeededRandom(1);
  const p = newProspector(random, { ...STATS });
  const pick = new ItemFactory(random).weapon('pick', 1, { quality: 'plain', enchantment: 0, known: true });
  p.bag.push(pick);
  p.wielded = pick.uid;

  it('gives a Strength 14 prospector with a plain pick attack base 27, learned 10', () => {
    expect(attackNumbers(p, wielding(p))).toEqual({ base: 27, learned: 10 });
    expect(scaleFor(10)).toBeCloseTo(1.15);
  });

  it('gives a sewer rat on level 1 defence base 23, learned 2', () => {
    const rat = monsterStats(MONSTERS['sewer-rat']!, 1);
    expect([rat.defenceBase, rat.defenceLearned]).toEqual([23, 2]);
  });

  it('hits the rat with a margin of 34 and no critical', () => {
    const ex = exchange(fixedD100([62, 40]), { base: 27, learned: 10 }, { base: 23, learned: 2 }, { melee: true });
    expect(ex.attack.total).toBeCloseTo(98.3);
    expect(ex.defence.total).toBeCloseTo(64.2);
    expect(ex.margin).toBeCloseTo(34.1);
    expect(ex.hit).toBe(true);
    expect(ex.critical).toBeNull();
  });
});

describe('special rolls', () => {
  it('always misses on 1 to 4, and a melee 1 hits the attacker', () => {
    const four = exchange(fixedD100([4, 1]), { base: 500, learned: 0 }, { base: 0, learned: 0 }, { melee: true });
    expect(four.hit).toBe(false);
    expect(four.selfHit).toBe(false);
    const one = exchange(fixedD100([1, 50]), { base: 0, learned: 0 }, { base: 0, learned: 0 }, { melee: true });
    expect(one.selfHit).toBe(true);
  });

  it('counts a defender fumble as base only', () => {
    const ex = exchange(fixedD100([10, 3]), { base: 20, learned: 0 }, { base: 25, learned: 0 }, {});
    expect(ex.defence.total).toBe(25);
    expect(ex.hit).toBe(true);
  });

  it('rolls again on 96 or more, with no limit', () => {
    const ex = exchange(fixedD100([97, 99, 20, 50]), { base: 0, learned: 0 }, { base: 0, learned: 0 }, {});
    expect(ex.attack.dice).toEqual([97, 99, 20]);
    expect(ex.attack.d100).toBe(216);
    expect(ex.attack.openEnded).toBe(true);
  });

  it('gives a helpless defender no roll', () => {
    const ex = exchange(fixedD100([50]), { base: 0, learned: 0 }, { base: 30, learned: 0 }, { helpless: true });
    expect(ex.defence.dice).toEqual([]);
    expect(ex.defence.total).toBe(30);
  });
});

describe('criticals and damage', () => {
  it('sets the level by margin, and axes start at 40', () => {
    expect(criticalFor(49)).toBeNull();
    expect(criticalFor(50)).toBe('light');
    expect(criticalFor(75)).toBe('hard');
    expect(criticalFor(100)).toBe('severe');
    expect(criticalFor(40, 40)).toBe('light');
  });

  it('multiplies, takes off armour, and always does at least 1', () => {
    expect(finalDamage(4, 2, 1)).toBe(7);
    expect(finalDamage(4, 1, 2, 0.5)).toBe(3);
    expect(finalDamage(1, 1, 5)).toBe(1);
    expect(finalDamage(3.33, 1.5, 0)).toBe(5);
  });
});
