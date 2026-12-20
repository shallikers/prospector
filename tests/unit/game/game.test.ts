import { describe, expect, it } from 'vitest';
import type { Action } from '../../../src/rules/game/action';
import type { GameEvent } from '../../../src/rules/game/events';
import { Game } from '../../../src/rules/game/game';
import { stoneColour } from '../../../src/rules/game/items';
import { Level } from '../../../src/rules/game/level';
import { MAP, STATS, testGame } from './helpers';

const kinds = (events: GameEvent[]): string[] => events.map((e) => e.kind);

describe('starting a run', () => {
  it('starts on the stairs up with the kit: a wielded pick, worn armour, a potion and three rocks', () => {
    const g = testGame();
    const p = g.prospector;
    expect(p.pos).toEqual({ x: 4, y: 2 });
    expect(p.health).toBe(16);
    const kinds = p.bag.map((i) => i.kind);
    expect(kinds).toEqual(['weapon', 'armour', 'potion', 'rock']);
    expect(p.wielded).toBe(p.bag[0]!.uid);
    expect(p.armour).toBe(p.bag[1]!.uid);
    expect(p.bag[3]!.count).toBe(3);
  });

  it('sees the lit room it starts in', () => {
    const g = testGame();
    expect(g.visible.has('8,4')).toBe(true);
    expect(g.level.seen.has('1,1')).toBe(true);
    expect(g.visible.has('13,8')).toBe(false);
  });
});

describe('moving', () => {
  it('steps, and a turn passes', () => {
    const g = testGame();
    const events = g.act({ kind: 'move', direction: 'east' });
    expect(kinds(events)).toContain('moved');
    expect(g.prospector.pos).toEqual({ x: 5, y: 2 });
    expect(g.turn).toBe(1);
  });

  it('bumps a wall without spending a turn', () => {
    const g = testGame();
    g.prospector.pos = { x: 1, y: 1 };
    const events = g.act({ kind: 'move', direction: 'north' });
    expect(events[0]).toMatchObject({ kind: 'blocked', why: 'wall' });
    expect(g.turn).toBe(0);
  });

  it('never moves diagonally into or out of a doorway', () => {
    const g = testGame();
    g.prospector.pos = { x: 9, y: 1 };
    const events = g.act({ kind: 'move', direction: 'southeast' });
    expect(events[0]).toMatchObject({ kind: 'blocked', why: 'doorway' });
    g.prospector.pos = { x: 9, y: 2 };
    g.act({ kind: 'move', direction: 'east' });
    expect(g.prospector.pos).toEqual({ x: 10, y: 2 });
  });

  it('keeps the stairs up from level 1 sealed', () => {
    const g = testGame();
    expect(g.act({ kind: 'climb' })[0]).toMatchObject({ kind: 'blocked', why: 'sealed' });
  });

  it('goes down the stairs to a new deepest level, gaining experience, and back up to the same stairs', () => {
    const g = testGame();
    g.prospector.pos = { x: 13, y: 9 };
    const events = g.act({ kind: 'descend' });
    expect(kinds(events)).toEqual(expect.arrayContaining(['changedLevel', 'newDeepest', 'experience']));
    expect(g.depth).toBe(2);
    expect(g.prospector.experience).toBe(20);
    g.prospector.pos = { ...g.level.arrival };
    g.act({ kind: 'climb' });
    expect(g.depth).toBe(1);
    expect(g.prospector.pos).toEqual({ x: 13, y: 9 });
  });
});

describe('fighting', () => {
  it('attacks a monster by walking into it, and every roll is in the event', () => {
    const g = testGame(3);
    const rat = g.spawn('sewer-rat', { x: 5, y: 2 }, g.newGroup());
    const events = g.act({ kind: 'move', direction: 'east' });
    const attack = events.find((e) => e.kind === 'attacked');
    expect(attack).toBeDefined();
    if (attack?.kind !== 'attacked') return;
    expect(attack.defender).toBe(rat.id);
    expect(attack.exchange.attack.dice.length).toBeGreaterThan(0);
    expect(g.prospector.pos).toEqual({ x: 4, y: 2 });
  });

  it('kills a monster in time and earns its experience', () => {
    const g = testGame(4);
    const rat = g.spawn('sewer-rat', { x: 5, y: 2 }, g.newGroup());
    for (let i = 0; i < 40 && rat.alive && !g.ending; i++) g.act({ kind: 'move', direction: 'east' });
    expect(rat.alive).toBe(false);
    expect(g.record.kills.get('sewer-rat')).toBe(1);
    expect(g.prospector.experience).toBeGreaterThan(0);
  });

  it('lets an awake monster next to the prospector attack', () => {
    const g = testGame(5);
    const jackal = g.spawn('jackal', { x: 5, y: 2 }, g.newGroup(), true);
    g.updateSight();
    const events = g.act({ kind: 'wait' });
    expect(events.some((e) => e.kind === 'attacked' && e.attacker === jackal.id)).toBe(true);
  });

  it('sends an awake monster after the prospector across the room', () => {
    const g = testGame(6);
    const orc = g.spawn('hill-orc', { x: 8, y: 1 }, g.newGroup(), true);
    g.updateSight();
    const start = Math.max(Math.abs(orc.pos.x - 4), Math.abs(orc.pos.y - 2));
    g.act({ kind: 'wait' });
    g.act({ kind: 'wait' });
    expect(Math.max(Math.abs(orc.pos.x - 4), Math.abs(orc.pos.y - 2))).toBeLessThan(start);
  });
});

