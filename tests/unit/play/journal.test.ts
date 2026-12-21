import { describe, expect, it } from 'vitest';
import { intentForKey } from '../../../src/input/gameInput';
import { Noticed, characterSheet, journalItems, journalKeys, monsterManual } from '../../../src/play/journal';
import { consoleButton } from '../../../src/stage0/console';
import { bagButtons, staysOpen } from '../../../src/stage0/itemKeys';
import { testGame } from '../game/helpers';

/** A game with nothing on the level but what the test puts there. */
function quietGame() {
  return testGame(1, undefined, { noLateArrivals: true });
}

describe('the character sheet', () => {
  it('starts with nothing improved', () => {
    const sheet = characterSheet(quietGame());
    expect(sheet.stats.every((s) => s.gained === 0)).toBe(true);
    expect(sheet.skills.every((s) => s.gained === 0)).toBe(true);
    expect(sheet.stats.map((s) => s.name)).toEqual(['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom']);
  });

  it('shows skills and stats improved since the run began', () => {
    const g = quietGame();
    g.prospector.skills.blades.learned += 3;
    g.prospector.stats.wisdom += 1;
    const sheet = characterSheet(g);
    expect(sheet.skills.find((s) => s.name === 'blades')!.gained).toBe(3);
    expect(sheet.stats.find((s) => s.name === 'wisdom')!.gained).toBe(1);
    expect(sheet.skills.find((s) => s.name === 'mining')!.gained).toBe(0);
  });
});

describe('the journal', () => {
  it('lists identified kinds by how they look and what they are, then named ones', () => {
    const g = quietGame();
    g.known.add('potion:healing');
    g.called.set('wand:digging', 'boom');
    const items = journalItems(g);
    // The scroll of identify is known from the start.
    expect(items.map((i) => i.id)).toEqual(['potion:healing', 'scroll:identify', 'wand:digging']);
    expect(items[0]).toMatchObject({ id: 'potion:healing', is: 'potion of healing', known: true });
    expect(items[0]!.appearance).toBe(`${g.appearances.potion.healing} potion`);
    expect(items[2]).toMatchObject({ id: 'wand:digging', is: 'you call it "boom"', known: false });
  });

  it('enters a monster when it is first seen, and teaches how it fights once one is killed', () => {
    const g = quietGame();
    const rat = g.spawn('sewer-rat', { x: 7, y: 3 }, g.newGroup());
    g.updateSight();
    let [entry] = monsterManual(g);
    expect(entry).toMatchObject({ kind: 'sewer-rat', metOn: 1, kills: 0 });
    expect(entry!.lore).toEqual([]);
    g.record.kills.set(rat.kind, 1);
    [entry] = monsterManual(g);
    expect(entry!.lore.length).toBeGreaterThan(1);
  });

  it('enters nothing while the prospector sees things', () => {
    const g = quietGame();
    g.spawn('sewer-rat', { x: 7, y: 3 }, g.newGroup());
    g.prospector.conditions.hallucinating = 5;
    g.updateSight();
    expect(monsterManual(g)).toEqual([]);
  });

  it('does not change the game by noting what is seen', () => {
    const a = quietGame();
    const b = quietGame();
    a.spawn('sewer-rat', { x: 7, y: 3 }, a.newGroup());
    b.spawn('sewer-rat', { x: 7, y: 3 }, b.newGroup());
    a.updateSight();
    expect(a.random.next()).toBe(b.random.next());
  });
});

describe('what is new since the player last looked', () => {
  it('marks new journal entries until the journal is looked at', () => {
    const g = quietGame();
    const noticed = new Noticed();
    // Play looks at the journal at the start, so what is known from the start is not news.
    noticed.look('journal', g);
    expect(noticed.any(g)).toBe(false);
    g.known.add('potion:healing');
    expect(noticed.newInJournal(g)).toEqual(new Set(['potion:healing']));
    expect(noticed.any(g)).toBe(true);
    noticed.look('journal', g);
    expect(noticed.any(g)).toBe(false);
    g.record.met.set('newt', { depth: 1, turn: 2 });
    expect(noticed.newInJournal(g)).toEqual(new Set(['met:newt']));
  });

  it('marks the first kill of a kind as new', () => {
    const g = quietGame();
    const noticed = new Noticed();
    g.record.met.set('newt', { depth: 1, turn: 2 });
    noticed.look('journal', g);
    g.record.kills.set('newt', 1);
    expect(journalKeys(g)).toContain('killed:newt');
    expect(noticed.newInJournal(g)).toEqual(new Set(['killed:newt']));
  });

  it('does not mark a kill of a kind never seen, as it has no entry', () => {
    const g = quietGame();
    const noticed = new Noticed();
    noticed.look('journal', g);
    g.record.kills.set('newt', 1);
    expect(noticed.any(g)).toBe(false);
  });

  it('marks an improvement until the character is looked at', () => {
    const g = quietGame();
    const noticed = new Noticed();
    g.prospector.skills.mining.learned += 2;
    expect(noticed.newInCharacter(g)).toBe(true);
    noticed.look('character', g);
    expect(noticed.newInCharacter(g)).toBe(false);
    g.prospector.skills.mining.learned += 1;
    expect(noticed.newInCharacter(g)).toBe(true);
  });

  it('does not mark a loss as new', () => {
    const g = quietGame();
    const noticed = new Noticed();
    g.prospector.stats.strength += 2;
    noticed.look('character', g);
    g.prospector.stats.strength -= 1;
    expect(noticed.newInCharacter(g)).toBe(false);
  });
});

describe('the bag and the console', () => {
  it('stays open for everything done in the bag, and closes only to aim at the map', () => {
    const g = quietGame();
    const p = g.prospector;
    const worn = p.bag.find((i) => i.uid === p.armour)!;
    expect(bagButtons(worn, g).every(staysOpen)).toBe(true);
    const potion = g.factory.potion('healing');
    p.bag.push(potion);
    const words = Object.fromEntries(bagButtons(potion, g).map((b) => [b.word, staysOpen(b)]));
    expect(words).toEqual({ Drink: true, Throw: false, Drop: true, Name: true });
  });

  it('reports a tap on the status strip, and has no weapon, armour, ring or search keys', () => {
    expect(consoleButton('status')).toEqual({ kind: 'status' });
    for (const gone of ['weapon', 'armour', 'ring', 'wait']) expect(consoleButton(`bar:${gone}`)).toBeNull();
    expect(consoleButton('bar:potion')).toEqual({ kind: 'bar', key: 'potion' });
  });

  it('opens the journal with Shift J', () => {
    expect(intentForKey({ key: 'J', code: 'KeyJ', shiftKey: true, ctrlKey: false, metaKey: false, altKey: false })).toEqual({ kind: 'journal' });
  });
});
