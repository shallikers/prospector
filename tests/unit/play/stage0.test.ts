import { describe, expect, it } from 'vitest';
import { intentForKey } from '../../../src/input/gameInput';
import { commandText, parseCommand } from '../../../src/play/commands';
import { toneOf } from '../../../src/play/messages';
import { aimAt, firstStep, knownWalkable } from '../../../src/play/paths';
import { describeSquare } from '../../../src/play/screen';
import { PlaySession } from '../../../src/play/session';
import type { Action } from '../../../src/rules/game/action';
import { key } from '../../../src/rules/grid';
import { RECORDINGS } from '../../../src/stage0/attract';
import { colourOfWords, monsterColour, remembered, shade } from '../../../src/stage0/colours';
import { ItemKeys, bagButtons, countFor, itemsFor, useFor } from '../../../src/stage0/itemKeys';
import { lettersPath } from '../../../src/stage0/letters';
import { headline } from '../../../src/stage0/screens';
import { type KeyValue, Store, parseSeed } from '../../../src/stage0/store';
import { follow, keepInView } from '../../../src/stage0/tileView';
import { hereAction, hereStep } from '../../../src/stage0/here';
import monsters from '../../../src/data/monsters.json';
import tiles from '../../../src/data/tiles.json';
import { ITEMS, type WeaponId } from '../../../src/rules/game/data';
import { MAP, testGame } from '../game/helpers';

const SWORD: WeaponId = 'shortSword';
const SLING: WeaponId = 'sling';

/** A keyboard event as the input layer reads it. */
function press(k: string, extra: { code?: string; shiftKey?: boolean; ctrlKey?: boolean } = {}) {
  return { key: k, code: extra.code ?? '', shiftKey: extra.shiftKey ?? false, ctrlKey: extra.ctrlKey ?? false, metaKey: false, altKey: false };
}

describe('keys', () => {
  it('moves with the arrows, the number pad and the letters around s', () => {
    expect(intentForKey(press('ArrowUp'))).toEqual({ kind: 'move', direction: 'north', run: false });
    expect(intentForKey(press('7', { code: 'Numpad7' }))).toEqual({ kind: 'move', direction: 'northwest', run: false });
    expect(intentForKey(press('q'))).toEqual({ kind: 'move', direction: 'northwest', run: false });
    expect(intentForKey(press('c'))).toEqual({ kind: 'move', direction: 'southeast', run: false });
  });

  it('runs with Shift', () => {
    expect(intentForKey(press('A', { shiftKey: true }))).toEqual({ kind: 'move', direction: 'west', run: true });
    expect(intentForKey(press('ArrowRight', { shiftKey: true }))).toEqual({ kind: 'move', direction: 'east', run: true });
  });

  it('keeps the Shift letters for their own commands', () => {
    expect(intentForKey(press('D', { shiftKey: true }))).toEqual({ kind: 'drop' });
    expect(intentForKey(press('W', { shiftKey: true }))).toEqual({ kind: 'wieldWear' });
    expect(intentForKey(press('C', { shiftKey: true }))).toEqual({ kind: 'name' });
    expect(intentForKey(press('K', { shiftKey: true }))).toEqual({ kind: 'skills' });
  });

  it('has the rest of the keyboard table', () => {
    expect(intentForKey(press(' '))).toEqual({ kind: 'wait' });
    expect(intentForKey(press('s'))).toEqual({ kind: 'wait' });
    expect(intentForKey(press('5', { code: 'Numpad5' }))).toEqual({ kind: 'wait' });
    expect(intentForKey(press('h'))).toEqual({ kind: 'rest' });
    expect(intentForKey(press(','))).toEqual({ kind: 'pickUp' });
    expect(intentForKey(press('>'))).toEqual({ kind: 'down' });
    expect(intentForKey(press(';'))).toEqual({ kind: 'look' });
    expect(intentForKey(press('p', { ctrlKey: true }))).toEqual({ kind: 'history' });
    expect(intentForKey(press('r', { ctrlKey: true }))).toBeNull();
    expect(intentForKey(press('m'))).toBeNull();
  });
});

