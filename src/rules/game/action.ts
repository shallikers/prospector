import type { Direction } from '../grid';

/**
 * What the prospector can do. Each action is plain data, so the keyboard,
 * the mouse, a finger and Claude's text interface all send the same thing,
 * and a run can be saved as a list of actions and replayed exactly.
 */

/** A direction, or down for digging and zapping at the floor. */
export type Aim = Direction | 'down';

export type Action =
  /** Step one square. Walking into a monster attacks it. */
  | { readonly kind: 'move'; readonly direction: Direction }
  /** Attack in a direction without moving: a spear reaches 2 squares. */
  | { readonly kind: 'attack'; readonly direction: Direction }
  /** Wait a turn and search the squares around for traps, secret doors and hidden monsters. */
  | { readonly kind: 'wait' }
  /** Rest up to 10 turns to heal, up to half health. Later rests in a row may bring a snore. */
  | { readonly kind: 'rest' }
  /** Pick up one thing here, or everything here if no item is named. */
  | { readonly kind: 'pickUp'; readonly item?: number; readonly auto?: boolean }
  | { readonly kind: 'drop'; readonly item: number; readonly count?: number }
  /** Wield a weapon, or nothing for bare hands. */
  | { readonly kind: 'wield'; readonly item: number | null }
  /** Put on armour or a shield. */
  | { readonly kind: 'wear'; readonly item: number }
  /** Take off armour or a shield. */
  | { readonly kind: 'takeOff'; readonly item: number }
  | { readonly kind: 'putOn'; readonly item: number }
  | { readonly kind: 'remove'; readonly item: number }
  | { readonly kind: 'drink'; readonly item: number }
  /** Read a scroll. An identify scroll names the target item's type. */
  | { readonly kind: 'read'; readonly item: number; readonly target?: number }
  | { readonly kind: 'zap'; readonly item: number; readonly aim: Aim }
  | { readonly kind: 'throw'; readonly item: number; readonly direction: Direction }
  /** Fire the wielded sling or bow. Names the ammunition, or uses the usual. */
  | { readonly kind: 'fire'; readonly direction: Direction; readonly item?: number }
  | { readonly kind: 'descend' }
  | { readonly kind: 'climb' }
  /** Read the obelisk next to the prospector. */
  | { readonly kind: 'readObelisk' }
  /** Drink from the well next to the prospector. */
  | { readonly kind: 'drinkWell' }
  /** Dig with the wielded pick. */
  | { readonly kind: 'dig'; readonly direction: Direction }
  /** Give an unknown item type the player's own name. Takes no time. */
  | { readonly kind: 'call'; readonly item: number; readonly name: string };

export type ActionKind = Action['kind'];
