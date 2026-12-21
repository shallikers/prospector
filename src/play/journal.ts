import { shownHealth } from '../rules/game/creature';
import { ITEMS, PROSPECTOR, SKILL_NAMES, STAT_NAMES, type SkillName, type StatName } from '../rules/game/data';
import type { Game } from '../rules/game/game';
import { armourReduction, attackNumbers, defenceNumbers, experienceFor, skillTotal, stat, wielding } from '../rules/game/prospector';
import { MONSTERS, SPECIALS, inWords } from '../rules/monsterStats';
import { skillWords } from './messages';

/**
 * What the Character and Journal tabs show, worked out from the game as
 * the prospector knows it. This holds no DOM, so it is tested like the
 * rules. "Improved" means since the run began.
 */

export interface StatLine {
  readonly name: StatName;
  /** As it stands now, boosts and rings included. */
  readonly now: number;
  /** How much it has risen since the run began, from use, obelisks and potions. */
  readonly gained: number;
}

export interface SkillLine {
  readonly name: SkillName;
  readonly words: string;
  readonly base: number;
  readonly learned: number;
  readonly total: number;
  /** How much base plus learned has risen since the run began. */
  readonly gained: number;
}

export interface CharacterSheet {
  readonly level: number;
  readonly experience: number;
  readonly nextLevel: number;
  readonly health: number;
  readonly mostHealth: number;
  readonly deepest: number;
  readonly stats: readonly StatLine[];
  readonly attack: { readonly base: number; readonly learned: number; readonly weapon: string };
  readonly defence: { readonly base: number; readonly learned: number };
  readonly armour: number;
  readonly skills: readonly SkillLine[];
}

export function characterSheet(game: Game): CharacterSheet {
  const p = game.prospector;
  const w = wielding(p);
  const atk = attackNumbers(p, w);
  const def = defenceNumbers(p);
  const start: Readonly<Record<SkillName, readonly number[]>> = PROSPECTOR.skills.start;
  return {
    level: p.level,
    experience: p.experience,
    nextLevel: experienceFor(p.level + 1),
    health: shownHealth(p.health),
    mostHealth: shownHealth(p.maxHealth),
    deepest: p.deepest,
    stats: STAT_NAMES.map((name) => ({ name, now: stat(p, name), gained: Math.max(0, p.stats[name] - p.rolled[name]) })),
    attack: { base: atk.base, learned: atk.learned, weapon: w.def.name },
    defence: { base: def.base, learned: def.learned },
    armour: armourReduction(p),
    skills: SKILL_NAMES.map((name) => {
      const s = p.skills[name];
      const [base = 0, learned = 0] = start[name];
      return { name, words: skillWords(name), base: s.base, learned: s.learned, total: skillTotal(p, name), gained: Math.max(0, s.base + s.learned - base - learned) };
    }),
  };
}

/** One kind of item the journal knows: how it looks, and what it is or what the player calls it. */
export interface ItemEntry {
  /** The type, as "potion:healing", so the screen can mark what is new. */
  readonly id: string;
  readonly kind: 'potion' | 'scroll' | 'wand' | 'ring' | 'gem' | 'glass';
  /** The words its colour is taken from, such as "fizzy blue". */
  readonly looks: string;
  /** How it looks, such as "fizzy blue potion" or "scroll labelled ZELGO MER". */
  readonly appearance: string;
  /** What it is, such as "potion of healing", or the player's own name for it. */
  readonly is: string;
  readonly known: boolean;
}

const KINDS = ['potion', 'scroll', 'wand', 'ring', 'gem', 'glass'] as const;
type JournalKind = (typeof KINDS)[number];

const words = (id: string): string => id.replace(/([A-Z])/g, ' $1').toLowerCase();

/** The kinds of item identified this run, then those the player has named, each group in kind order. */
export function journalItems(game: Game): ItemEntry[] {
  const order = (e: ItemEntry): number => KINDS.indexOf(e.kind);
  const known: ItemEntry[] = [];
  for (const id of game.known) {
    const entry = itemEntry(game, id, true);
    if (entry) known.push(entry);
  }
  const named: ItemEntry[] = [];
  for (const [id, name] of game.called) {
    if (game.known.has(id)) continue;
    const entry = itemEntry(game, id, false, name);
    if (entry) named.push(entry);
  }
  return [...known.sort((a, b) => order(a) - order(b)), ...named.sort((a, b) => order(a) - order(b))];
}