describe('command text', () => {
  it('gives back each action from its text, so browser runs replay in the text interface', () => {
    const g = testGame();
    const [pick, armour, potion] = g.prospector.bag;
    g.level.addItem(g.prospector.pos, g.factory.rock(2));
    const actions: Action[] = [
      { kind: 'move', direction: 'northeast' },
      { kind: 'attack', direction: 'south' },
      { kind: 'wait' },
      { kind: 'rest' },
      { kind: 'pickUp' },
      { kind: 'pickUp', auto: true },
      { kind: 'pickUp', item: g.level.itemsAt(g.prospector.pos)[0]!.uid },
      { kind: 'drop', item: potion!.uid },
      { kind: 'drop', item: potion!.uid, count: 1 },
      { kind: 'wield', item: pick!.uid },
      { kind: 'wield', item: null },
      { kind: 'wear', item: armour!.uid },
      { kind: 'takeOff', item: armour!.uid },
      { kind: 'drink', item: potion!.uid },
      { kind: 'read', item: potion!.uid, target: pick!.uid },
      { kind: 'zap', item: potion!.uid, aim: 'down' },
      { kind: 'throw', item: potion!.uid, direction: 'west' },
      { kind: 'fire', direction: 'east' },
      { kind: 'fire', direction: 'east', item: potion!.uid },
      { kind: 'descend' },
      { kind: 'climb' },
      { kind: 'readObelisk' },
      { kind: 'drinkWell' },
      { kind: 'dig', direction: 'north' },
      { kind: 'call', item: potion!.uid, name: 'fizzy one' },
    ];
    for (const action of actions) {
      const parsed = parseCommand(commandText(action, g), g);
      expect(parsed.ok && parsed.command.kind === 'act' ? parsed.command.action : parsed).toEqual(action);
    }
  });

  it('logs a browser action as its text command, and the run replays', () => {
    const s = new PlaySession(5, 'player');
    s.act({ kind: 'move', direction: 'east' });
    s.act({ kind: 'wait' });
    const log = s.toLog();
    expect(log.entries.map((e) => e.command)).toEqual(['move east', 'search']);
    expect(() => PlaySession.replay(log)).not.toThrow();
  });
});

describe('paths', () => {
  it('aims at the nearest of the eight directions', () => {
    const from = { x: 5, y: 5 };
    expect(aimAt(from, { x: 9, y: 5 })).toBe('east');
    expect(aimAt(from, { x: 5, y: 1 })).toBe('north');
    expect(aimAt(from, { x: 8, y: 8 })).toBe('southeast');
    expect(aimAt(from, { x: 9, y: 6 })).toBe('east');
    expect(aimAt(from, from)).toBeNull();
  });

  it('walks only on squares the prospector has seen', () => {
    const g = testGame();
    // The dark room below has not been seen from the lit room.
    expect(knownWalkable(g, { x: 12, y: 8 })).toBe(false);
    expect(firstStep(g, new Set([key({ x: 12, y: 8 })]))).toBeNull();
    expect(firstStep(g, new Set([key({ x: 8, y: 1 })]))).not.toBeNull();
  });
});

describe('tones', () => {
  it('colours good news, bad news and finds', () => {
    expect(toneOf({ kind: 'levelledUp', level: 2 } as never)).toBe('good');
    expect(toneOf({ kind: 'trapFound' } as never)).toBe('found');
    expect(toneOf({ kind: 'damaged', who: 'prospector', amount: 2, by: 'a jackal', health: 5 } as never)).toBe('bad');
  });
});

describe('hover', () => {
  it('describes a square without learning anything, as a hover must take no time', () => {
    const g = testGame();
    const jackal = g.spawn('jackal', { x: 7, y: 3 }, g.newGroup());
    g.updateSight();
    const before = JSON.stringify(jackal);
    const text = describeSquare(g, { x: 7, y: 3 });
    expect(text).toContain('jackal');
    expect(text).not.toContain('health');
    expect(JSON.stringify(jackal)).toBe(before);
    expect(describeSquare(g, { x: 12, y: 8 })).toBe('');
  });
});

