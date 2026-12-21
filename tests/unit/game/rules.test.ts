import { describe, expect, it } from 'vitest';
import { criticalEffect } from '../../../src/rules/game/combat';
import { applyCritical, prospectorMeleeStrike } from '../../../src/rules/game/fight';
import { Game } from '../../../src/rules/game/game';
import { Level } from '../../../src/rules/game/level';
import { RULES } from '../../../src/rules/game/monster';
import { MAP, STATS, testGame } from './helpers';

/** A long lit room, 40 wide, with an obelisk. */
const HALL = ['-'.repeat(42), `|${'.'.repeat(40)}|`, `|${'.'.repeat(19)}0${'.'.repeat(20)}|`, `|${'.'.repeat(40)}|`, '-'.repeat(42)];
const hall = (seed: number, stats = STATS): Game =>
  new Game({ seed, stats: { ...stats }, makeLevel: (d) => Level.parse(d, HALL), noLateArrivals: true });

describe('speed', () => {
  it('gives a monster its speed in moves, fractions carried over', () => {
    for (const [speed, expected] of [[1, 20], [1.5, 30], [0.5, 10]] as const) {
      const g = hall(1);
      g.prospector.pos = { x: 1, y: 1 };
      const m = g.spawn('jackal', { x: 40, y: 1 }, g.newGroup(), true);
      m.speed = speed;
      m.noticed = true;
      m.lastSeen = { x: 1, y: 1 };
      // Paralysed for 19 turns, plus the wait itself: 20 turns of monster moves.
      g.prospector.conditions.paralysed = 19;
      const events = g.act({ kind: 'wait' });
      expect(g.turn).toBe(20);
      expect(events.filter((e) => e.kind === 'moved' && e.who === m.id).length, `speed ${speed}`).toBe(expected);
    }
  });
});

describe('how long conditions last', () => {
  it('makes a stun of 1 cost exactly one turn', () => {
    const g = testGame(1, MAP, { noLateArrivals: true });
    g.act({ kind: 'wait' });
    expect(g.turn).toBe(1);
    g.prospector.conditions.stunned = 1;
    g.act({ kind: 'wait' });
    expect(g.turn).toBe(3);
    expect(g.prospector.conditions.stunned).toBe(0);
  });

  it('takes as many tries to climb out of a pit as it says', () => {
    const g = testGame(1, MAP, { noLateArrivals: true });
    g.prospector.conditions.inPit = 3;
    for (let i = 0; i < 3; i++) expect(g.act({ kind: 'move', direction: 'east' })[0]).toMatchObject({ kind: 'blocked', why: 'pit' });
    g.act({ kind: 'move', direction: 'east' });
    expect(g.prospector.pos).toEqual({ x: 5, y: 2 });
  });

  it('costs a turn when confusion walks the prospector into a wall, so there is no free retry', () => {
    const closet = ['---', '|.|', '---'];
    const g = new Game({ seed: 3, stats: { ...STATS }, makeLevel: (d) => Level.parse(d, closet), noLateArrivals: true });
    g.prospector.conditions.confused = 1000;
    for (let i = 0; i < 40; i++) g.act({ kind: 'move', direction: 'east' });
    expect(g.turn).toBeGreaterThan(5);
    expect(g.turn).toBeLessThan(35);
  });
});

describe('being swallowed', () => {
  it('is escaped by a scroll of teleport', () => {
    const g = hall(2);
    const worm = g.spawn('purple-worm', { x: 5, y: 2 }, g.newGroup(), true);
    g.prospector.conditions.swallowedBy = worm.id;
    g.prospector.pos = { ...worm.pos };
    const scroll = g.factory.scroll('teleport');
    g.prospector.bag.push(scroll);
    g.act({ kind: 'read', item: scroll.uid });
    expect(g.prospector.conditions.swallowedBy).toBeNull();
    expect(g.prospector.pos).not.toEqual(worm.pos);
  });
});

