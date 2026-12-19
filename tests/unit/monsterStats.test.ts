import { describe, expect, it } from 'vitest';
import scales from '../../src/data/monsterScales.json';
import { inWords, levelWithin, MONSTERS, monsterStats } from '../../src/rules/monsterStats';

const BEHAVIOURS = ['thrower', 'scared', 'angered', 'clever', 'pack', 'loner', 'dark dweller', 'hoarder', 'trap', 'friendly'];
const entries = Object.entries(MONSTERS);

describe('the monster list', () => {
  it('uses only words the scales know', () => {
    for (const [id, m] of entries) {
      expect(Object.keys(scales.health.size), id).toContain(m.size);
      expect(Object.keys(scales.health.toughness), id).toContain(m.toughness);
      expect(Object.keys(scales.attack.words), id).toContain(m.attack);
      expect(Object.keys(scales.defence.words), id).toContain(m.defence);
      expect(Object.keys(scales.damage.words), id).toContain(m.damage);
      expect(Object.keys(scales.speed.words), id).toContain(m.speed);
      expect(Object.keys(scales.pack.words), id).toContain(m.pack);
      expect(['slash', 'crush', 'pierce'], id).toContain(m.kind);
      expect(BEHAVIOURS, id).toContain(m.behaviour);
      for (const special of m.specials) expect(Object.keys(scales.specials), id).toContain(special);
    }
  });

  it('gives every monster a sensible band inside the 20 levels', () => {
    for (const [id, m] of entries) {
      const [first, last] = m.band;
      expect(first, id).toBeGreaterThanOrEqual(1);
      expect(last, id).toBeLessThanOrEqual(20);
      expect(first, id).toBeLessThanOrEqual(last);
      expect(m.letter, id).toHaveLength(1);
    }
  });

  it('only names variants of monsters that exist', () => {
    for (const [id, m] of entries) if (m.variantOf) expect(MONSTERS, id).toHaveProperty(m.variantOf);
  });

  it('has no undead', () => {
    for (const id of ['wraith', 'shade', 'vampire', 'lich', 'zombie', 'ghost']) expect(MONSTERS).not.toHaveProperty(id);
  });

  it('has the three guardians on level 20', () => {
    for (const id of ['gem-golem', 'elder-dragon', 'the-collector']) expect(MONSTERS[id]?.band).toEqual([20, 20]);
  });
});

describe('monster numbers', () => {
  const rat = MONSTERS['sewer-rat'];
  const dragon = MONSTERS['elder-dragon'];
  if (!rat || !dragon) throw new Error('test monsters missing');

  it('holds the level inside the band', () => {
    expect(levelWithin(rat, 12)).toBe(4);
    expect(levelWithin(rat, 0)).toBe(1);
    expect(levelWithin(dragon, 5)).toBe(20);
  });

  it('makes a deep monster far stronger than a shallow one', () => {
    const weak = monsterStats(rat, 1);
    const strong = monsterStats(dragon, 20);
    expect(strong.attackBase).toBeGreaterThan(weak.attackBase * 3);
    expect(strong.health).toBeGreaterThan(weak.health * 20);
    expect(strong.experience).toBeGreaterThan(weak.experience * 20);
  });

  it('makes the same monster stronger deeper in its band', () => {
    const wolf = MONSTERS.wolf;
    if (!wolf) throw new Error('wolf missing');
    const shallow = monsterStats(wolf, 8);
    const deep = monsterStats(wolf, 12);
    expect(deep.attackBase).toBeGreaterThan(shallow.attackBase);
    expect(deep.health).toBeGreaterThan(shallow.health);
    expect(deep.pack[1]).toBeGreaterThan(shallow.pack[1]);
  });

  it('keeps a level 1 monster weaker than a new heir', () => {
    const start = scales.prospectorAtStart;
    for (const m of Object.values(MONSTERS).filter((x) => x.band[0] === 1)) {
      const s = monsterStats(m, 1);
      expect(s.attackBase, m.name).toBeLessThan(start.attackBase);
      expect(s.health, m.name).toBeLessThan(start.health);
    }
  });

  it('gives at least one health and no damage to monsters that do none', () => {
    for (const m of Object.values(MONSTERS)) {
      const s = monsterStats(m, m.band[0]);
      expect(s.health, m.name).toBeGreaterThanOrEqual(1);
      if (m.damage === 'none') expect(s.damage).toEqual({ dice: 0, sides: 0, bonus: 0 });
    }
  });

  it('sums a monster up in words', () => {
    expect(inWords(rat)).toBe('tiny, weak, poor attack, nimble defence, in a small group');
  });
});