describe('items', () => {
  it('picks things up into the next letter, and stacks rocks', () => {
    const g = testGame();
    g.level.addItem(g.prospector.pos, g.factory.rock(2));
    const events = g.act({ kind: 'pickUp' });
    expect(events.find((e) => e.kind === 'pickedUp')).toMatchObject({ letter: 'd' });
    expect(g.prospector.bag.find((i) => i.kind === 'rock')?.count).toBe(5);
  });

  it('autopickup takes everything but what the prospector dropped; thrown things are not dropped', () => {
    const g = testGame(1, MAP, { noKit: true, noLateArrivals: true });
    const scroll = g.factory.scroll('light');
    g.prospector.bag.push(scroll, g.factory.rock(2));
    g.act({ kind: 'drop', item: scroll.uid });
    expect(g.level.itemsAt(g.prospector.pos)[0]!.dropped).toBe(true);
    const gem = g.factory.gem('ruby');
    g.level.addItem(g.prospector.pos, gem);
    // Autopickup is part of the step, so no time passes.
    const turn = g.turn;
    g.act({ kind: 'pickUp', auto: true });
    expect(g.turn).toBe(turn);
    expect(g.prospector.bag.some((i) => i.uid === gem.uid)).toBe(true);
    expect(g.level.itemsAt(g.prospector.pos).map((i) => i.uid)).toEqual([scroll.uid]);
    // Picked up by hand, it is the prospector's again, and no longer counts as dropped.
    g.act({ kind: 'pickUp' });
    expect(scroll.dropped).toBe(false);
    // A pick up by hand does take time.
    expect(g.turn).toBeGreaterThan(turn);
    // A rock dropped and picked up again, then thrown, lands as an ordinary thing for autopickup to collect.
    const rock = g.prospector.bag.find((i) => i.kind === 'rock')!;
    g.act({ kind: 'drop', item: rock.uid });
    expect(rock.dropped).toBe(true);
    g.act({ kind: 'pickUp', item: rock.uid });
    expect(rock.dropped).toBe(false);
    g.act({ kind: 'throw', item: rock.uid, direction: 'east' });
    const landed = [...g.level.items.values()].flat().find((i) => i.kind === 'rock');
    expect(landed).toBeDefined();
    expect(landed!.dropped).toBeFalsy();
  });

  it('refuses when the bag is full', () => {
    const g = testGame(1, MAP, { noKit: true, noLateArrivals: true });
    for (let i = 0; i < 30; i++) g.prospector.bag.push(g.factory.wand('light'));
    g.level.addItem(g.prospector.pos, g.factory.scroll('light'));
    expect(kinds(g.act({ kind: 'pickUp' }))).toContain('blocked');
    expect(g.prospector.bag).toHaveLength(30);
  });

  it('keeps an item marked as dropped when a full bag refuses it', () => {
    const g = testGame(1, MAP, { noKit: true, noLateArrivals: true });
    for (let i = 0; i < 30; i++) g.prospector.bag.push(g.factory.wand('light'));
    const scroll = g.factory.scroll('light');
    scroll.dropped = true;
    g.level.addItem(g.prospector.pos, scroll);
    g.act({ kind: 'pickUp' });
    expect(g.level.itemsAt(g.prospector.pos)).toContain(scroll);
    expect(scroll.dropped).toBe(true);
  });

  it('keeps an unknown gem and glass of one colour in two slots, and stacks each with its own kind', () => {
    const g = testGame(1, MAP, { noKit: true });
    const gem = g.factory.gem('garnet');
    const colour = stoneColour(gem);
    g.level.addItem(g.prospector.pos, gem);
    g.level.addItem(g.prospector.pos, g.factory.glass(colour));
    g.level.addItem(g.prospector.pos, g.factory.gem('garnet'));
    g.act({ kind: 'pickUp' });
    expect(g.prospector.bag.map((i) => [i.kind, i.count])).toEqual([
      ['gem', 2],
      ['glass', 1],
    ]);
  });

  it('sorts stones for certain with a touchstone in the bag', () => {
    const g = testGame();
    g.prospector.bag.push(g.factory.touchstone());
    g.level.addItem(g.prospector.pos, g.factory.glass('red'));
    const events = g.act({ kind: 'pickUp' });
    expect(events.find((e) => e.kind === 'gemSorted')).toMatchObject({ real: false, how: 'touchstone' });
  });

  it('names stones already carried when the touchstone is found', () => {
    const g = testGame();
    g.prospector.bag.push(g.factory.gem('garnet'));
    g.level.addItem(g.prospector.pos, g.factory.touchstone());
    const events = g.act({ kind: 'pickUp' });
    expect(events.some((e) => e.kind === 'gemSorted' && e.real)).toBe(true);
    expect(g.known.has('gem:garnet')).toBe(true);
  });

  it('shows unknown potions by their look, and learns them by drinking', () => {
    const g = testGame();
    const potion = g.factory.potion('healing');
    g.prospector.bag.push(potion);
    expect(g.name(potion).shown).toMatch(/potion$/);
    expect(g.name(potion).shown).not.toContain('healing');
    const events = g.act({ kind: 'drink', item: potion.uid });
    expect(events.some((e) => e.kind === 'identified')).toBe(true);
    expect(g.known.has('potion:healing')).toBe(true);
  });

  it('keeps a cursed weapon in the hand', () => {
    const g = testGame();
    const cursed = g.factory.weapon('axe', 1, { enchantment: -2 });
    g.prospector.bag.push(cursed);
    g.act({ kind: 'wield', item: cursed.uid });
    expect(g.prospector.wielded).toBe(cursed.uid);
    expect(kinds(g.act({ kind: 'wield', item: g.prospector.bag[0]!.uid }))).toContain('cursedStuck');
  });

  it('lifts a curse with remove curse, leaving the enchantment as it was', () => {
    const g = testGame();
    const cursed = g.factory.weapon('axe', 1, { enchantment: -2 });
    const scroll = g.factory.scroll('removeCurse');
    g.prospector.bag.push(cursed, scroll);
    g.act({ kind: 'wield', item: cursed.uid });
    g.act({ kind: 'read', item: scroll.uid });
    expect(cursed.enchantment).toBe(-2);
    expect(cursed.cursed).toBe(false);
    g.act({ kind: 'wield', item: g.prospector.bag[0]!.uid });
    expect(g.prospector.wielded).toBe(g.prospector.bag[0]!.uid);
  });

  it('takes 5 turns to take off armour', () => {
    const g = testGame();
    g.act({ kind: 'takeOff', item: g.prospector.armour! });
    expect(g.turn).toBe(5);
    expect(g.prospector.armour).toBeNull();
  });

  it('will not hold a shield with a two-handed weapon', () => {
    const g = testGame();
    const sword = g.factory.weapon('twoHandedSword', 1, { enchantment: 0 });
    const shield = g.factory.shield('light', { enchantment: 0 });
    g.prospector.bag.push(sword, shield);
    g.act({ kind: 'wield', item: sword.uid });
    expect(g.act({ kind: 'wear', item: shield.uid })[0]).toMatchObject({ kind: 'blocked', why: 'twoHanded' });
  });
});