describe('digging monsters', () => {
  it('take five turns to dig through a square, and say so when they start', () => {
    // The hall with solid rock under it.
    const g = new Game({ seed: 6, stats: { ...STATS }, makeLevel: (d) => Level.parse(d, [...HALL, ' '.repeat(42), ' '.repeat(42), ' '.repeat(42), ' '.repeat(42)]), noLateArrivals: true });
    g.prospector.pos = { x: 5, y: 1 };
    // A gnome buried in the rock under the hall, hunting the prospector.
    const gnome = g.spawn('gnome', { x: 5, y: 7 }, g.newGroup(), true);
    gnome.hostile = true;
    gnome.provoked = true;
    gnome.noticed = true;
    gnome.lastSeen = { x: 5, y: 1 };
    gnome.speed = 1;
    const first = g.act({ kind: 'wait' });
    expect(first.some((e) => e.kind === 'digging' && e.who === gnome.id)).toBe(true);
    for (let turn = 2; turn < RULES.digTurns; turn++) {
      const events = g.act({ kind: 'wait' });
      expect(gnome.pos, `turn ${turn}`).toEqual({ x: 5, y: 7 });
      expect(events.some((e) => e.kind === 'digging'), `turn ${turn}`).toBe(false);
    }
    g.act({ kind: 'wait' });
    expect(gnome.pos.y).toBe(6);
    expect(g.level.square(gnome.pos)).toBe('corridor');
  });

  it('keep to one square at a time when buried far from their target, so each square is started once', () => {
    const rock = Array.from({ length: 24 }, () => ' '.repeat(42));
    for (let seed = 1; seed <= 10; seed++) {
      const g = new Game({ seed, stats: { ...STATS }, makeLevel: (d) => Level.parse(d, [...HALL, ...rock]), noLateArrivals: true });
      g.prospector.pos = { x: 5, y: 1 };
      const gnome = g.spawn('gnome', { x: 5, y: 22 }, g.newGroup(), true);
      Object.assign(gnome, { hostile: true, provoked: true, noticed: true, lastSeen: { x: 5, y: 1 }, speed: 1 });
      let started = 0;
      for (let turn = 0; turn < RULES.digTurns * 3; turn++) started += g.act({ kind: 'wait' }).filter((e) => e.kind === 'digging').length;
      expect(started, `seed ${seed}`).toBe(3);
      expect(gnome.pos.y, `seed ${seed}`).toBe(19);
    }
  });

  it('walk beside a wall rather than starting to dig it, when the way is clear', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = hall(seed);
      g.prospector.pos = { x: 30, y: 1 };
      const gnome = g.spawn('gnome', { x: 3, y: 1 }, g.newGroup(), true);
      Object.assign(gnome, { hostile: true, provoked: true, noticed: true, lastSeen: { x: 30, y: 1 } });
      for (let turn = 0; turn < 20; turn++) {
        const events = g.act({ kind: 'wait' });
        expect(events.some((e) => e.kind === 'digging'), `seed ${seed} turn ${turn}`).toBe(false);
      }
    }
  });
});

describe('bleeding', () => {
  it('counts a death by a bleed the prospector caused as the prospector kill', () => {
    const g = hall(3);
    const rat = g.spawn('sewer-rat', { x: 30, y: 3 }, g.newGroup());
    rat.health = 0.5;
    rat.conditions.bleeds.push({ amount: 1, turns: 3, byProspector: true });
    g.act({ kind: 'wait' });
    expect(rat.alive).toBe(false);
    expect(g.record.kills.get('sewer-rat')).toBe(1);
  });
});

describe('criticals', () => {
  it('bleeds on a slash, longer for each point of sharpness over 2', () => {
    const g = hall(4);
    const rat = g.spawn('sewer-rat', { x: 5, y: 1 }, g.newGroup());
    g.prospector.pos = { x: 4, y: 1 };
    const s = { ...prospectorMeleeStrike(g, rat), kind: 'slash' as const, sharpness: 4 };
    applyCritical(g, g.prospector, rat, s, 'light', criticalEffect('slash', 'light'));
    expect(rat.conditions.bleeds).toEqual([{ amount: 1, turns: 5, byProspector: true }]);
  });

  it('knocks back on a light crush, or stuns if there is no room, longer for heavy weapons', () => {
    const g = hall(5);
    g.prospector.pos = { x: 4, y: 1 };
    const rat = g.spawn('sewer-rat', { x: 5, y: 1 }, g.newGroup());
    const s = { ...prospectorMeleeStrike(g, rat), kind: 'crush' as const, weight: 5 };
    applyCritical(g, g.prospector, rat, s, 'light', criticalEffect('crush', 'light'));
    expect(rat.pos).toEqual({ x: 6, y: 1 });
    g.prospector.pos = { x: 39, y: 1 };
    rat.pos = { x: 40, y: 1 };
    applyCritical(g, g.prospector, rat, s, 'light', criticalEffect('crush', 'light'));
    expect(rat.pos).toEqual({ x: 40, y: 1 });
    expect(rat.conditions.stunned).toBe(1 + 2);
  });

  it('stuns instead of knocking back with a mace on a light critical', () => {
    const g = hall(6);
    g.prospector.pos = { x: 4, y: 1 };
    const rat = g.spawn('sewer-rat', { x: 5, y: 1 }, g.newGroup());
    const s = { ...prospectorMeleeStrike(g, rat), kind: 'crush' as const, weight: 4, lightStuns: true };
    applyCritical(g, g.prospector, rat, s, 'light', criticalEffect('crush', 'light'));
    expect(rat.pos).toEqual({ x: 5, y: 1 });
    expect(rat.conditions.stunned).toBe(2);
  });
});

