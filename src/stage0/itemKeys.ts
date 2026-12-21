import type { Action, Aim } from '../rules/game/action';
import { inUse } from '../rules/game/actions';
import type { Game } from '../rules/game/game';
import type { Item } from '../rules/game/items';
import { wielding } from '../rules/game/prospector';
import { fitsLauncher } from '../rules/game/use';

/**
 * The item keys: the rules for using each kind of item, shared by the
 * action bar and the bag's buttons. Potion, scroll and wand keys always
 * list what is carried. Throw and fire show one item: the one used last,
 * or else the first found; a tap uses it, and a long press lists them all.
 * This holds no DOM, so it is tested like the rules.
 */

export type ItemKey = 'potion' | 'scroll' | 'wand' | 'throw' | 'fire' | 'weapon' | 'armour' | 'ring';

export const ITEM_KEYS: readonly ItemKey[] = ['potion', 'scroll', 'wand', 'throw', 'fire', 'weapon', 'armour', 'ring'];

/** The keys that always list their kind, with the word for using one. A tap on an item in the list uses it. */
export const LIST_KEYS: readonly ItemKey[] = ['potion', 'scroll', 'wand'];
export const LIST_VERBS: Readonly<Partial<Record<ItemKey, string>>> = { potion: 'Drink', scroll: 'Read', wand: 'Zap' };

/** What using an item needs before it can be done. */
export type Use =
  /** It can be done now. */
  | { readonly kind: 'now'; readonly action: Action }
  /** It needs a target square or a direction. Down is the prospector's own square, for wands. */
  | { readonly kind: 'aim'; readonly verb: string; readonly down: boolean; readonly make: (aim: Aim) => Action }
  /** It needs another item from the bag, as a scroll of identify does. */
  | { readonly kind: 'pick'; readonly title: string; readonly choices: readonly Item[]; readonly make: (uid: number) => Action };

/** The kind of shot the wielded weapon fires, if it is a launcher. */
function launcher(game: Game): 'shot' | 'arrow' | null {
  const w = wielding(game.prospector);
  return w.item && w.def.fires ? w.def.fires : null;
}

/** The items a key holds, in bag order. */
export function itemsFor(key: ItemKey, game: Game): Item[] {
  const bag = game.prospector.bag;
  switch (key) {
    case 'potion':
    case 'scroll':
    case 'wand':
    case 'ring':
    case 'weapon':
      return bag.filter((i) => i.kind === key);
    case 'armour':
      return bag.filter((i) => i.kind === 'armour' || i.kind === 'shield');
    case 'throw': {
      // Anything not in use can be thrown; the things made for it come first.
      const loose = bag.filter((i) => !inUse(game, i) && i.kind !== 'amulet');
      const made = (i: Item): number => (i.kind === 'rock' || i.kind === 'ammo' ? 0 : i.kind === 'weapon' || i.kind === 'glass' ? 1 : 2);
      return [...loose].sort((a, b) => made(a) - made(b));
    }
    case 'fire': {
      const fires = launcher(game);
      return fires ? bag.filter((i) => fitsLauncher(fires, i)) : [];
    }
  }
}

/** The number to show on a key: how many there are, counting a stack as its size. */
export function countFor(key: ItemKey, game: Game): number {
  return itemsFor(key, game).reduce((n, i) => n + (i.kind === 'weapon' || i.kind === 'armour' || i.kind === 'shield' ? 1 : i.count), 0);
}

/** Remembers the item each key shows. */
export class ItemKeys {
  readonly #last = new Map<ItemKey, number>();

  /** The item a key shows, or undefined if it holds none. */
  shown(key: ItemKey, game: Game): Item | undefined {
    const items = itemsFor(key, game);
    const last = this.#last.get(key);
    const remembered = items.find((i) => i.uid === last);
    return remembered ?? items[0];
  }

  /** Show this item on its key from now on. Call it before the item is used. */
  remember(key: ItemKey, uid: number): void {
    this.#last.set(key, uid);
  }

  forget(): void {
    this.#last.clear();
  }
}

