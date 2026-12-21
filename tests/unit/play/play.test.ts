import { describe, expect, it } from 'vitest';
import { playBot } from '../../../src/play/bots';
import { parseCommand, parseDirection } from '../../../src/play/commands';
import { letterMap, squareLetter } from '../../../src/play/letterMap';
import { MessageWriter, rollText } from '../../../src/play/messages';
import { inventory, lookAt, statusLine, underfoot } from '../../../src/play/screen';
import { PlaySession, type RunLog, readRunLog, writeRunLog } from '../../../src/play/session';
import { Level } from '../../../src/rules/game/level';
import { MAP, testGame } from '../game/helpers';

describe('commands', () => {
  it('reads directions in full, with a dash, or short', () => {
    expect(parseDirection('north')).toBe('north');
    expect(parseDirection('North-East')).toBe('northeast');
    expect(parseDirection('sw')).toBe('southwest');
    expect(parseDirection('up')).toBeNull();
  });

  it('turns action names into the same actions the keyboard sends', () => {
    const g = testGame();
    const act = (line: string): unknown => {
      const parsed = parseCommand(line, g);
      return parsed.ok && parsed.command.kind === 'act' ? parsed.command.action : parsed;
    };
    expect(act('move north')).toEqual({ kind: 'move', direction: 'north' });
    expect(act('e')).toEqual({ kind: 'move', direction: 'east' });
    expect(act('attack sw')).toEqual({ kind: 'attack', direction: 'southwest' });
    expect(act('search')).toEqual({ kind: 'wait' });
    expect(act('rest')).toEqual({ kind: 'rest' });
    expect(act('read obelisk')).toEqual({ kind: 'readObelisk' });
    expect(act('drink well')).toEqual({ kind: 'drinkWell' });
    expect(act('down')).toEqual({ kind: 'descend' });
    expect(act('wield nothing')).toEqual({ kind: 'wield', item: null });
  });

  it('names bag items by their letter', () => {
    const g = testGame();
    const [pick, armour, potion] = g.prospector.bag;
    const act = (line: string): unknown => {
      const parsed = parseCommand(line, g);
      return parsed.ok && parsed.command.kind === 'act' ? parsed.command.action : parsed;
    };
    expect(act('drink c')).toEqual({ kind: 'drink', item: potion!.uid });
    expect(act('zap a down')).toEqual({ kind: 'zap', item: pick!.uid, aim: 'down' });
    expect(act('throw c north')).toEqual({ kind: 'throw', item: potion!.uid, direction: 'north' });
    expect(act('drop d 2')).toEqual({ kind: 'drop', item: g.prospector.bag[3]!.uid, count: 2 });
    expect(act('takeoff b')).toEqual({ kind: 'takeOff', item: armour!.uid });
    expect(act('call c fizzy')).toEqual({ kind: 'call', item: potion!.uid, name: 'fizzy' });
  });

  it('explains a command it cannot read, and does nothing', () => {
    const g = testGame();
    const bad = ['dance', 'move up', 'drink z', 'look 3', ''];
    for (const line of bad) {
      const parsed = parseCommand(line, g);
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) expect(parsed.error.length).toBeGreaterThan(0);
    }
  });

  it('reads look, inventory and help, which take no time', () => {
    const g = testGame();
    expect(parseCommand('look 12 30', g)).toEqual({ ok: true, command: { kind: 'look', at: { x: 12, y: 30 } } });
    expect(parseCommand('i', g)).toEqual({ ok: true, command: { kind: 'show', what: 'inventory' } });
  });
});