describe('wands', () => {
  it('give a sleeping monster no defence roll', () => {
    const g = hall(7);
    g.prospector.pos = { x: 4, y: 1 };
    const troll = g.spawn('hill-orc', { x: 8, y: 1 }, g.newGroup());
    troll.conditions.asleep = Number.POSITIVE_INFINITY;
    const wand = g.factory.wand('striking');
    g.prospector.bag.push(wand);
    g.prospector.stats.intelligence = 40;
    const events = g.act({ kind: 'zap', item: wand.uid, aim: 'east' });
    const attack = events.find((e) => e.kind === 'attacked');
    expect(attack?.kind === 'attacked' && attack.exchange.defence.dice).toEqual([]);
  });
});

describe('growth', () => {
  it('rolls a ticked skill: low skills rise by 1d6, and the tick clears', () => {
    const g = testGame();
    g.tick('blades');
    g.rollSkills();
    const blades = g.prospector.skills.blades;
    expect(blades.learned).toBeGreaterThanOrEqual(1);
    expect(blades.learned).toBeLessThanOrEqual(6);
    expect(blades.ticked).toBe(false);
  });

  it('lets use raise a stat to 16 counting the roll only, so obelisk gains do not block it', () => {
    const g = testGame(8);
    const p = g.prospector;
    p.stats.strength += 2; // an obelisk gift on top of a roll of 14
    for (let level = 0; level < 12; level++) {
      p.strengthHits = 30;
      g.gainExperience(Math.max(1, 20 * 2 ** level), 'test');
    }
    expect(p.useGains.strength).toBeGreaterThan(0);
    expect(p.rolled.strength + p.useGains.strength).toBeLessThanOrEqual(16);
  });
});

describe('identification', () => {
  it('names the chosen item with a scroll of identify', () => {
    const g = testGame(9);
    const ring = g.factory.ring('searching');
    const scroll = g.factory.scroll('identify');
    g.prospector.bag.push(ring, scroll);
    g.act({ kind: 'read', item: scroll.uid, target: ring.uid });
    expect(g.known.has('ring:searching')).toBe(true);
    expect(g.known.has('scroll:identify')).toBe(true);
  });
});

describe('obelisks and Wisdom', () => {
  const shares = (wisdom: number): { stat: number; skill: number; knowledge: number } => {
    const g = hall(10, { ...STATS, wisdom });
    g.prospector.pos = { x: 19, y: 2 };
    const counts = { stat: 0, skill: 0, knowledge: 0 };
    const n = 600;
    for (let i = 0; i < n; i++) {
      // Stat gifts would raise Wisdom itself, so hold it still.
      g.prospector.stats.wisdom = wisdom;
      for (const o of g.level.obelisks.values()) o.read = false;
      for (const e of g.act({ kind: 'readObelisk' })) if (e.kind === 'obeliskRead') counts[e.gift]++;
    }
    return { stat: counts.stat / n, skill: counts.skill / n, knowledge: counts.knowledge / n };
  };

  it('gives a stat about 25% of the time at Wisdom 10, and 37.5% at Wisdom 20', () => {
    const ten = shares(10);
    expect(ten.stat).toBeGreaterThan(0.19);
    expect(ten.stat).toBeLessThan(0.31);
    const twenty = shares(20);
    expect(twenty.stat).toBeGreaterThan(0.31);
    expect(twenty.stat).toBeLessThan(0.44);
    expect(twenty.knowledge).toBeLessThan(0.21);
  });
});

