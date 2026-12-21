import type { GameInput } from '../input/gameInput';
import type { Message } from '../play/messages';
import { shownHealth } from '../rules/game/creature';
import type { Game } from '../rules/game/game';
import { FEEDBACK } from '../play/feedback';
import { experienceFor } from '../rules/game/prospector';
import type { Direction } from '../rules/grid';
import { itemColour } from './colours';
import { icon, itemIcon } from './icons';
import { LIST_KEYS, countFor, type ItemKey, type ItemKeys } from './itemKeys';
import type { Here } from './here';

/**
 * The console under the map: the status plate, the message log, the
 * action bar and the direction pad. Its keys push in when pressed. It
 * only shows things and reports presses; the controller decides what they do.
 */

export type BarKey = ItemKey | 'bag' | 'look' | 'rest' | 'menu';

interface BarSpec {
  readonly id: BarKey;
  readonly word: string;
  readonly icon: string;
  /** The keyboard key that does the same, shown in the key's corner. */
  readonly letter?: string;
}

/**
 * The action bar, in order: a 3 by 3 block beside the pad. Weapons, armour
 * and rings are changed in the bag; searching is the pad's middle key.
 */
const BAR: readonly BarSpec[] = [
  { id: 'potion', word: 'POTION', icon: 'potion' },
  { id: 'scroll', word: 'SCROLL', icon: 'scroll' },
  { id: 'wand', word: 'WAND', icon: 'wand' },
  { id: 'throw', word: 'THROW', icon: 'throw', letter: 't' },
  { id: 'fire', word: 'FIRE', icon: 'fire', letter: 'f' },
  { id: 'bag', word: 'BAG', icon: 'bag', letter: 'i' },
  { id: 'look', word: 'LOOK', icon: 'look', letter: ';' },
  { id: 'rest', word: 'REST', icon: 'rest', letter: 'h' },
  { id: 'menu', word: 'MENU', icon: 'menu' },
];

/** The direction pad: a 3 by 3 grid of the movement keys. The middle key does what suits the square: pick up, stairs, obelisk or search. */
const PAD: readonly { readonly direction: Direction | null; readonly letter: string; readonly turn: number }[] = [
  { direction: 'northwest', letter: 'q', turn: -45 },
  { direction: 'north', letter: 'w', turn: 0 },
  { direction: 'northeast', letter: 'e', turn: 45 },
  { direction: 'west', letter: 'a', turn: -90 },
  { direction: null, letter: '↵', turn: 0 },
  { direction: 'east', letter: 'd', turn: 90 },
  { direction: 'southwest', letter: 'z', turn: -135 },
  { direction: 'south', letter: 'x', turn: 180 },
  { direction: 'southeast', letter: 'c', turn: 135 },
];

/** How many messages the log plate shows. The full log is kept for the history. */
const SHOWN = 5;
const RISK_WORDS = { safe: 'Safe', risky: 'Risky', veryRisky: 'Very risky' } as const;

/** What a console key reports through the input layer: "bar:<key>", "pad:<direction>", "pad:here", "log" or "status". */
export type ConsoleButton =
  | { readonly kind: 'bar'; readonly key: BarKey }
  | { readonly kind: 'pad'; readonly direction: Direction | null }
  | { readonly kind: 'log' }
  | { readonly kind: 'status' };

export function consoleButton(name: string): ConsoleButton | null {
  const [kind, which = ''] = name.split(':');
  if (kind === 'bar' && BAR.some((b) => b.id === which)) return { kind: 'bar', key: which as BarKey };
  if (kind === 'pad') {
    const spec = PAD.find((p) => (p.direction ?? 'here') === which);
    return spec ? { kind: 'pad', direction: spec.direction } : null;
  }
  if (kind === 'status') return { kind: 'status' };
  return kind === 'log' ? { kind: 'log' } : null;
}