function itemEntry(game: Game, id: string, known: boolean, called?: string): ItemEntry | null {
  const [kind, type = ''] = id.split(':') as [string, string];
  if (!(KINDS as readonly string[]).includes(kind)) return null;
  const k = kind as JournalKind;
  const a = game.appearances;
  const what = called ? `you call it "${called}"` : null;
  switch (k) {
    case 'potion': {
      const looks = a.potion[type as keyof typeof a.potion];
      return { id, kind: k, looks, appearance: `${looks} potion`, is: what ?? `potion of ${words(type)}`, known };
    }
    case 'scroll': {
      const label = a.scroll[type as keyof typeof a.scroll];
      return { id, kind: k, looks: 'scroll', appearance: `scroll labelled ${label}`, is: what ?? `scroll of ${words(type)}`, known };
    }
    case 'wand': {
      const looks = a.wand[type as keyof typeof a.wand];
      return { id, kind: k, looks, appearance: `${looks} wand`, is: what ?? `wand of ${words(type)}`, known };
    }
    case 'ring': {
      const looks = a.ring[type as keyof typeof a.ring];
      return { id, kind: k, looks, appearance: `${looks} ring`, is: what ?? `ring of ${words(type)}`, known };
    }
    case 'gem': {
      const looks = ITEMS.gems[type as keyof typeof ITEMS.gems].colour;
      return { id, kind: k, looks, appearance: `${looks} stone`, is: what ?? type, known };
    }
    case 'glass':
      return { id, kind: k, looks: type, appearance: `${type} stone`, is: what ?? 'worthless glass', known };
  }
}

/** One monster in the manual. What is known grows from meeting it to killing it. */
export interface MonsterEntry {
  readonly kind: string;
  readonly name: string;
  readonly letter: string;
  /** The level it was first seen on. */
  readonly metOn: number;
  readonly kills: number;
  /** What killing one teaches: how it fights, in words. Empty until one is killed. */
  readonly lore: readonly string[];
  /** How much it has hurt the prospector this run, in whole health. */
  readonly hurt: number;
}

const BLOW_WORDS = { slash: 'slashing', crush: 'crushing', pierce: 'piercing' } as const;

/** Every kind of monster seen this run, in the order they were met. */
export function monsterManual(game: Game): MonsterEntry[] {
  const r = game.record;
  return [...r.met.entries()]
    .sort((a, b) => a[1].turn - b[1].turn)
    .map(([kind, met]) => {
      const def = MONSTERS[kind];
      const kills = r.kills.get(kind) ?? 0;
      const lore: string[] = [];
      if (def && kills > 0) {
        lore.push(`${inWords(def).charAt(0).toUpperCase()}${inWords(def).slice(1)}.`);
        lore.push(def.damage === 'none' ? 'Its blows do no harm.' : `Its blows: ${def.damage}, ${BLOW_WORDS[def.kind]}.`);
        for (const s of def.specials) lore.push(`${SPECIALS[s] ?? s}.`);
        if (def.note) lore.push(`${def.note}.`);
      }
      return {
        kind,
        name: def?.name ?? kind,
        letter: def?.letter ?? '?',
        metOn: met.depth,
        kills,
        lore,
        hurt: Math.round(r.damageTaken.get(kind) ?? 0),
      };
    });
}

export type BookTab = 'bag' | 'character' | 'journal' | 'messages';

/** The journal's entries as keys, so the screen can tell what is new: an item type, a monster met, a monster killed. */
export function journalKeys(game: Game): string[] {
  const keys = journalItems(game).map((e) => `${e.id}${e.known ? '' : ':named'}`);
  for (const [kind] of game.record.met) keys.push(`met:${kind}`);
  // A kill counts only for a kind in the manual: one killed unseen, as while blind, has no entry to show.
  for (const [kind, n] of game.record.kills) if (n > 0 && game.record.met.has(kind)) keys.push(`killed:${kind}`);
  return keys;
}

/** How much each stat and skill has improved since the run began, by name. */
function gains(game: Game): Map<string, number> {
  const sheet = characterSheet(game);
  return new Map([...sheet.stats, ...sheet.skills].map((s) => [s.name, s.gained]));
}

/**
 * What the player has looked at on the Character and Journal tabs this
 * run, so the screen can mark what is new since: on the status strip, on
 * the tabs, and beside each new journal entry.
 */
export class Noticed {
  /** The improvement of each stat and skill when the player last looked. A loss, such as a drained stat, is not news. */
  readonly #character = new Map<string, number>();
  readonly #journal = new Set<string>();

  /** The journal keys not yet looked at. */
  newInJournal(game: Game): Set<string> {
    return new Set(journalKeys(game).filter((k) => !this.#journal.has(k)));
  }

  /** Whether the Character tab has an improvement not yet looked at. */
  newInCharacter(game: Game): boolean {
    for (const [name, gained] of gains(game)) if (gained > (this.#character.get(name) ?? 0)) return true;
    return false;
  }

  /** Whether either tab has something new, for the mark on the status strip. */
  any(game: Game): boolean {
    return this.newInCharacter(game) || this.newInJournal(game).size > 0;
  }

  /** At the start of a run, what is already known, such as the scroll of identify, is not news. Monsters in view on arrival still are. */
  startOf(game: Game): void {
    for (const e of journalItems(game)) this.#journal.add(`${e.id}${e.known ? '' : ':named'}`);
  }

  /** The player has looked at a tab. */
  look(tab: BookTab, game: Game): void {
    if (tab === 'character') for (const [name, gained] of gains(game)) this.#character.set(name, gained);
    if (tab === 'journal') for (const k of journalKeys(game)) this.#journal.add(k);
  }
}
