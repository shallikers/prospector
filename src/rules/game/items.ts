import type { SeededRandom } from '../../core/random';
import {
  ARMOUR,
  ARMOUR_IDS,
  type ArmourId,
  GEM_IDS,
  type GemId,
  ITEMS,
  POTION_IDS,
  type PotionId,
  type Quality,
  RING_IDS,
  type RingId,
  SCROLL_IDS,
  type ScrollId,
  SHIELD_IDS,
  type ShieldId,
  WAND_IDS,
  type WandId,
  WEAPONS,
  WEAPON_IDS,
  type WeaponId,
  weapon,
} from './data';
import { between, chance, lerpTable, shuffled, weighted } from './dice';

/**
 * Items: what they are, how they are made, and how they look before they are
 * known. An item is a plain object. Things of the same kind stack in one
 * bag slot.
 */

export type ItemKind =
  | 'weapon'
  | 'armour'
  | 'shield'
  | 'potion'
  | 'scroll'
  | 'wand'
  | 'ring'
  | 'gem'
  | 'glass'
  | 'rock'
  | 'ammo'
  | 'touchstone'
  | 'amulet';

interface ItemBase {
  /** Unique within a game. */
  readonly uid: number;
  count: number;
  /** The prospector put it down. Autopickup leaves it; picking it up again clears this. */
  dropped?: boolean;
}

export interface WeaponItem extends ItemBase {
  readonly kind: 'weapon';
  readonly type: WeaponId;
  quality: Quality;
  enchantment: number;
  sharpness: number;
  balance: number;
  /** Quality and enchantment are known, by Smithing or by wielding it. */
  known: boolean;
  /** Found with a negative enchantment: cannot be put down until a scroll of remove curse. */
  cursed: boolean;
  /** The monster kind this weapon is deadly against: double damage. */
  baneOf?: string;
}
export interface ArmourItem extends ItemBase {
  readonly kind: 'armour';
  readonly type: ArmourId;
  enchantment: number;
  known: boolean;
  cursed: boolean;
}
export interface ShieldItem extends ItemBase {
  readonly kind: 'shield';
  readonly type: ShieldId;
  enchantment: number;
  known: boolean;
  cursed: boolean;
}
export interface PotionItem extends ItemBase {
  readonly kind: 'potion';
  readonly type: PotionId;
}
export interface ScrollItem extends ItemBase {
  readonly kind: 'scroll';
  readonly type: ScrollId;
}
export interface WandItem extends ItemBase {
  readonly kind: 'wand';
  readonly type: WandId;
  charges: number;
  recharged: number;
  /** A wand with no charges can be tried once more, then it crumbles. */
  wrested: boolean;
}
export interface RingItem extends ItemBase {
  readonly kind: 'ring';
  readonly type: RingId;
  /** The ring's amount, where it has one. Negative means cursed. */
  amount: number;
  cursed: boolean;
}
export interface GemItem extends ItemBase {
  readonly kind: 'gem';
  readonly type: GemId;
}
export interface GlassItem extends ItemBase {
  readonly kind: 'glass';
  /** Glass is named by its colour. */
  readonly type: string;
}
export interface SimpleItem extends ItemBase {
  readonly kind: 'rock' | 'touchstone' | 'amulet';
  readonly type: 'rock' | 'touchstone' | 'amulet';
}
export interface AmmoItem extends ItemBase {
  readonly kind: 'ammo';
  readonly type: 'arrow' | 'shot';
}

export type Item =
  | WeaponItem
  | ArmourItem
  | ShieldItem
  | PotionItem
  | ScrollItem
  | WandItem
  | RingItem
  | GemItem
  | GlassItem
  | SimpleItem
  | AmmoItem;

/**
 * Whether an item is cursed, so it cannot be put down once worn or wielded.
 * Gear found with a negative enchantment starts cursed. A scroll of remove
 * curse lifts the curse but leaves the enchantment as it is.
 */
export function isCursed(item: Item): boolean {
  if (item.kind === 'weapon' || item.kind === 'armour' || item.kind === 'shield' || item.kind === 'ring') return item.cursed;
  return false;
}

/** Whether two items stack in one bag slot. */
export function stacks(a: Item, b: Item): boolean {
  if (a.kind !== b.kind || a.type !== b.type) return false;
  return ['potion', 'scroll', 'gem', 'glass', 'rock', 'ammo'].includes(a.kind);
}