export class Console {
  /** Every message this run, for the history. */
  readonly history: Message[] = [];
  readonly #status: HTMLElement;
  /** The prospector's lasting conditions, in the bottom right of the map. */
  readonly #conditions: HTMLElement;
  readonly #messages: HTMLElement;
  readonly #keys = new Map<BarKey, HTMLElement>();
  #middle: HTMLElement | null = null;
  #middleIcon = '';
  #newFrom = 0;

  /** The console's keys report their presses through the input layer, as every other input does. */
  constructor(root: { status: HTMLElement; conditions: HTMLElement; log: HTMLElement; messages: HTMLElement; actions: HTMLElement; pad: HTMLElement }, input: GameInput) {
    this.#status = root.status;
    this.#conditions = root.conditions;
    this.#messages = root.messages;
    for (const spec of BAR) {
      const key = consoleKey(spec.word, spec.icon, spec.letter);
      key.dataset.key = spec.id;
      input.key(key, `bar:${spec.id}`);
      root.actions.append(key);
      this.#keys.set(spec.id, key);
    }
    for (const spec of PAD) {
      const key = consoleKey('', spec.direction ? 'arrow' : 'wait', spec.letter);
      key.dataset.direction = spec.direction ?? 'here';
      key.setAttribute('aria-label', spec.direction ? `Move ${spec.direction}` : 'Search');
      const svg = key.querySelector<SVGElement>('.icon');
      if (svg && spec.direction) svg.style.transform = `rotate(${spec.turn}deg)`;
      input.key(key, `pad:${spec.direction ?? 'here'}`);
      root.pad.append(key);
      if (!spec.direction) {
        this.#middle = key;
        this.#middleIcon = 'wait';
      }
    }
    // The strip is a real button, so Enter and Space press it, and a screen reader reads its values.
    input.key(root.status, 'status');
    root.log.tabIndex = 0;
    root.log.setAttribute('role', 'button');
    root.log.setAttribute('aria-label', 'Message log: open Messages');
    input.key(root.log, 'log');
  }

  /** Start a new run's log. */
  clear(): void {
    this.history.length = 0;
    this.#newFrom = 0;
    this.#drawLog();
  }

  /** Add the messages from one turn. They show bright until the next turn. */
  say(messages: readonly Message[]): void {
    this.#newFrom = this.history.length;
    this.history.push(...messages);
    this.#drawLog();
  }