describe('colours', () => {
  it('gives every monster a colour', () => {
    const ids = Object.keys((monsters as { monsters: Record<string, unknown> }).monsters);
    for (const id of ids) expect(tiles.monsters, id).toHaveProperty(id);
    expect(monsterColour('no such monster')).toBe(tiles.monsterDefault);
  });

  it('reads an item colour from its words, the last colour word winning', () => {
    expect(colourOfWords('fizzy blue')).toBe(tiles.colourWords.blue);
    expect(colourOfWords('blue and red')).toBe(tiles.colourWords.red);
    expect(colourOfWords('plain', '#123456')).toBe('#123456');
  });

  it('gives items a dark halo, its colour and size from the data file', () => {
    expect(tiles.marks.itemHalo).toMatch(/^#[0-9a-f]{6}$/i);
    expect(tiles.marks.itemHaloSize).toBeGreaterThan(0);
    expect(tiles.marks.itemHaloSize).toBeLessThan(0.5);
  });

  it('dims remembered squares to grey', () => {
    const r = remembered('#ff0000');
    const [red, green] = [parseInt(r.slice(1, 3), 16), parseInt(r.slice(3, 5), 16)];
    expect(red).toBeLessThan(120);
    expect(Math.abs(red - green)).toBeLessThan(30);
    expect(shade('#808080', 1)).toBe('#ffffff');
    expect(shade('#808080', -1)).toBe('#000000');
  });
});

describe('letters', () => {
  it('draws known letters and leaves gaps for the rest', () => {
    const one = lettersPath('A');
    expect(one.width).toBe(1);
    expect(one.d).toMatch(/^M/);
    expect(lettersPath('A B').width).toBeCloseTo(1.28 * 2 + 1);
    expect(lettersPath('!').d).toBe('');
    expect(headline('killed by a hill orc on level 7')).toBe('KILLED BY A HILL ORC');
    expect(headline("bitten by a rat's fleas")).toBe('BITTEN BY A RATS FLEAS');
  });
});

describe('score', () => {
  it('jumps by a gem\'s true value as soon as it is picked up, known or not: a clue for sharp players', () => {
    const g = testGame(1, MAP, { noKit: true });
    const base = g.score(false).total;
    const ruby = g.factory.gem('ruby');
    g.prospector.bag.push(ruby);
    expect(g.isKnown(ruby)).toBe(false);
    expect(g.score(false).total - base).toBe(ITEMS.gems.ruby.value);
    // Glass is worth nothing, so the score does not move.
    g.prospector.bag.push(g.factory.glass('red'));
    expect(g.score(false).total - base).toBe(ITEMS.gems.ruby.value);
  });
});

describe('view', () => {
  it('follows the prospector but stops at the level edge, and centres a small level', () => {
    expect(follow(40, 20, 80)).toBeCloseTo(30.5);
    expect(follow(2, 20, 80)).toBe(0);
    expect(follow(79, 20, 80)).toBe(60);
    expect(follow(5, 30, 20)).toBe(-5);
  });
});

describe('middle key', () => {
  it('does what suits the square: pick up first, then the stairs, then an unread obelisk seen next door, else search', () => {
    const g = testGame(1, MAP, { noKit: true });
    // The game starts on the stairs up, which are sealed on level 1, so the key searches.
    expect(hereAction(g).kind).toBe('search');
    g.level.addItem(g.prospector.pos, g.factory.gem('ruby'));
    expect(hereAction(g).kind).toBe('pickUp');
    expect(hereStep(hereAction(g))).toBeNull();
    // Next to the obelisk at 8 4.
    g.prospector.pos = { x: 8, y: 3 };
    g.level.seen.delete(key({ x: 8, y: 4 }));
    expect(hereAction(g).kind).toBe('search');
    g.level.seen.add(key({ x: 8, y: 4 }));
    expect(hereAction(g)).toMatchObject({ kind: 'readObelisk', icon: 'obelisk' });
    g.act(hereStep(hereAction(g))!);
    expect(hereAction(g)).toMatchObject({ kind: 'search', icon: 'wait', label: 'Search' });
    g.prospector.pos = { x: 13, y: 9 };
    expect(hereAction(g)).toMatchObject({ kind: 'descend', icon: 'stairsDown' });
    // On level 2 the stairs up can be climbed.
    g.act(hereStep(hereAction(g))!);
    expect(g.depth).toBe(2);
    expect(hereAction(g)).toMatchObject({ kind: 'climb', icon: 'stairsUp' });
    expect(hereStep(hereAction(g))).toEqual({ kind: 'climb' });
  });

  it('is pressed with Enter on the keyboard', () => {
    expect(intentForKey(press('Enter'))).toEqual({ kind: 'confirm' });
  });
});

describe('look cursor', () => {
  it('moves the view only when the cursor nears an edge', () => {
    // A view 20 squares wide starting at 10, with 2 squares kept at each edge.
    expect(keepInView(10, 15, 20)).toBe(10);
    expect(keepInView(10, 11, 20)).toBe(9);
    expect(keepInView(10, 28, 20)).toBe(11);
    expect(keepInView(10, 40, 20)).toBe(23);
  });
});

describe('the scroll of identify', () => {
  it('is known from the start, so reading one asks which item to identify', () => {
    const g = testGame();
    const scroll = g.factory.scroll('identify');
    const potion = g.factory.potion('speed');
    g.prospector.bag.push(scroll, potion);
    expect(g.isKnown(scroll)).toBe(true);
    const use = useFor('scroll', scroll, g);
    expect(use.kind).toBe('pick');
    expect(use.kind === 'pick' && use.choices.map((i) => i.uid)).toContain(potion.uid);
  });

  it('is never forgotten by a scroll of amnesia', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = testGame(seed);
      g.known.add('potion:healing');
      const amnesia = g.factory.scroll('amnesia');
      g.prospector.bag.push(amnesia);
      g.act({ kind: 'read', item: amnesia.uid });
      expect(g.known.has('scroll:identify'), `seed ${seed}`).toBe(true);
    }
  });
});