/** What a key does with one of its items. */
export function useFor(key: ItemKey, item: Item, game: Game): Use {
  const p = game.prospector;
  const uid = item.uid;
  switch (key) {
    case 'potion':
      return { kind: 'now', action: { kind: 'drink', item: uid } };
    case 'scroll': {
      if (item.kind === 'scroll' && item.type === 'identify' && game.isKnown(item)) {
        const choices = p.bag.filter((i) => i.uid !== uid && !knownAll(game, i));
        if (choices.length > 0) return { kind: 'pick', title: 'Identify which?', choices, make: (target) => ({ kind: 'read', item: uid, target }) };
      }
      return { kind: 'now', action: { kind: 'read', item: uid } };
    }
    case 'wand':
      return { kind: 'aim', verb: 'Zap', down: true, make: (aim) => ({ kind: 'zap', item: uid, aim }) };
    case 'throw':
      return { kind: 'aim', verb: 'Throw', down: false, make: (aim) => ({ kind: 'throw', item: uid, direction: aim === 'down' ? 'north' : aim }) };
    case 'fire':
      return { kind: 'aim', verb: 'Fire', down: false, make: (aim) => ({ kind: 'fire', item: uid, direction: aim === 'down' ? 'north' : aim }) };
    case 'weapon':
      return { kind: 'now', action: { kind: 'wield', item: p.wielded === uid ? null : uid } };
    case 'armour':
      return { kind: 'now', action: p.armour === uid || p.shield === uid ? { kind: 'takeOff', item: uid } : { kind: 'wear', item: uid } };
    case 'ring':
      return { kind: 'now', action: p.rings.includes(uid) ? { kind: 'remove', item: uid } : { kind: 'putOn', item: uid } };
  }
}

/** Whether everything about an item is known, so identify would teach nothing. */
function knownAll(game: Game, i: Item): boolean {
  if (i.kind === 'weapon' || i.kind === 'armour' || i.kind === 'shield') return i.known;
  if (['potion', 'scroll', 'wand', 'ring', 'gem', 'glass'].includes(i.kind)) return game.isKnown(i);
  return true;
}

/** A button in the bag: its word, and the key whose rules it uses, or a plain action. */
export interface BagButton {
  readonly word: string;
  readonly key?: ItemKey;
  readonly action?: Action;
  /** Drop and name need more: how many, or what name. */
  readonly special?: 'drop' | 'name';
}

/** The buttons the bag shows for an item. */
export function bagButtons(item: Item, game: Game): BagButton[] {
  const p = game.prospector;
  const buttons: BagButton[] = [];
  const using = inUse(game, item);
  switch (item.kind) {
    case 'potion':
    case 'scroll':
    case 'wand':
      buttons.push({ word: LIST_VERBS[item.kind]!, key: item.kind });
      break;
    case 'ring':
      buttons.push({ word: p.rings.includes(item.uid) ? 'Remove' : 'Put on', key: 'ring' });
      break;
    case 'weapon':
      buttons.push({ word: p.wielded === item.uid ? 'Put away' : 'Wield', key: 'weapon' });
      break;
    case 'armour':
    case 'shield':
      buttons.push({ word: using ? 'Take off' : 'Wear', key: 'armour' });
      break;
  }
  const fires = launcher(game);
  if (fires && fitsLauncher(fires, item)) buttons.push({ word: 'Fire', key: 'fire' });
  if (!using && item.kind !== 'amulet') buttons.push({ word: 'Throw', key: 'throw' });
  if (!using) buttons.push({ word: 'Drop', special: 'drop' });
  if (['potion', 'scroll', 'wand', 'ring'].includes(item.kind) && !game.isKnown(item)) buttons.push({ word: 'Name', special: 'name' });
  return buttons;
}

/**
 * Whether the bag stays open after a button. It does for everything done
 * in the bag, drinking and reading included; only what needs a square on
 * the map to aim at, such as zapping, throwing and firing, closes it.
 */
export function staysOpen(b: BagButton): boolean {
  return b.key !== 'wand' && b.key !== 'throw' && b.key !== 'fire';
}