describe('waking', () => {
  it('wakes a sleeper within 6 squares by the Sneaking chance: 25% x (100 - 5) / 100 in light armour', () => {
    const g = hall(11);
    g.prospector.pos = { x: 4, y: 1 };
    const m = g.spawn('hill-orc', { x: 8, y: 3 }, g.newGroup());
    let woke = 0;
    const n = 800;
    for (let i = 0; i < n; i++) {
      m.conditions.asleep = Number.POSITIVE_INFINITY;
      m.pos = { x: 8, y: 3 };
      woke += g.act({ kind: 'wait' }).filter((e) => e.kind === 'woke' && e.who === m.id).length;
    }
    expect(woke / n).toBeGreaterThan(0.19);
    expect(woke / n).toBeLessThan(0.29);
  });

  it('wakes sleepers across a room when there is fighting, and not without it', () => {
    const quiet = hall(12);
    quiet.prospector.pos = { x: 2, y: 1 };
    const far = quiet.spawn('hill-orc', { x: 38, y: 3 }, quiet.newGroup());
    far.conditions.asleep = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 40; i++) quiet.act({ kind: 'wait' });
    expect(far.conditions.asleep).toBe(Number.POSITIVE_INFINITY);

    const loud = hall(12);
    loud.prospector.pos = { x: 2, y: 1 };
    const sleeper = loud.spawn('hill-orc', { x: 38, y: 3 }, loud.newGroup());
    sleeper.conditions.asleep = Number.POSITIVE_INFINITY;
    const dummy = loud.spawn('hill-orc', { x: 3, y: 1 }, loud.newGroup());
    loud.prospector.health = loud.prospector.maxHealth = 10000;
    for (let i = 0; i < 40 && sleeper.conditions.asleep > 0; i++) {
      dummy.health = dummy.maxHealth = 1000;
      dummy.conditions.asleep = Number.POSITIVE_INFINITY;
      loud.act({ kind: 'attack', direction: 'east' });
    }
    expect(sleeper.conditions.asleep).toBe(0);
  });
});

describe('snoring', () => {
  it('never comes on the first rest in a row', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const g = testGame(seed, MAP, { noLateArrivals: true });
      g.prospector.health = 1;
      expect(g.restRisk()).toEqual({ percent: 0, word: 'safe' });
      expect(g.act({ kind: 'rest' }).some((e) => e.kind === 'snored')).toBe(false);
    }
  });

  it('rises by 10% a rest in a row, less 1% per 10 Sneaking, and is safe again after 20 turns of anything else', () => {
    const g = testGame(1, MAP, { noLateArrivals: true });
    g.prospector.health = 1;
    g.prospector.maxHealth = 1000;
    g.prospector.skills.sneaking = { ...g.prospector.skills.sneaking, base: 12, learned: 0 };
    g.act({ kind: 'rest' });
    expect(g.restRisk()).toEqual({ percent: 9, word: 'risky' });
    g.act({ kind: 'rest' });
    expect(g.restRisk()).toEqual({ percent: 19, word: 'risky' });
    g.act({ kind: 'rest' });
    expect(g.restRisk()).toEqual({ percent: 29, word: 'risky' });
    g.act({ kind: 'rest' });
    expect(g.restRisk()).toEqual({ percent: 39, word: 'veryRisky' });
    for (let i = 0; i < 19; i++) g.act({ kind: 'wait' });
    expect(g.restRisk().word).toBe('veryRisky');
    g.act({ kind: 'wait' });
    expect(g.restRisk()).toEqual({ percent: 0, word: 'safe' });
  });

  it('comes now and then when resting again and again', () => {
    const g = testGame(9, MAP, { noLateArrivals: true });
    g.prospector.maxHealth = 1000;
    let snores = 0;
    for (let i = 0; i < 20; i++) {
      g.prospector.health = 1;
      snores += g.act({ kind: 'rest' }).filter((e) => e.kind === 'snored').length;
    }
    expect(snores).toBeGreaterThan(0);
  });
});

describe('waiting', () => {
  it('searches, never heals and never snores', () => {
    const g = testGame(1, MAP, { noLateArrivals: true });
    g.prospector.health = 1;
    for (let i = 0; i < 300; i++) expect(g.act({ kind: 'wait' }).some((e) => e.kind === 'snored')).toBe(false);
    expect(g.prospector.health).toBe(1);
  });
});

describe('placing monsters', () => {
  it('never puts a monster on the prospector', () => {
    const g = hall(13);
    for (let i = 0; i < 300; i++) expect(g.randomFreeSquare()).not.toEqual(g.prospector.pos);
  });
});