describe('item keys', () => {
  it('shows the first found, then the one used last', () => {
    const g = testGame();
    const a = g.factory.potion('healing');
    const b = g.factory.potion('strength', 2);
    g.prospector.bag.push(a, b);
    const keys = new ItemKeys();
    expect(keys.shown('potion', g)!.uid).toBe(g.prospector.bag.find((i) => i.kind === 'potion')!.uid);
    keys.remember('potion', b.uid);
    expect(keys.shown('potion', g)).toBe(b);
    expect(countFor('potion', g)).toBe(itemsFor('potion', g).reduce((n, i) => n + i.count, 0));
    expect(useFor('potion', b, g)).toEqual({ kind: 'now', action: { kind: 'drink', item: b.uid } });
  });

  it('greys a key that holds nothing', () => {
    const g = testGame(1, MAP, { noKit: true });
    expect(new ItemKeys().shown('wand', g)).toBeUndefined();
    expect(itemsFor('fire', g)).toEqual([]);
  });

  it('wields, puts away, and takes off what is worn', () => {
    const g = testGame();
    const p = g.prospector;
    const pick = p.bag.find((i) => i.uid === p.wielded)!;
    const sword = g.factory.weapon(SWORD, 1);
    p.bag.push(sword);
    expect(useFor('weapon', sword, g)).toEqual({ kind: 'now', action: { kind: 'wield', item: sword.uid } });
    expect(useFor('weapon', pick, g)).toEqual({ kind: 'now', action: { kind: 'wield', item: null } });
    const worn = p.bag.find((i) => i.uid === p.armour)!;
    expect(useFor('armour', worn, g)).toEqual({ kind: 'now', action: { kind: 'takeOff', item: worn.uid } });
  });

  it('asks for a target to throw or zap, and for an item to identify', () => {
    const g = testGame();
    const wand = g.factory.wand('striking');
    const scroll = g.factory.scroll('identify');
    g.prospector.bag.push(wand, scroll);
    const zap = useFor('wand', wand, g);
    expect(zap.kind === 'aim' && zap.down).toBe(true);
    expect(zap.kind === 'aim' && zap.make('down')).toEqual({ kind: 'zap', item: wand.uid, aim: 'down' });
    // An unknown scroll is just read; identify, known from the start, asks what to learn.
    const unknown = g.factory.scroll('light');
    g.prospector.bag.push(unknown);
    expect(useFor('scroll', unknown, g).kind).toBe('now');
    const read = useFor('scroll', scroll, g);
    expect(read.kind).toBe('pick');
    if (read.kind === 'pick') expect(read.choices.some((i) => i.uid === wand.uid)).toBe(true);
  });

  it('fires only what the wielded launcher takes', () => {
    const g = testGame();
    const p = g.prospector;
    const sling = g.factory.weapon(SLING, 1);
    const shot = g.factory.ammo('shot', 5);
    const arrows = g.factory.ammo('arrow', 5);
    p.bag.push(sling, shot, arrows);
    expect(itemsFor('fire', g)).toEqual([]);
    p.wielded = sling.uid;
    expect(itemsFor('fire', g)).toContain(shot);
    expect(itemsFor('fire', g)).not.toContain(arrows);
    expect(bagButtons(shot, g).map((b) => b.word)).toContain('Fire');
    expect(bagButtons(arrows, g).map((b) => b.word)).not.toContain('Fire');
  });

  it('offers only what makes sense in the bag', () => {
    const g = testGame();
    const p = g.prospector;
    const worn = p.bag.find((i) => i.uid === p.armour)!;
    expect(bagButtons(worn, g).map((b) => b.word)).toEqual(['Take off']);
    const potion = g.factory.potion('healing');
    p.bag.push(potion);
    expect(bagButtons(potion, g).map((b) => b.word)).toEqual(['Drink', 'Throw', 'Drop', 'Name']);
  });
});