/** The colour of a stone, gem or glass. */
export function stoneColour(item: GemItem | GlassItem): string {
  return item.kind === 'gem' ? ITEMS.gems[item.type].colour : item.type;
}

/**
 * How unknown items look in this game. Appearances are shuffled once per
 * game from the seed, as in Hack.
 */
export class Appearances {
  readonly potion: Readonly<Record<PotionId, string>>;
  readonly scroll: Readonly<Record<ScrollId, string>>;
  readonly wand: Readonly<Record<WandId, string>>;
  readonly ring: Readonly<Record<RingId, string>>;

  constructor(random: SeededRandom) {
    this.potion = assign(random, POTION_IDS, ITEMS.potionLooks);
    this.scroll = assign(random, SCROLL_IDS, ITEMS.scrollLabels);
    this.wand = assign(random, WAND_IDS, ITEMS.wandLooks);
    this.ring = assign(random, RING_IDS, ITEMS.ringLooks);
  }
}

function assign<K extends string>(random: SeededRandom, ids: readonly K[], looks: readonly string[]): Record<K, string> {
  const order = shuffled(random, looks);
  if (order.length < ids.length) throw new Error('Not enough appearances for every type');
  return Object.fromEntries(ids.map((id, i) => [id, order[i]])) as Record<K, string>;
}

/** Hands out unique ids for items. */
export class ItemFactory {
  /** Shared with every factory made by withRandom, so ids stay unique. */
  readonly #counter: { next: number };
  readonly #random: SeededRandom;

  constructor(random: SeededRandom, counter: { next: number } = { next: 1 }) {
    this.#random = random;
    this.#counter = counter;
  }

