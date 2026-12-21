import { describe, expect, it } from 'vitest';
import { HALOS, conditionWords, haloLesson, haloOf } from '../../../src/play/halos';
import { testGame } from '../game/helpers';

describe('halos', () => {
  it('show nothing on a monster with no condition, and one colour by family when it has one', () => {
    const g = testGame(1, undefined, { noLateArrivals: true });
    const m = g.spawn('jackal', { x: 6, y: 2 }, g.newGroup(), true);
    expect(haloOf(m)).toBeNull();
    m.conditions.fleeing = 3;
    expect(haloOf(m)?.id).toBe('fleeing');
    // Asleep comes first in the list, so it shows over fleeing.
    m.conditions.asleep = 5;
    expect(haloOf(m)?.id).toBe('still');
    expect(HALOS.map((h) => h.id)).toEqual(['still', 'wild', 'stuck', 'hurting', 'fleeing']);
    // A stunned monster loses its turns, so it shows blue.
    m.conditions.asleep = 0;
    m.conditions.fleeing = 0;
    m.conditions.stunned = 2;
    expect(haloOf(m)?.id).toBe('still');
  });

  it('names every condition, and teaches a colour only the first time it is looked at', () => {
    const g = testGame(1, undefined, { noLateArrivals: true });
    const m = g.spawn('jackal', { x: 6, y: 2 }, g.newGroup(), true);
    m.conditions.asleep = 5;
    m.conditions.bleeds.push({ amount: 1, turns: 3, byProspector: true });
    expect(conditionWords(m)).toEqual(['asleep', 'bleeding']);
    const learned = new Set<string>();
    expect(haloLesson(m, learned)).toBe('Blue halo: it cannot act.');
    expect(haloLesson(m, learned)).toBeNull();
    expect([...learned]).toEqual(['still']);
  });
});