  /** Show that a key is waiting for a target, or not. */
  setActive(key: BarKey | null): void {
    for (const [id, el] of this.#keys) el.classList.toggle('active', id === key);
  }

  /** Show on the middle pad key what a press will do now. */
  setHere(here: Pick<Here, 'icon' | 'label'>): void {
    const key = this.#middle;
    if (!key) return;
    key.setAttribute('aria-label', here.label);
    key.title = here.label;
    key.dataset.here = here.icon;
    if (this.#middleIcon === here.icon) return;
    this.#middleIcon = here.icon;
    key.querySelector('.icon')!.outerHTML = icon(here.icon);
  }

  /**
   * Draw everything. News marks the status strip when the Character or
   * Journal tab has something the player has not yet looked at.
   */
  update(game: Game, items: ItemKeys, news = false): void {
    this.#drawStatus(game, news);
    for (const spec of BAR) {
      const el = this.#keys.get(spec.id)!;
      const count = el.querySelector<HTMLElement>('.count')!;
      if (isItemKey(spec.id) && LIST_KEYS.includes(spec.id)) {
        // A list key shows how many it holds; a tap lists them all.
        const n = countFor(spec.id, game);
        el.classList.toggle('none', n === 0);
        count.textContent = n > 0 ? String(n) : '';
        el.title = n > 0 ? `${spec.word.toLowerCase()}: choose one` : `No ${spec.word.toLowerCase()}`;
      } else if (isItemKey(spec.id)) {
        const shown = items.shown(spec.id, game);
        const n = countFor(spec.id, game);
        el.classList.toggle('none', !shown);
        count.textContent = n > 0 ? String(n) : '';
        el.querySelector('.icon')!.outerHTML = icon(shown ? itemIcon(shown.kind, shown.type) : spec.icon, shown ? itemColour(shown, game) : undefined);
        el.title = shown ? `${spec.word.toLowerCase()}: ${game.name(shown).shown}` : `No ${spec.word.toLowerCase()}`;
      } else if (spec.id === 'rest') {
        const risk = game.restRisk();
        el.dataset.risk = risk.word;
        count.textContent = '';
        el.title = `Rest: ${RISK_WORDS[risk.word]}`;
        el.querySelector('.word')!.textContent = risk.word === 'safe' ? 'REST' : risk.word === 'risky' ? 'RISKY' : 'V.RISKY';
      }
    }
  }

  /**
   * The status strip: health, level and experience on one line. A tap opens
   * the character. The prospector's conditions, such as BLIND, last for a
   * while, so they sit in the bottom right of the map, away from the
   * prospector, where only passing words appear.
   */
  #drawStatus(game: Game, news: boolean): void {
    const p = game.prospector;
    const health = shownHealth(p.health);
    const most = shownHealth(p.maxHealth);
    const fraction = most > 0 ? Math.max(0, Math.min(1, p.health / p.maxHealth)) : 0;
    const c = p.conditions;
    const conditions = [
      c.asleep > 0 && 'ASLEEP',
      c.paralysed > 0 && 'PARALYSED',
      c.stunned > 0 && 'STUNNED',
      c.confused > 0 && 'CONFUSED',
      c.blind > 0 && 'BLIND',
      c.hallucinating > 0 && 'SEEING THINGS',
      c.levitating > 0 && 'FLOATING',
      c.inPit > 0 && 'IN A PIT',
      c.heldBy && 'HELD',
      c.swallowedBy && 'SWALLOWED',
      c.bleeds.length > 0 && 'BLEEDING',
    ].filter(Boolean);
    this.#status.classList.toggle('news', news);
    this.#status.innerHTML = `
      <span class="row"><span class="label">HP</span><span class="bar${fraction < FEEDBACK.lowHealth ? ' low' : ''}"><span style="width:${(fraction * 100).toFixed(1)}%"></span></span><span class="num">${health}/${most}</span><span>LV <span class="num">${p.level}</span></span><span>XP <span class="num">${p.experience}/${experienceFor(p.level + 1)}</span></span>${news ? '<span class="new">NEW</span>' : ''}</span>`;
    // Rebuilt only when the conditions change, so a screen reader hears each once.
    const said = conditions.join(' ');
    if (this.#conditions.dataset.said === said) return;
    this.#conditions.dataset.said = said;
    this.#conditions.replaceChildren(
      ...conditions.map((word) => {
        const tag = document.createElement('span');
        tag.textContent = String(word);
        return tag;
      }),
    );
  }

  #drawLog(): void {
    const from = Math.max(0, this.history.length - SHOWN);
    this.#messages.replaceChildren(
      ...this.history.slice(from).map((m, i) => {
        const li = document.createElement('li');
        li.textContent = shortText(m.text);
        li.className = `${m.tone}${from + i >= this.#newFrom ? ' new' : ''}`;
        return li;
      }),
    );
  }
}

function isItemKey(id: BarKey): id is ItemKey {
  return id !== 'bag' && id !== 'look' && id !== 'rest' && id !== 'menu';
}


/**
 * A message as the log plate shows it: the words without the dice rolls in
 * brackets at the end, so lines fit. The Messages tab shows them whole.
 */
export function shortText(text: string): string {
  return text.replace(/\s*\[[^\]]*\]\s*$/, '');
}

/** A console key: an icon, a word, its keyboard letter and a count. */
export function consoleKey(word: string, iconName: string, letter?: string): HTMLButtonElement {
  const key = document.createElement('button');
  key.type = 'button';
  key.className = 'key';
  key.innerHTML = `<span class="letter">${letter ?? ''}</span><span class="count"></span>${icon(iconName)}${word ? `<span class="word">${word}</span>` : ''}`;
  return key;
}
