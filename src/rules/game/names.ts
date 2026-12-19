import { ARMOUR, ITEMS, WEAPONS, weapon } from './data';
import type { ItemName } from './events';
import type { Appearances, Item } from './items';

/**
 * Names for items: what the prospector sees, given what is known, and what
 * the item really is. Unknown magic shows only its appearance, as in Hack.
 */

export interface Knowledge {
  readonly appearances: Appearances;
  /** Identified types, as "potion:healing", "gem:ruby", "glass:red". */
  readonly known: ReadonlySet<string>;
  /** The player's own names for unknown types. */
  readonly called: ReadonlyMap<string, string>;
}

export function typeKey(item: Item): string {
  return `${item.kind}:${item.type}`;
}

const words = (id: string): string => id.replace(/([A-Z])/g, ' $1').toLowerCase();

function plural(count: number, one: string, many = `${one}s`): string {
  return count === 1 ? one : `${count} ${many}`;
}

function article(text: string): string {
  return /^[aeiou]/i.test(text) ? `an ${text}` : `a ${text}`;
}

function signed(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

/** The item's real name, for logs and tests. */
export function realName(item: Item): string {
  switch (item.kind) {
    case 'weapon':
      return `${item.quality} ${signed(item.enchantment)} ${weapon(item.type).name}${item.cursed ? ' (cursed)' : ''}`;
    case 'armour':
      return `${signed(item.enchantment)} ${ARMOUR.armour[item.type].name}${item.cursed ? ' (cursed)' : ''}`;
    case 'shield':
      return `${signed(item.enchantment)} ${ARMOUR.shields[item.type].name}${item.cursed ? ' (cursed)' : ''}`;
    case 'potion':
      return `potion of ${words(item.type)}`;
    case 'scroll':
      return `scroll of ${words(item.type)}`;
    case 'wand':
      return `wand of ${words(item.type)} (${item.charges})`;
    case 'ring':
      return `ring of ${words(item.type)}${item.amount ? ` ${signed(item.amount)}` : ''}${item.cursed ? ' (cursed)' : ''}`;
    case 'gem':
      return item.type;
    case 'glass':
      return `${item.type} glass`;
    case 'ammo':
      return WEAPONS.ammunition[item.type].name;
    default:
      return item.type;
  }
}

/** What the prospector sees. */
export function shownName(item: Item, k: Knowledge): string {
  const known = k.known.has(typeKey(item));
  const called = k.called.get(typeKey(item));
  const n = item.count;
  switch (item.kind) {
    case 'weapon': {
      const name = weapon(item.type).name;
      return item.known ? article(`${item.quality} ${signed(item.enchantment)} ${name}`) : article(name);
    }
    case 'armour':
      return item.known ? article(`${signed(item.enchantment)} ${ARMOUR.armour[item.type].name}`) : ARMOUR.armour[item.type].name;
    case 'shield':
      return item.known ? article(`${signed(item.enchantment)} ${ARMOUR.shields[item.type].name}`) : article(ARMOUR.shields[item.type].name);
    case 'potion': {
      const look = k.appearances.potion[item.type];
      if (known) return n === 1 ? `a potion of ${words(item.type)}` : `${n} potions of ${words(item.type)}`;
      const base = n === 1 ? article(`${look} potion`) : `${n} ${look} potions`;
      return called ? `${base} called ${called}` : base;
    }
    case 'scroll': {
      const label = k.appearances.scroll[item.type];
      if (known) return n === 1 ? `a scroll of ${words(item.type)}` : `${n} scrolls of ${words(item.type)}`;
      const base = n === 1 ? `a scroll labelled ${label}` : `${n} scrolls labelled ${label}`;
      return called ? `${base} called ${called}` : base;
    }
    case 'wand': {
      if (known) return `a wand of ${words(item.type)} (${item.charges})`;
      const base = article(`${k.appearances.wand[item.type]} wand`);
      return called ? `${base} called ${called}` : base;
    }
    case 'ring': {
      if (known) return `a ring of ${words(item.type)}${item.amount ? ` ${signed(item.amount)}` : ''}`;
      const base = article(`${k.appearances.ring[item.type]} ring`);
      return called ? `${base} called ${called}` : base;
    }
    case 'gem': {
      const colour = ITEMS.gems[item.type].colour;
      if (known) return n === 1 ? article(item.type) : `${n} ${item.type === 'topaz' ? 'topazes' : `${item.type}s`}`;
      return n === 1 ? article(`${colour} stone`) : `${n} ${colour} stones`;
    }
    case 'glass':
      if (known) return n === 1 ? `a piece of ${item.type} glass` : `${n} pieces of ${item.type} glass`;
      return n === 1 ? article(`${item.type} stone`) : `${n} ${item.type} stones`;
    case 'rock':
      return plural(n, 'a rock', 'rocks');
    case 'ammo': {
      const name = WEAPONS.ammunition[item.type].name;
      return n === 1 ? article(name) : `${n} ${name}s`;
    }
    case 'touchstone':
      return 'a touchstone';
    case 'amulet':
      return 'the Amulet of Yoblled';
  }
}

export function itemName(item: Item, k: Knowledge): ItemName {
  return { uid: item.uid, shown: shownName(item, k), real: realName(item) };
}
