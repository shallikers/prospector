import { describe, expect, it } from 'vitest';
import { FEEDBACK, before, cuesFor, strengthWord } from '../../../src/play/feedback';
import { shortText } from '../../../src/stage0/console';
import type { GameEvent } from '../../../src/rules/game/events';
import { testGame } from '../game/helpers';

const quiet = () => testGame(3, undefined, { noLateArrivals: true });

describe('feedback on the map', () => {
  it('names a blow by the share of health it took', () => {
    expect(strengthWord(1, 20)).toBe('GRAZE');
    expect(strengthWord(3, 20)).toBe('HIT');
    expect(strengthWord(7, 20)).toBe('HARD HIT');
    expect(strengthWord(15, 20)).toBe('BRUTAL');
  });

  it('names blows against the prospector with their own words, so the word says whose blow it was', () => {
    expect(strengthWord(1, 20, true)).toBe('SCRATCH');
    expect(strengthWord(3, 20, true)).toBe('WOUND');
    expect(strengthWord(7, 20, true)).toBe('BAD WOUND');
    expect(strengthWord(15, 20, true)).toBe('SAVAGE');
  });

  it('makes a melee attacker in sight lunge at its target, and shakes the strip when the prospector is hurt', () => {
    const g = quiet();
    const jackal = g.spawn('jackal', { x: 5, y: 2 }, g.newGroup(), true);
    g.updateSight();
    const was = before(g);
    const swing = { dice: [50], d100: 50, scale: 1, total: 60, fumble: false, openEnded: false };
    const cues = cuesFor(g, [
      { kind: 'attacked', attacker: jackal.id, defender: 'prospector', with: 'bite', exchange: { attack: swing, defence: swing, hit: true, margin: 5, selfHit: false, critical: null }, unseen: false, ranged: false, from: { x: 5, y: 2 }, to: { ...g.prospector.pos } },
      { kind: 'damaged', who: 'prospector', amount: 1, health: g.prospector.health - 1, cause: 'a jackal' },
    ], was);
    expect(cues.find((c) => c.kind === 'lunge')).toMatchObject({ from: { x: 5, y: 2 }, to: g.prospector.pos, prospector: false });
    expect(cues.some((c) => c.kind === 'shake')).toBe(true);
  });

  it('puts a strength word and a flash over a monster in sight that is hurt, and KILLED when it dies', () => {
    const g = quiet();
    const jackal = g.spawn('jackal', { x: 5, y: 2 }, g.newGroup(), true);
    g.updateSight();
    const was = before(g);
    const swing = { dice: [50], d100: 50, scale: 1, total: 60, fumble: false, openEnded: false };
    const events: GameEvent[] = [
      { kind: 'attacked', attacker: 'prospector', defender: jackal.id, with: 'pick', exchange: { attack: swing, defence: swing, hit: true, margin: 5, selfHit: false, critical: null }, unseen: false, ranged: false },
      { kind: 'damaged', who: jackal.id, amount: 1, health: 0, cause: 'you' },
      { kind: 'died', who: jackal.id, cause: 'you' },
    ];
    jackal.alive = false;
    const cues = cuesFor(g, events, was);
    expect(cues.filter((c) => c.kind === 'word').map((c) => c.kind === 'word' && c.text)).toContain(FEEDBACK.words.killed);
    expect(cues.some((c) => c.kind === 'flash')).toBe(true);
    expect(cues.some((c) => c.kind === 'vanish' && c.letter === jackal.def.letter)).toBe(true);
    expect(cues.find((c) => c.kind === 'buzz')).toEqual({ kind: 'buzz', pattern: FEEDBACK.vibrate.yourCriticalOrKill });
  });

  it('places a word for a monster that went out of sight where it was last seen, never where it went', () => {
    const g = quiet();
    const jackal = g.spawn('jackal', { x: 5, y: 2 }, g.newGroup(), true);
    g.updateSight();
    const was = before(g);
    jackal.pos = { x: 13, y: 8 };
    const cues = cuesFor(g, [{ kind: 'damaged', who: jackal.id, amount: 1, health: 3, cause: 'a bleed' }], was);
    const word = cues.find((c) => c.kind === 'word');
    expect(word && word.kind === 'word' && word.at).toEqual({ x: 5, y: 2 });
  });

  it('does not buzz for a death the prospector did not cause', () => {
    const g = quiet();
    const jackal = g.spawn('jackal', { x: 5, y: 2 }, g.newGroup(), true);
    g.updateSight();
    const was = before(g);
    jackal.alive = false;
    const cues = cuesFor(g, [{ kind: 'died', who: jackal.id, cause: 'a trap' }], was);
    expect(cues.some((c) => c.kind === 'buzz')).toBe(false);
  });

  it('gives no lunge for a ranged attack', () => {
    const g = quiet();
    const jackal = g.spawn('jackal', { x: 7, y: 2 }, g.newGroup(), true);
    g.updateSight();
    const swing = { dice: [50], d100: 50, scale: 1, total: 60, fumble: false, openEnded: false };
    const cues = cuesFor(g, [{ kind: 'attacked', attacker: 'prospector', defender: jackal.id, with: 'a rock', exchange: { attack: swing, defence: swing, hit: true, margin: 5, selfHit: false, critical: null }, unseen: false, ranged: true }], before(g));
    expect(cues.some((c) => c.kind === 'lunge')).toBe(false);
  });

  it('shows nothing over a monster out of sight', () => {
    const g = quiet();
    const far = g.spawn('jackal', { x: 13, y: 8 }, g.newGroup(), true);
    g.updateSight();
    const cues = cuesFor(g, [{ kind: 'damaged', who: far.id, amount: 1, health: 3, cause: 'you' }], before(g));
    expect(cues.filter((c) => c.kind === 'word' || c.kind === 'flash')).toEqual([]);
  });

  it('buzzes once a turn, for the strongest thing: a blow to the prospector', () => {
    const g = quiet();
    const was = before(g);
    g.prospector.health -= 1;
    const cues = cuesFor(g, [{ kind: 'damaged', who: 'prospector', amount: 1, health: g.prospector.health, cause: 'a jackal' }], was);
    expect(cues.filter((c) => c.kind === 'buzz')).toEqual([{ kind: 'buzz', pattern: FEEDBACK.vibrate.hurt }]);
  });

  it('buzzes the low health beat when health falls below a third', () => {
    const g = quiet();
    const was = before(g);
    g.prospector.health = g.prospector.maxHealth * 0.2;
    const cues = cuesFor(g, [{ kind: 'damaged', who: 'prospector', amount: 5, health: g.prospector.health, cause: 'a jackal' }], was);
    expect(cues.filter((c) => c.kind === 'buzz')).toEqual([{ kind: 'buzz', pattern: FEEDBACK.vibrate.lowHealth }]);
  });
});

describe('the log plate', () => {
  it('leaves the dice rolls for the Messages tab', () => {
    expect(shortText('You hit the jackal. [attack d100 31 → 58.8; defence d100 51 → 57.5; margin 1.3]')).toBe('You hit the jackal.');
    expect(shortText('You take 2 damage from a jackal. Health 35.')).toBe('You take 2 damage from a jackal. Health 35.');
  });
});
