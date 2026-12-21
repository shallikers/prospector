import type { Direction, Point } from '../grid';
import type { Exchange } from './combat';
import type { CriticalLevel, SkillName, StatName } from './data';

/**
 * What happened, as the rules engine reports it: typed events in the role of
 * Godot's signals. Every roll is in the event. The text front end and the
 * tile view turn them into words and movement; the engine never does.
 */

export type Who = 'prospector' | `monster-${number}`;

/** An item as an event names it: how it looks now, and what it really is. */
export interface ItemName {
  readonly uid: number;
  /** What the prospector sees, such as "a fizzy blue potion". */
  readonly shown: string;
  /** What it really is, for logs and tests. */
  readonly real: string;
}

export type GameEvent =
  | { readonly kind: 'started'; readonly seed: number; readonly stats: Readonly<Record<StatName, number>> }
  | { readonly kind: 'moved'; readonly who: Who; readonly from: Point; readonly to: Point }
  | { readonly kind: 'blocked'; readonly why: BlockReason; readonly at?: Point | undefined }
  | {
      readonly kind: 'attacked';
      readonly attacker: Who;
      readonly defender: Who;
      readonly with: string;
      readonly exchange: Exchange;
      readonly unseen: boolean;
      readonly ranged: boolean;
      /** Where the attacker and defender stood when the blow was struck, for a melee strike. */
      readonly from?: Point;
      readonly to?: Point;
    }
  | { readonly kind: 'damaged'; readonly who: Who; readonly amount: number; readonly health: number; readonly cause: string; readonly critical?: CriticalLevel }
  | { readonly kind: 'healed'; readonly who: Who; readonly amount: number; readonly health: number; readonly cause: string }
  | { readonly kind: 'shieldBlocked'; readonly who: Who; readonly chance: number }
  | { readonly kind: 'condition'; readonly who: Who; readonly condition: ConditionName; readonly turns: number; readonly cause: string }
  | { readonly kind: 'recovered'; readonly who: Who; readonly condition: ConditionName }
  | { readonly kind: 'knockedBack'; readonly who: Who; readonly to: Point }
  | { readonly kind: 'died'; readonly who: Who; readonly cause: string }
  | { readonly kind: 'woke'; readonly who: Who; readonly why: string }
  | { readonly kind: 'noticed'; readonly who: Who }
  /** A digging monster has started on a square of rock or wall. */
  | { readonly kind: 'digging'; readonly who: Who; readonly at: Point }
  | { readonly kind: 'fled'; readonly who: Who }
  | { readonly kind: 'appeared'; readonly who: Who; readonly at: Point; readonly why: 'summoned' | 'arrived' | 'spread' | 'split' | 'revealed' }
  | { readonly kind: 'teleported'; readonly who: Who; readonly to: Point }
  | { readonly kind: 'pickedUp'; readonly item: ItemName; readonly count: number; readonly letter: string }
  | { readonly kind: 'dropped'; readonly item: ItemName; readonly count: number }
  | { readonly kind: 'used'; readonly item: ItemName; readonly how: UseVerb }
  | { readonly kind: 'equipped'; readonly item: ItemName; readonly how: 'wield' | 'wear' | 'putOn' | 'takeOff' | 'remove' }
  | { readonly kind: 'cursedStuck'; readonly item: ItemName }
  | { readonly kind: 'identified'; readonly what: string; readonly how: string }
  | { readonly kind: 'effect'; readonly code: string; readonly who?: Who | undefined; readonly value?: number | undefined; readonly detail?: string | undefined }
  | { readonly kind: 'stolen'; readonly by: Who; readonly item: ItemName }
  | { readonly kind: 'gemSorted'; readonly item: ItemName; readonly real: boolean; readonly how: 'touchstone' | 'gemKnowledge' }
  | { readonly kind: 'levelledUp'; readonly level: number; readonly healthGained: number }
  | { readonly kind: 'experience'; readonly amount: number; readonly total: number; readonly why: string }
  | { readonly kind: 'skillImproved'; readonly skill: SkillName; readonly part: 'base' | 'learned'; readonly from: number; readonly to: number }
  | { readonly kind: 'statChanged'; readonly stat: StatName; readonly by: number; readonly why: string }
  | { readonly kind: 'obeliskRead'; readonly gift: 'skill' | 'stat' | 'knowledge'; readonly detail: string }
  | { readonly kind: 'trapSprung'; readonly trap: string; readonly at: Point; readonly who: Who }
  | { readonly kind: 'trapFound'; readonly trap: string; readonly at: Point }
  | { readonly kind: 'secretDoorFound'; readonly at: Point }
  | { readonly kind: 'wellDrunk'; readonly healed: number; readonly left: number }
  | { readonly kind: 'snored' }
  | { readonly kind: 'leverPulled'; readonly at: Point; readonly gates: readonly Point[]; readonly open: boolean }
  | { readonly kind: 'rested'; readonly turns: number; readonly healed: number; readonly ended: 'done' | 'healed' | 'monster' | 'hit' }
  | { readonly kind: 'dug'; readonly at: Point; readonly turns: number }
  | { readonly kind: 'changedLevel'; readonly depth: number; readonly how: 'stairs' | 'fell' | 'dug' }
  | { readonly kind: 'newDeepest'; readonly depth: number }
  | { readonly kind: 'ended'; readonly how: 'won' | 'died'; readonly cause: string; readonly score: Score };

export type BlockReason =
  | 'wall'
  | 'doorway'
  | 'monster'
  | 'held'
  | 'pit'
  | 'swallowed'
  | 'bagFull'
  | 'nothingHere'
  | 'notHere'
  | 'cursed'
  | 'twoHanded'
  | 'noAmmo'
  | 'outOfRange'
  | 'levitating'
  | 'sealed'
  | 'cannotDig'
  | 'alreadyRead'
  | 'dry'
  | 'noItem'
  | 'notHurt'
  | 'gateDown'
  | 'gateBlocked'
  | 'monsterInView'
  | 'cannot';

export type ConditionName =
  | 'asleep'
  | 'paralysed'
  | 'stunned'
  | 'confused'
  | 'blind'
  | 'hallucinating'
  | 'fleeing'
  | 'levitating'
  | 'held'
  | 'swallowed'
  | 'inPit'
  | 'bleeding'
  | 'poisoned'
  | 'slowed'
  | 'hasted'
  | 'nightSight';

export type UseVerb = 'drink' | 'read' | 'zap' | 'throw' | 'fire';

export interface Score {
  readonly deepest: number;
  readonly depthPoints: number;
  readonly gems: number;
  readonly amulet: number;
  readonly total: number;
}

export type { Direction };