describe('features', () => {
  it('reads an obelisk once, for a gift and 20 experience', () => {
    const g = testGame();
    g.prospector.pos = { x: 8, y: 3 };
    const events = g.act({ kind: 'readObelisk' });
    expect(kinds(events)).toContain('obeliskRead');
    expect(g.prospector.experience).toBe(20);
    expect(g.act({ kind: 'readObelisk' })[0]).toMatchObject({ kind: 'blocked', why: 'alreadyRead' });
  });

  it('drinks from a well until it is dry', () => {
    const g = testGame();
    g.prospector.pos = { x: 5, y: 3 };
    g.prospector.health = 2;
    for (let i = 0; i < 3; i++) expect(kinds(g.act({ kind: 'drinkWell' }))).toContain('wellDrunk');
    expect(g.act({ kind: 'drinkWell' })[0]).toMatchObject({ kind: 'blocked', why: 'dry' });
  });

  it('digs through a wall with the pick', () => {
    const g = testGame();
    g.prospector.pos = { x: 1, y: 2 };
    const events = g.act({ kind: 'dig', direction: 'west' });
    expect(kinds(events)).toContain('dug');
    expect(g.level.square({ x: 0, y: 2 })).toBe('door');
  });
});

describe('resting', () => {
  it('takes 10 turns and heals Constitution as a percentage of maximum health', () => {
    const g = testGame(1, MAP, { noLateArrivals: true });
    g.prospector.health = 1;
    const turn = g.turn;
    const events = g.act({ kind: 'rest' });
    // Constitution 10 heals 10% of 16.
    expect(events.find((e) => e.kind === 'rested')).toEqual({ kind: 'rested', turns: 10, healed: 1.6, ended: 'done' });
    expect(g.prospector.health).toBe(2.6);
    expect(g.turn - turn).toBe(10);
  });

  it('heals only up to half health, then refuses', () => {
    const g = testGame(1, MAP, { noLateArrivals: true });
    g.prospector.health = 1;
    for (let i = 0; i < 20; i++) g.act({ kind: 'rest' });
    expect(g.prospector.health).toBe(8);
    expect(g.act({ kind: 'rest' })).toEqual([{ kind: 'blocked', why: 'notHurt' }]);
  });

  it('refuses with a monster in view, and stops early when one comes into view', () => {
    const g = testGame(3, MAP, { noLateArrivals: true });
    g.prospector.health = 1;
    const near = g.spawn('jackal', { x: 6, y: 3 }, g.newGroup());
    near.conditions.asleep = Number.POSITIVE_INFINITY;
    g.updateSight();
    expect(g.act({ kind: 'rest' })).toEqual([{ kind: 'blocked', why: 'monsterInView' }]);
    near.alive = false;
    g.level.monsters.splice(g.level.monsters.indexOf(near), 1);

    const coming = g.spawn('jackal', { x: 14, y: 6 }, g.newGroup(), true);
    coming.noticed = true;
    coming.lastSeen = { ...g.prospector.pos };
    g.updateSight();
    expect(g.sees(coming)).toBe(false);
    const rested = g.act({ kind: 'rest' }).find((e) => e.kind === 'rested');
    expect(rested).toMatchObject({ ended: 'monster' });
    expect(rested?.kind === 'rested' && rested.turns).toBeLessThan(10);
  });
});