describe('the letter map', () => {
  it('draws what the prospector has seen in Hack letters, with a ruler', () => {
    const g = testGame();
    const lines = letterMap(g);
    // Ruler lines, then the lit room the prospector starts in.
    expect(lines[1]).toBe('    01234567890');
    expect(lines[2]).toBe('  0 -----------');
    expect(lines[4]).toBe('  2 |...@.....+');
    expect(lines[6]).toBe('  4 |....{..0.|');
    // The dark room has not been seen.
    expect(lines.join('\n')).not.toContain('>');
  });

  it('shows monsters and items in sight, but not unseen squares', () => {
    const g = testGame(1, undefined, { noLateArrivals: true });
    g.spawn('jackal', { x: 7, y: 3 }, g.newGroup());
    g.level.addItem({ x: 2, y: 1 }, g.factory.rock(1));
    g.updateSight();
    expect(squareLetter(g, { x: 7, y: 3 })).toBe('d');
    expect(squareLetter(g, { x: 2, y: 1 })).toBe('*');
    expect(squareLetter(g, { x: 13, y: 9 })).toBe(' ');
  });
});

describe('messages', () => {
  it('shows an attack with both rolls', () => {
    const g = testGame(3, undefined, { noLateArrivals: true });
    const jackal = g.spawn('jackal', { x: 5, y: 2 }, g.newGroup(), true);
    g.updateSight();
    const writer = new MessageWriter(g);
    writer.noteBefore();
    const events = g.act({ kind: 'attack', direction: 'east' });
    const lines = writer.describe(events);
    const attack = lines.find((l) => l.startsWith('You hit') || l.startsWith('You miss'));
    expect(attack).toMatch(/jackal/);
    expect(attack).toMatch(/\[attack d100 \d+/);
    expect(attack).toMatch(/margin -?\d/);
    expect(jackal.id).toMatch(/^monster-/);
  });

  it('writes a roll with its dice and total', () => {
    expect(rollText('attack', { dice: [97, 12], d100: 109, scale: 1.1, total: 150, fumble: false, openEnded: true })).toBe('attack d100 97+12 → 150 (open-ended)');
    expect(rollText('defence', { dice: [], d100: 0, scale: 1, total: 20, fumble: false, openEnded: false })).toBe('defence 20 (no roll)');
  });

  it('calls a monster out of sight "something"', () => {
    const g = testGame(1, undefined, { noLateArrivals: true });
    const hidden = g.spawn('jackal', { x: 13, y: 8 }, g.newGroup(), true);
    const lines = new MessageWriter(g).describe([{ kind: 'attacked', attacker: hidden.id, defender: 'prospector', with: 'bite', exchange: {
      attack: { dice: [50], d100: 50, scale: 1, total: 60, fumble: false, openEnded: false },
      defence: { dice: [40], d100: 40, scale: 1, total: 55, fumble: false, openEnded: false },
      hit: true, margin: 5, selfHit: false, critical: null,
    }, unseen: false, ranged: false }]);
    expect(lines[0]).toMatch(/^Something hits you\./);
  });

  it('says when a digger in sight starts digging, and nothing for one out of sight', () => {
    const g = testGame(1, undefined, { noLateArrivals: true });
    const seen = g.spawn('gnome', { x: 6, y: 2 }, g.newGroup(), true);
    const unseen = g.spawn('gnome', { x: 13, y: 8 }, g.newGroup(), true);
    g.updateSight();
    const lines = new MessageWriter(g).describe([
      { kind: 'digging', who: seen.id, at: { x: 6, y: 1 } },
      { kind: 'digging', who: unseen.id, at: { x: 13, y: 7 } },
    ]);
    expect(lines).toEqual(['The gnome starts digging.']);
  });
});

describe('screens', () => {
  it('shows the status line, the bag and what lies underfoot', () => {
    const g = testGame();
    expect(statusLine(g)).toMatch(/^Dlvl 1 {2}Turn 0 {2}HP \d+\/\d+ {2}XL 1/);
    expect(inventory(g)[1]).toBe('  a - a plain +0 pick (wielded)');
    expect(underfoot(g)).toEqual(['You are on stairs up.']);
    expect(lookAt(g, { x: 5, y: 4 })[0]).toBe('5 4 ({): a health well.');
    expect(lookAt(g, { x: 13, y: 9 })[0]).toMatch(/not seen/);
  });
});

/** A short scripted run: some steps, a search, a look, the bag, and a bad command. */
const SCRIPT = ['inventory', 'move south', 'move south', 'search', 'look 20 10', 'move west', 'move west', 'move north', 'rest', 'dance', 'skills', 'move east'];

describe('the run log', () => {
  it('logs each understood command with its events, and replays exactly', () => {
    const s = new PlaySession(4127);
    for (const line of SCRIPT) s.run(line);
    const log = s.toLog();
    expect(log.seed).toBe(4127);
    // The bad command is not logged.
    expect(log.entries.map((e) => e.command)).toEqual(SCRIPT.filter((c) => c !== 'dance'));
    const saved = JSON.parse(JSON.stringify(log)) as RunLog;
    const again = PlaySession.replay(saved);
    expect(again.game.turn).toBe(s.game.turn);
    expect(again.game.prospector.pos).toEqual(s.game.prospector.pos);
    expect(again.screen()).toEqual(s.screen());
  });

  it('carries on from a save as if it had never stopped', () => {
    const whole = new PlaySession(99);
    for (const line of SCRIPT) whole.run(line);
    const first = new PlaySession(99);
    for (const line of SCRIPT.slice(0, 5)) first.run(line);
    const resumed = PlaySession.replay(JSON.parse(JSON.stringify(first.toLog())) as RunLog);
    for (const line of SCRIPT.slice(5)) resumed.run(line);
    expect(JSON.stringify(resumed.toLog())).toBe(JSON.stringify(whole.toLog()));
  });

  it('refuses a log whose events no longer match', () => {
    const s = new PlaySession(5);
    s.run('move north');
    s.run('search');
    const log = s.toLog();
    const tampered: RunLog = { ...log, entries: [log.entries[0]!, { command: 'search', events: [] }] };
    expect(() => PlaySession.replay(tampered)).toThrow(/command 2 "search"/);
    expect(() => PlaySession.replay({ ...log, version: 99 })).toThrow(/version 99/);
  });
});

describe('the log file', () => {
  it('is JSON Lines: a header, then a line per command, and reads back to replay exactly', () => {
    const s = new PlaySession(4127);
    for (const line of SCRIPT) s.run(line);
    const text = writeRunLog(s.toLog());
    const lines = text.trim().split('\n');
    expect(lines).toHaveLength(1 + s.commandCount);
    expect(JSON.parse(lines[0]!)).toEqual({ format: 'prospector-run', version: 1, seed: 4127, player: 'claude' });
    expect(PlaySession.replay(readRunLog(text)).screen()).toEqual(s.screen());
  });
});

/** A session on the small hand-drawn test level: the prospector starts on the stairs up at 4 2 in a lit room. */
function testSession(): PlaySession {
  return new PlaySession(1, 'test', (depth) => Level.parse(depth, MAP));
}

describe('batches of commands', () => {
  it('stop at a command that cannot be done', () => {
    const s = testSession();
    const batch = s.runBatch(['move north', 'move north', 'move north', 'move east']);
    expect(batch.results).toHaveLength(2);
    expect(batch.stopped).toBe('a command could not be done');
    expect(batch.left).toBe(2);
  });

  it('stop at a command that is not understood', () => {
    const batch = testSession().runBatch(['dance', 'move east']);
    expect(batch.stopped).toBe('a command was not understood');
    expect(batch.left).toBe(1);
  });

  it('run every command when told to', () => {
    const s = testSession();
    const batch = s.runBatch(['move north', 'move north', 'move north', 'move east'], true);
    expect(batch.stopped).toBeNull();
    expect(batch.results).toHaveLength(4);
    expect(s.game.prospector.pos).toEqual({ x: 5, y: 1 });
  });

  it('stop when the run is over, even when told to run them all', () => {
    const s = testSession();
    s.game.die('a test');
    const batch = s.runBatch(['search', 'search', 'search'], true);
    expect(batch.stopped).toBe('the run is over');
  });

  it('stop when the prospector is hurt or a new monster comes into sight', () => {
    const s = testSession();
    const quiet = s.run('search');
    expect(s.interruption(quiet, s.monstersInSight())).toBeNull();
    s.game.spawn('jackal', { x: 8, y: 1 }, s.game.newGroup());
    s.game.updateSight();
    expect(s.interruption(quiet, new Set())).toBe('a monster came into sight');
    expect(s.interruption(quiet, s.monstersInSight())).toBeNull();
    const hurt = { ...quiet, events: [{ kind: 'damaged', who: 'prospector', amount: 1, health: 5, cause: 'a test' } as const] };
    expect(s.interruption(hurt, s.monstersInSight())).toBe('you were hurt');
  });

  it('call back after each command, as the command line does to save', () => {
    const seen: string[] = [];
    testSession().runBatch(['search', 'move east'], false, (r) => seen.push(r.command));
    expect(seen).toEqual(['search', 'move east']);
  });
});

describe('what the player cannot know', () => {
  const SECRET = MAP.map((row, y) => (y === 2 ? row.replace('+', 'S') : row));

  it('draws and describes a secret door as a wall', () => {
    const g = testGame(1, SECRET);
    expect(squareLetter(g, { x: 10, y: 2 })).toBe('|');
    expect(lookAt(g, { x: 10, y: 2 })[0]).toBe('10 2 (|): a wall.');
  });

  it('shows a trap only once it is found', () => {
    const g = testGame();
    g.level.traps.set('6,3', { kind: 'pit', found: false });
    expect(squareLetter(g, { x: 6, y: 3 })).toBe('.');
    expect(lookAt(g, { x: 6, y: 3 }).join(' ')).not.toMatch(/trap/);
    g.level.traps.get('6,3')!.found = true;
    expect(squareLetter(g, { x: 6, y: 3 })).toBe('^');
  });

  it('says nothing of what a monster out of sight does', () => {
    const g = testGame(1, undefined, { noLateArrivals: true });
    const hidden = g.spawn('jackal', { x: 13, y: 8 }, g.newGroup());
    const writer = new MessageWriter(g);
    writer.noteBefore();
    expect(writer.describe([
      { kind: 'woke', who: hidden.id, why: 'a noise' },
      { kind: 'fled', who: hidden.id },
      { kind: 'healed', who: hidden.id, amount: 2, health: 5, cause: 'rest' },
      { kind: 'damaged', who: hidden.id, amount: 2, health: 3, cause: 'a trap' },
    ])).toEqual([]);
  });

  it('does not tell how many drinks a well has left, only whether it is dry', () => {
    const g = testGame();
    expect(lookAt(g, { x: 5, y: 4 })).toEqual(['5 4 ({): a health well.', 'It holds clear water.']);
    g.level.wells.get('5,4')!.drinks = 0;
    expect(lookAt(g, { x: 5, y: 4 })[1]).toBe('It is dry.');
  });

  it('does not let a wall\'s shape hint at unseen squares beyond it', () => {
    const g = testGame();
    // The room's top right corner runs across, as the wall beside it is seen.
    expect(squareLetter(g, { x: 10, y: 0 })).toBe('-');
    // Had that wall not been seen, the corner would not show it was there.
    g.level.seen.delete('9,0');
    expect(squareLetter(g, { x: 10, y: 0 })).toBe('|');
  });
});

describe('the bots', () => {
  it('play scripted runs that replay exactly from their logs', () => {
    for (const style of ['cautious', 'diver'] as const) {
      const run = playBot(style, 7, 300);
      expect(run.commands).toBeGreaterThan(0);
      expect(run.log.player).toBe(`${style} bot`);
      const again = PlaySession.replay(JSON.parse(JSON.stringify(run.log)) as RunLog);
      expect(again.game.turn).toBe(run.turns);
    }
  });

  it('only send commands a player could type', () => {
    const run = playBot('cautious', 11, 400);
    const verbs = new Set(run.log.entries.map((e) => e.command.split(' ')[0]));
    for (const v of verbs) expect(['move', 'attack', 'search', 'rest', 'pickup', 'drink', 'read', 'dig', 'down']).toContain(v);
  });
});