  /** The same factory, numbering on from the same ids, drawing on another random stream. */
  withRandom(random: SeededRandom): ItemFactory {
    return new ItemFactory(random, this.#counter);
  }

  uid(): number {
    return this.#counter.next++;
  }

  /** Carry on numbering from a saved game. */
  resume(next: number): void {
    this.#counter.next = Math.max(this.#counter.next, next);
  }

  get nextUid(): number {
    return this.#counter.next;
  }

  weapon(type: WeaponId, depth: number, fixed?: Partial<Pick<WeaponItem, 'quality' | 'enchantment' | 'known'>>): WeaponItem {
    const def = weapon(type);
    const enchantment = fixed?.enchantment ?? this.#enchantment(WEAPONS.foundEnchantment);
    return {
      uid: this.uid(),
      kind: 'weapon',
      type,
      count: 1,
      quality: fixed?.quality ?? this.#quality(depth),
      enchantment,
      sharpness: def.sharpness,
      balance: def.balance,
      known: fixed?.known ?? false,
      cursed: enchantment < 0,
    };
  }

  armour(type: ArmourId, fixed?: Partial<Pick<ArmourItem, 'enchantment' | 'known'>>): ArmourItem {
    const enchantment = fixed?.enchantment ?? this.#enchantment(ARMOUR.foundEnchantment);
    return { uid: this.uid(), kind: 'armour', type, count: 1, enchantment, known: fixed?.known ?? false, cursed: enchantment < 0 };
  }

  shield(type: ShieldId, fixed?: Partial<Pick<ShieldItem, 'enchantment' | 'known'>>): ShieldItem {
    const enchantment = fixed?.enchantment ?? this.#enchantment(ARMOUR.foundEnchantment);
    return { uid: this.uid(), kind: 'shield', type, count: 1, enchantment, known: fixed?.known ?? false, cursed: enchantment < 0 };
  }

  potion(type: PotionId, count = 1): PotionItem {
    return { uid: this.uid(), kind: 'potion', type, count };
  }

  scroll(type: ScrollId, count = 1): ScrollItem {
    return { uid: this.uid(), kind: 'scroll', type, count };
  }

  wand(type: WandId): WandItem {
    const charges = between(this.#random, ITEMS.wands[type].charges as [number, number]);
    return { uid: this.uid(), kind: 'wand', type, count: 1, charges, recharged: 0, wrested: false };
  }

  ring(type: RingId): RingItem {
    const def = ITEMS.rings[type] as { range?: [number, number]; cursedChance: number; cursedRange?: [number, number] };
    const cursed = chance(this.#random, def.cursedChance);
    let amount = 0;
    if (cursed && def.cursedRange) amount = between(this.#random, def.cursedRange);
    else if (def.range) amount = between(this.#random, def.range);
    return { uid: this.uid(), kind: 'ring', type, count: 1, amount, cursed };
  }

  gem(type: GemId, count = 1): GemItem {
    return { uid: this.uid(), kind: 'gem', type, count };
  }

  glass(colour: string, count = 1): GlassItem {
    return { uid: this.uid(), kind: 'glass', type: colour, count };
  }

  rock(count = 1): SimpleItem {
    return { uid: this.uid(), kind: 'rock', type: 'rock', count };
  }

  touchstone(): SimpleItem {
    return { uid: this.uid(), kind: 'touchstone', type: 'touchstone', count: 1 };
  }

  amulet(): SimpleItem {
    return { uid: this.uid(), kind: 'amulet', type: 'amulet', count: 1 };
  }

  ammo(type: 'arrow' | 'shot', count?: number): AmmoItem {
    const bundle = WEAPONS.ammunition[type].bundle as [number, number];
    return { uid: this.uid(), kind: 'ammo', type, count: count ?? between(this.#random, bundle) };
  }

  /** A random potion type found at this depth, by how common each is. */
  randomPotion(depth: number): PotionItem {
    return this.potion(pickByDepth(this.#random, ITEMS.potions, depth));
  }

  randomScroll(depth: number): ScrollItem {
    return this.scroll(pickByDepth(this.#random, ITEMS.scrolls, depth));
  }

  randomWand(depth: number): WandItem {
    return this.wand(pickByDepth(this.#random, ITEMS.wands, depth));
  }

  randomRing(depth: number): RingItem {
    return this.ring(pickByDepth(this.#random, ITEMS.rings, depth));
  }

  randomWeapon(depth: number): WeaponItem {
    return this.weapon(pickByDepth(this.#random, WEAPONS.weapons, depth), depth);
  }

  randomArmourOrShield(depth: number): ArmourItem | ShieldItem {
    if (chance(this.#random, ARMOUR.shareOfShields)) return this.shield(pickByDepth(this.#random, ARMOUR.shields, depth));
    return this.armour(pickByDepth(this.#random, ARMOUR.armour, depth));
  }

  /** A stone: glass with the depth's share, otherwise a gem found at this depth. Glass copies a gem's colour. */
  randomStone(depth: number): GemItem | GlassItem {
    const gem = pickGem(this.#random, depth);
    const glassShare = lerpTable(ITEMS.glassShare, depth);
    if (chance(this.#random, glassShare)) return this.glass(ITEMS.gems[gem].colour);
    return this.gem(gem);
  }

  #quality(depth: number): Quality {
    const row = WEAPONS.qualityByDepth.find((r) => depth <= r.upTo) ?? WEAPONS.qualityByDepth[WEAPONS.qualityByDepth.length - 1]!;
    return weighted(this.#random, [
      ['crude', row.crude],
      ['plain', row.plain],
      ['fine', row.fine],
      ['masterwork', row.masterwork],
    ]);
  }

  #enchantment(table: { zero: number; plus: number; minus: number; plusRange: number[]; minusRange: number[] }): number {
    const which = weighted(this.#random, [
      ['zero', table.zero],
      ['plus', table.plus],
      ['minus', table.minus],
    ]);
    if (which === 'zero') return 0;
    return between(this.#random, (which === 'plus' ? table.plusRange : table.minusRange) as [number, number]);
  }
}

/** Whether any type in a table is found at or above this depth. */
export function foundBy(table: Readonly<Record<string, { readonly firstFound: number }>>, depth: number): boolean {
  return Object.values(table).some((def) => def.firstFound <= depth);
}

/** Pick a type by how common it is, among those first found at or above this depth. */
export function pickByDepth<K extends string>(
  random: SeededRandom,
  table: Readonly<Record<K, { readonly howCommon: number; readonly firstFound: number }>>,
  depth: number,
): K {
  const options = (Object.entries(table) as [K, { howCommon: number; firstFound: number }][])
    .filter(([, def]) => def.firstFound <= depth)
    .map(([id, def]) => [id, def.howCommon] as const);
  return weighted(random, options);
}

/** Gems are equally likely among those found at this depth. */
function pickGem(random: SeededRandom, depth: number): GemId {
  const options = GEM_IDS.filter((id) => ITEMS.gems[id].firstFound <= depth);
  return options[random.int(0, options.length - 1)]!;
}

export { ARMOUR_IDS, SHIELD_IDS, WEAPON_IDS };
