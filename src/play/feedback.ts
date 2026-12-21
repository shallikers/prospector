import feedback from '../data/feedback.json';
import type { GameEvent, Who } from '../rules/game/events';
import type { Game } from '../rules/game/game';
import type { Item } from '../rules/game/items';
import type { Point } from '../rules/grid';

/**
 * Feedback on the map: what a turn's events look and feel like. It turns
 * the events into cues, such as a word rising over a square, a flash, a
 * monster vanishing or a buzz, for the screen to play. Only what the
 * prospector could see is shown. This holds no DOM, so it is tested like
 * the rules; the words, colours and patterns live in feedback.json.
 */

export const FEEDBACK = feedback;

export type Cue =
  /** A word over a square. Words about the prospector sink below it; words about monsters rise above them, so the two never mix. */
  | { readonly kind: 'word'; readonly at: Point; readonly text: string; readonly colour: string; readonly big: boolean; readonly prospector: boolean }
  | { readonly kind: 'flash'; readonly at: Point; readonly colour: string }
  /** A melee attacker jumps part of the way to its target and back, so whose blow it was is seen before any word is read. */
  | { readonly kind: 'lunge'; readonly who: Who; readonly from: Point; readonly to: Point; readonly letter: string; readonly prospector: boolean; readonly monster: string }
  /** The status strip shakes: the prospector was hurt. */
  | { readonly kind: 'shake' }
  | { readonly kind: 'vanish'; readonly at: Point; readonly letter: string; readonly monster: string }
  | { readonly kind: 'reward'; readonly text: string; readonly big: boolean }
  | { readonly kind: 'buzz'; readonly pattern: readonly number[] };

/** What the screen knew of a creature before the turn: where it was, how much health it could have, and whether it was in sight. */
export interface Seen {
  readonly at: Point;
  readonly most: number;
  readonly letter: string;
  readonly kind: string;
  readonly inSight: boolean;
}

/** Take note of every creature before a turn, so cues can place those that move or die during it. */
export function before(game: Game): { readonly creatures: ReadonlyMap<Who, Seen>; readonly health: number; readonly depth: number; readonly bag: ReadonlyMap<number, Item> } {
  const creatures = new Map<Who, Seen>();
  const p = game.prospector;
  creatures.set('prospector', { at: { ...p.pos }, most: p.maxHealth, letter: '@', kind: 'prospector', inSight: true });
  for (const m of game.level.monsters) {
    if (m.alive) creatures.set(m.id, { at: { ...m.pos }, most: m.maxHealth, letter: m.def.letter, kind: m.kind, inSight: game.sees(m) });
  }
  // The bag as it was, so an item used up during the turn can still be named and drawn afterwards.
  const bag = new Map(p.bag.map((i) => [i.uid, { ...i } as Item]));
  return { creatures, health: p.health, depth: game.depth, bag };
}

/**
 * The word for a blow's strength: the share of the victim's most health it
 * took. Blows against the prospector have their own words, such as WOUND,
 * so a word alone says whose blow it was.
 */
export function strengthWord(amount: number, most: number, againstProspector = false): string {
  const share = most > 0 ? amount / most : 1;
  const scale = againstProspector ? FEEDBACK.strengthAgainst : FEEDBACK.strength;
  return (scale.find((s) => share < s.below) ?? scale[scale.length - 1]!).word;
}

const C = FEEDBACK.colours;
const W = FEEDBACK.words;
const CONDITIONS = FEEDBACK.conditions as Readonly<Record<string, string>>;