describe('store', () => {
  function memory(): KeyValue {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
  }

  it('keeps the ten best scores, best first', () => {
    const store = new Store(memory());
    for (let i = 1; i <= 12; i++) store.addScore({ score: i * 100, depth: 1, how: 'died', cause: 'x', seed: i, turn: 1, date: '2026-12-20' });
    const scores = store.highScores();
    expect(scores).toHaveLength(10);
    expect(scores[0]!.score).toBe(1200);
    expect(store.addScore({ score: 50, depth: 1, how: 'died', cause: 'x', seed: 0, turn: 1, date: '' })).toBe(0);
    expect(store.addScore({ score: 5000, depth: 1, how: 'died', cause: 'x', seed: 0, turn: 1, date: '' })).toBe(1);
  });

  it('keeps the run in progress as its commands, and forgets it when it ends', () => {
    const store = new Store(memory());
    expect(store.savedRun()).toBeNull();
    store.startRun(42);
    store.addCommand('move east');
    store.addCommand('search');
    expect(store.savedRun()).toEqual({ seed: 42, commands: ['move east', 'search'] });
    store.endRun();
    expect(store.savedRun()).toBeNull();
  });

  it('turns autopickup and vibration on and shows monster pictures on the classic map by default, and keeps each choice', () => {
    const store = new Store(memory());
    expect(store.options()).toEqual({ walkSpeed: 'normal', autopickup: true, vibrate: true, monsters: 'pictures', map: 'classic' });
    store.setOptions({ walkSpeed: 'fast', autopickup: false, vibrate: false, monsters: 'letters', map: '3d' });
    expect(store.options()).toEqual({ walkSpeed: 'fast', autopickup: false, vibrate: false, monsters: 'letters', map: '3d' });
  });

  it('still plays with no storage', () => {
    const store = new Store(null);
    store.startRun(1);
    store.addCommand('search');
    expect(store.savedRun()).toBeNull();
    expect(store.options().walkSpeed).toBe('normal');
  });

  it('takes only whole-number seeds', () => {
    expect(parseSeed(' 4127 ')).toBe(4127);
    expect(parseSeed('4294967295')).toBe(4294967295);
    expect(parseSeed('4294967296')).toBeNull();
    expect(parseSeed('12a')).toBeNull();
    expect(parseSeed('')).toBeNull();
  });
});

describe('attract recordings', () => {
  it('still play: every command is understood by this build', () => {
    expect(RECORDINGS.length).toBeGreaterThan(0);
    for (const r of RECORDINGS) {
      const s = new PlaySession(r.seed, r.player);
      for (const line of r.commands.split('\n')) expect(s.run(line).ok, `${r.player} seed ${r.seed}: ${line}`).toBe(true);
      // The label shows how the run ends, so the replay must still end that way.
      expect(s.game.ending?.cause, `${r.player} seed ${r.seed}`).toBe(r.cause);
    }
  });
});

describe('gear pictures', () => {
  it('has its own picture for every weapon, piece of ammunition, armour and shield', async () => {
    const { GEAR } = await import('../../../src/stage0/gear');
    const weapons = (await import('../../../src/data/weapons.json')).default as { weapons: Record<string, unknown>; ammunition: Record<string, unknown> };
    const armour = (await import('../../../src/data/armour.json')).default as { armour: Record<string, unknown>; shields: Record<string, unknown> };
    const want = [
      ...Object.keys(weapons.weapons).map((t) => `weapon:${t}`),
      ...Object.keys(weapons.ammunition).map((t) => `ammo:${t}`),
      ...Object.keys(armour.armour).map((t) => `armour:${t}`),
      ...Object.keys(armour.shields).map((t) => `shield:${t}`),
    ];
    for (const name of want) expect(GEAR[name], name).toBeDefined();
  });
});