describe('the end of a run', () => {
  it('scores 1,000 a level and the full value of real gems, not glass', () => {
    const g = testGame();
    g.prospector.bag.push(g.factory.gem('garnet', 2), g.factory.glass('red', 3));
    expect(g.score(false)).toMatchObject({ depthPoints: 1000, gems: 1400, amulet: 0, total: 2400 });
  });

  it('wins by stepping onto the portal with the amulet once it is awake', () => {
    const temple = ['-----', '|._O|', '-----'];
    const g = new Game({ seed: 1, stats: { ...STATS }, makeLevel: (d) => Level.parse(d, temple) });
    g.prospector.pos = { x: 2, y: 1 };
    g.level.addItem({ x: 2, y: 1 }, g.factory.amulet());
    g.act({ kind: 'pickUp' });
    expect(g.amuletTaken).toBe(true);
    const events = g.act({ kind: 'move', direction: 'east' });
    expect(events.find((e) => e.kind === 'ended')).toMatchObject({ how: 'won' });
    expect(g.ending?.score.amulet).toBe(50000);
  });

  it('ends the run at 0 health, naming the cause and the level', () => {
    const g = testGame(11);
    g.prospector.health = 0.1;
    g.spawn('jackal', { x: 5, y: 2 }, g.newGroup(), true);
    g.updateSight();
    for (let i = 0; i < 50 && !g.ending; i++) g.act({ kind: 'wait' });
    expect(g.ending?.how).toBe('died');
    expect(g.ending?.cause).toMatch(/killed by .* on level 1/);
  });
});

describe('late arrivals', () => {
  it('bring awake monsters, out of sight, now and then', () => {
    const g = testGame(12);
    let arrivals = 0;
    for (let i = 0; i < 400 && !g.ending; i++) {
      for (const e of g.act({ kind: 'wait' })) {
        if (e.kind === 'appeared' && e.why === 'arrived') {
          arrivals++;
          expect(g.lineOfSight.has(`${e.at.x},${e.at.y}`)).toBe(false);
        }
      }
    }
    expect(arrivals).toBeGreaterThan(0);
  });
});

describe('replays', () => {
  const plan: Action[] = [
    { kind: 'move', direction: 'east' },
    { kind: 'move', direction: 'east' },
    { kind: 'rest' },
    { kind: 'move', direction: 'south' },
    { kind: 'wait' },
    { kind: 'move', direction: 'west' },
  ];

  it('gives exactly the same events for the same seed and actions', () => {
    const run = (): string => {
      const g = testGame(42);
      g.spawn('jackal', { x: 8, y: 3 }, g.newGroup(), true);
      return JSON.stringify(plan.map((a) => g.act(a)));
    };
    expect(run()).toBe(run());
  });
});
