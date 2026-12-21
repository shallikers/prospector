import type { GameEvent } from '../rules/game/events';
import type { Game } from '../rules/game/game';
import type { Item } from '../rules/game/items';
import type { before } from './feedback';
import { MessageWriter } from './messages';

/**
 * The discovery card: what a turn taught the prospector, set out plainly.
 * It comes after drinking, reading or zapping something, and whenever an
 * item is identified: by wielding or wearing it, by a scroll of identify,
 * by smithing, or a stone sorted from glass. This holds no DOM, so it is
 * tested like the rules.
 */
export interface Discovery {
  /** The item the card is about, as it was before the turn, for its picture. Undefined if none is known. */
  readonly item: Item | undefined;
  /** A picture when the card is not about an item, such as "obelisk". */
  readonly picture?: string;
  /** What it is, or what it still looks like, such as "Potion of speed". */
  readonly title: string;
  /** Something was learned for the first time, so the card shows LEARNED. */
  readonly learned: boolean;
  /** What happened, in plain words. */
  readonly lines: readonly string[];
  /** An item of the same unknown kind still in the bag, which the player may give a name. */
  readonly nameable: number | undefined;
}

/** How an item names itself when it is the subject of a card: one of it, with a capital, and no article. */
function title(game: Game, it: Item): string {
  const name = game.name({ ...it, count: 1 } as Item).shown.replace(/^(a|an|the) /i, '');
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}

/** Ways of learning an item that the card's own title already shows. */
const SELF = new Set(['drinking it', 'reading it', 'zapping it', 'wielding it', 'wearing it']);

/** The events a card tells in plain words. */
function told(e: GameEvent): boolean {
  switch (e.kind) {
    case 'effect':
      return e.who === undefined || e.who === 'prospector';
    case 'statChanged':
    case 'gemSorted':
    case 'cursedStuck':
      return true;
    case 'healed':
    case 'condition':
    case 'teleported':
    case 'damaged':
      return e.who === 'prospector';
    case 'identified':
      return !SELF.has(e.how);
    default:
      return false;
  }
}

/** The card for reading an obelisk: its gift, and what the gift changed. */
function obeliskCard(game: Game, events: readonly GameEvent[]): Discovery | null {
  const read = events.find((e) => e.kind === 'obeliskRead');
  if (!read || read.kind !== 'obeliskRead') return null;
  const lines = new MessageWriter(game).describe(
    events.filter((e) => e.kind === 'obeliskRead' || e.kind === 'statChanged' || e.kind === 'skillImproved' || e.kind === 'identified'),
  );
  const gift = { skill: 'a skill grows', stat: 'a stat grows', knowledge: 'knowledge' }[read.gift];
  return { item: undefined, picture: 'obelisk', title: `Obelisk: ${gift}`, learned: read.gift === 'knowledge', lines, nameable: undefined };
}

/** The card for a turn, or null if the turn found nothing out and used nothing. */
export function discoveryFor(game: Game, events: readonly GameEvent[], was: ReturnType<typeof before>): Discovery | null {
  const obelisk = obeliskCard(game, events);
  if (obelisk) return obelisk;
  const used = events.find((e) => e.kind === 'used' && (e.how === 'drink' || e.how === 'read' || e.how === 'zap'));
  const learned = events.some((e) => e.kind === 'identified' || e.kind === 'gemSorted');
  const stuck = events.some((e) => e.kind === 'cursedStuck');
  if (!used && !learned && !stuck) return null;
  // The subject: what was used, or else what was put on, or else the stone that was sorted.
  const uid = (() => {
    for (const e of events) if (e.kind === 'used') return e.item.uid;
    for (const e of events) if (e.kind === 'equipped' || e.kind === 'cursedStuck' || e.kind === 'gemSorted') return e.item.uid;
    return undefined;
  })();
  const live = uid === undefined ? undefined : game.prospector.bag.find((i) => i.uid === uid);
  const item = live ?? (uid === undefined ? undefined : was.bag.get(uid));
  const firstIdentified = events.find((e) => e.kind === 'identified');
  const heading = item ? title(game, item) : firstIdentified?.kind === 'identified' ? `${firstIdentified.what.charAt(0).toUpperCase()}${firstIdentified.what.slice(1)}` : 'Something new';
  const lines = new MessageWriter(game).describe(events.filter(told));
  const stillUnknown = item !== undefined && ['potion', 'scroll', 'wand', 'ring'].includes(item.kind) && !game.isKnown(item);
  if (used && lines.length === 0) lines.push(stillUnknown ? 'Nothing obvious happened.' : 'Nothing more happened.');
  // A weapon or armour learned by putting it on: say what it turned out to be.
  if (!used && lines.length === 0 && live && (live.kind === 'weapon' || live.kind === 'armour' || live.kind === 'shield') && live.known) {
    const plus = live.enchantment >= 0 ? `+${live.enchantment}` : String(live.enchantment);
    lines.push(live.kind === 'weapon' ? `Quality ${live.quality}, enchantment ${plus}.` : `Enchantment ${plus}.`);
    if (live.cursed) lines.push('It is cursed, and will not come off.');
  }
  // Naming needs one of the kind still in the bag.
  const nameable = stillUnknown ? game.prospector.bag.find((i) => i.kind === item.kind && i.type === item.type)?.uid : undefined;
  return { item, title: heading, learned, lines, nameable };
}
