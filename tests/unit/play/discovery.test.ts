import { describe, expect, it } from 'vitest';
import { discoveryFor } from '../../../src/play/discovery';
import { before } from '../../../src/play/feedback';
import { testGame } from '../game/helpers';

const quiet = () => testGame(3, undefined, { noLateArrivals: true });

describe('the discovery card', () => {
  it('names a potion learned by drinking it, says what happened, and marks it learned', () => {
    const g = quiet();
    const potion = g.factory.potion('healing');
    g.prospector.bag.push(potion);
    g.prospector.health = 3;
    const was = before(g);
    const card = discoveryFor(g, g.act({ kind: 'drink', item: potion.uid }), was)!;
    expect(card.title).toBe('Potion of healing');
    expect(card.learned).toBe(true);
    expect(card.item?.kind).toBe('potion');
    expect(card.lines.length).toBeGreaterThan(0);
  });

  it('says nothing obvious happened when a drink teaches nothing, and offers to name the rest of the kind', () => {
    const g = quiet();
    const two = g.factory.potion('detectGems', 2);
    g.prospector.bag.push(two);
    const was = before(g);
    // A drink that showed nothing: only the drinking itself is reported.
    const card = discoveryFor(g, [{ kind: 'used', item: g.name(two), how: 'drink' }], was)!;
    expect(card.learned).toBe(false);
    expect(card.lines).toEqual(['Nothing obvious happened.']);
    expect(card.nameable).toBe(two.uid);
  });

  it('shows a weapon learned by wielding it, and nothing for one already known', () => {
    const g = quiet();
    const sword = g.factory.weapon('shortSword', 1);
    sword.known = false;
    g.prospector.bag.push(sword);
    let was = before(g);
    const card = discoveryFor(g, g.act({ kind: 'wield', item: sword.uid }), was)!;
    expect(card.learned).toBe(true);
    expect(card.title).toMatch(/short sword/);
    was = before(g);
    expect(discoveryFor(g, g.act({ kind: 'wield', item: null }), was)).toBeNull();
  });

  it('tells only what the action did, not what a monster did in the same turn', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const g = testGame(seed, undefined, { noLateArrivals: true });
      const p = g.prospector.pos;
      const jackal = g.spawn('jackal', { x: p.x + 1, y: p.y }, g.newGroup(), true);
      Object.assign(jackal, { hostile: true, noticed: true, lastSeen: { ...p } });
      const potion = g.factory.potion('detectGems');
      g.prospector.bag.push(potion);
      const was = before(g);
      const events = g.act({ kind: 'drink', item: potion.uid });
      const card = discoveryFor(g, events.slice(0, g.actionEvents), was)!;
      expect(card.lines.some((l) => /jackal/.test(l)), `seed ${seed}: ${card.lines.join(' | ')}`).toBe(false);
    }
  });

  it('says what a weapon turned out to be when wielding it teaches it', () => {
    const g = quiet();
    const sword = g.factory.weapon('shortSword', 1);
    sword.known = false;
    g.prospector.bag.push(sword);
    const was = before(g);
    const events = g.act({ kind: 'wield', item: sword.uid });
    const card = discoveryFor(g, events.slice(0, g.actionEvents), was)!;
    expect(card.lines[0]).toMatch(/^Quality .+, enchantment [+-]\d+\.$/);
  });

  it('shows what an obelisk gave', () => {
    const g = quiet();
    const card = discoveryFor(g, [
      { kind: 'statChanged', stat: 'wisdom', by: 1, why: 'the obelisk' },
      { kind: 'obeliskRead', gift: 'stat', detail: 'wisdom' },
    ], before(g))!;
    expect(card.title).toBe('Obelisk: a stat grows');
    expect(card.picture).toBe('obelisk');
    expect(card.lines.length).toBe(2);
  });

  it('shows nothing for a turn that found nothing out and used nothing', () => {
    const g = quiet();
    const was = before(g);
    expect(discoveryFor(g, g.act({ kind: 'wait' }), was)).toBeNull();
  });
});