/** The cues for one turn's events. */
export function cuesFor(game: Game, events: readonly GameEvent[], was: ReturnType<typeof before>): Cue[] {
  const cues: Cue[] = [];
  const p = game.prospector;
  // A change of level moves everything: only the rewards and buzzes still make sense.
  const sameLevel = game.depth === was.depth && !events.some((e) => e.kind === 'changedLevel');
  const where = (who: Who): { at: Point; seen: Seen | undefined } | null => {
    const seen = was.creatures.get(who);
    if (who === 'prospector') return { at: { ...p.pos }, seen };
    const m = game.level.monsters.find((x) => x.id === who);
    const visibleNow = m !== undefined && m.alive && game.sees(m);
    if (!visibleNow && !seen?.inSight) return null;
    // A monster still alive but now out of sight is shown where it was last seen, never where it went.
    if (m?.alive && !visibleNow) return seen ? { at: seen.at, seen } : null;
    return { at: m?.alive ? { ...m.pos } : (seen?.at ?? m?.pos ?? p.pos), seen };
  };
  const word = (who: Who, text: string, colour: string, big = false): void => {
    if (!sameLevel) return;
    const w = where(who);
    if (w) cues.push({ kind: 'word', at: w.at, text, colour, big, prospector: who === 'prospector' });
  };
  let hurt = false;
  let criticalAgainst = false;
  let yourBigMoment = false;

  for (const e of events) {
    switch (e.kind) {
      case 'attacked': {
        const x = e.exchange;
        // A melee attacker in sight lunges at its target.
        // It uses where both stood when the blow was struck, so a knock-back or a flit away afterwards does not turn it round.
        if (sameLevel && !e.ranged && !x.selfHit && e.from && e.to) {
          const a = where(e.attacker);
          if (a?.seen && where(e.defender)) cues.push({ kind: 'lunge', who: e.attacker, from: e.from, to: e.to, letter: a.seen.letter, prospector: e.attacker === 'prospector', monster: a.seen.kind });
        }
        // A miss shows no word: the lunge with nothing after it says so (Steve, 20 Dec).
        if (x.critical && x.hit) {
          word(e.defender, W.critical, e.defender === 'prospector' ? C.theirHit : C.critical, true);
          if (e.defender === 'prospector') criticalAgainst = true;
          else if (e.attacker === 'prospector') yourBigMoment = true;
        }
        break;
      }
      case 'damaged': {
        const most = was.creatures.get(e.who)?.most ?? e.health + e.amount;
        const yours = e.who !== 'prospector';
        word(e.who, strengthWord(e.amount, most, !yours), yours ? C.yourHit : C.theirHit);
        if (!yours) cues.push({ kind: 'shake' });
        if (sameLevel) {
          const w = where(e.who);
          if (w) cues.push({ kind: 'flash', at: w.at, colour: yours ? C.monsterFlash : C.prospectorFlash });
        }
        if (!yours) hurt = true;
        break;
      }
      case 'shieldBlocked':
        word(e.who, W.blocked, C.blocked);
        break;
      case 'condition': {
        const text = CONDITIONS[e.condition];
        if (text) word(e.who, text, C.condition);
        break;
      }
      case 'knockedBack':
        word(e.who, W.knockedBack, C.condition);
        break;
      case 'digging':
        word(e.who, W.digging, C.condition);
        break;
      case 'died': {
        if (e.who === 'prospector' || !sameLevel) break;
        const w = where(e.who);
        if (!w?.seen) break;
        cues.push({ kind: 'vanish', at: w.at, letter: w.seen.letter, monster: w.seen.kind });
        cues.push({ kind: 'word', at: w.at, text: W.killed, colour: C.yourHit, big: false, prospector: false });
        // Only the prospector's own kills buzz, not a trap or a bleed.
        if (events.some((x) => x.kind === 'attacked' && x.attacker === 'prospector' && x.defender === e.who)) yourBigMoment = true;
        break;
      }
      case 'experience':
        cues.push({ kind: 'reward', text: `+${e.amount} XP`, big: false });
        break;
      case 'levelledUp':
        cues.push({ kind: 'reward', text: W.levelUp, big: true });
        break;
    }
  }

  // One buzz a turn at most: the strongest thing that happened.
  const low = FEEDBACK.lowHealth;
  const crossedLow = was.health / p.maxHealth >= low && p.health / p.maxHealth < low && p.health > 0;
  const v = FEEDBACK.vibrate;
  const buzz = events.some((e) => e.kind === 'levelledUp')
    ? v.levelUp
    : criticalAgainst
      ? v.criticalAgainst
      : crossedLow
        ? v.lowHealth
        : hurt
          ? v.hurt
          : yourBigMoment
            ? v.yourCriticalOrKill
            : null;
  if (buzz) cues.push({ kind: 'buzz', pattern: buzz });
  return cues;
}

/** Whether the prospector's health is low enough for the frame to warn. */
export function healthLow(game: Game): boolean {
  const p = game.prospector;
  return p.health > 0 && p.health / p.maxHealth < FEEDBACK.lowHealth;
}
