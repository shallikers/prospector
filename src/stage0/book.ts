import type { Message } from '../play/messages';
import { type BookTab, characterSheet, journalItems, monsterManual, type Noticed } from '../play/journal';
import type { Game } from '../rules/game/game';
import { type BagHandlers, bagPage } from './bag';
import { TILES, colourOfWords, monsterColour } from './colours';
import { shortText } from './console';
import { HALOS } from '../play/halos';
import { figureIcon, icon } from './icons';
import { letters } from './letters';
import type { Layer } from './overlays';

/**
 * The screen with four tabs: Bag, Character, Journal and Messages. It stays open
 * until it is closed with its Close button, Escape or a tap outside, so
 * the player can change gear and look around without leaving it. Left and
 * right arrows change tab. New things since the player last looked are
 * marked, and looking at a tab marks them seen.
 */

/** One tab's content. */
export interface Page {
  readonly body: HTMLElement;
  /** The words beside the title, such as how full the bag is. */
  readonly sub: string;
  readonly onKey?: (event: KeyboardEvent) => boolean;
  /** The item chosen in the bag, kept when the bag is drawn again. */
  readonly chosen?: () => number | undefined;
}

const TABS: readonly { readonly id: BookTab; readonly word: string }[] = [
  { id: 'bag', word: 'BAG' },
  { id: 'character', word: 'CHARACTER' },
  { id: 'journal', word: 'JOURNAL' },
  { id: 'messages', word: 'MESSAGES' },
];

const TITLES: Readonly<Record<BookTab, string>> = { bag: 'Bag', character: 'Character', journal: 'Journal', messages: 'Messages' };

const SHORT: Readonly<Record<string, string>> = { strength: 'STR', dexterity: 'DEX', constitution: 'CON', intelligence: 'INT', wisdom: 'WIS' };

export class Book {
  readonly #layer: Layer;
  readonly #noticed: Noticed;
  /** Every message this run, for the Messages tab. */
  readonly #history: () => readonly Message[];
  /** The halo colours learned this run, for the Journal. */
  readonly #halos: ReadonlySet<string>;
  /** Whether creatures are shown as pictures or as letters, as on the map. */
  readonly #pictures: () => boolean;
  #panel: HTMLElement | null = null;
  #game: Game | null = null;
  #handlers: BagHandlers | null = null;
  #tab: BookTab = 'bag';
  #page: Page | null = null;

  constructor(layer: Layer, noticed: Noticed, history: () => readonly Message[], halos: ReadonlySet<string>, pictures: () => boolean) {
    this.#halos = halos;
    this.#pictures = pictures;
    this.#layer = layer;
    this.#noticed = noticed;
    this.#history = history;
  }

  get open(): boolean {
    return this.#panel?.isConnected ?? false;
  }

  /** Open the screen at a tab. In the bag, an item can be chosen, and naming started for it. */
  show(tab: BookTab, game: Game, handlers: BagHandlers, uid?: number, naming = false): void {
    this.#game = game;
    this.#handlers = handlers;
    const book = document.createElement('div');
    book.className = 'book';
    const strip = document.createElement('div');
    strip.className = 'tabs';
    strip.setAttribute('role', 'tablist');
    for (const t of TABS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab';
      b.dataset.tab = t.id;
      b.setAttribute('role', 'tab');
      b.id = `book-tab-${t.id}`;
      b.setAttribute('aria-controls', 'book-page');
      b.innerHTML = `<span class="word">${t.word}</span><span class="dot" aria-hidden="true"></span>`;
      // A tap on the tab already open does nothing, so the chosen item is kept.
      b.addEventListener('click', () => {
        if (t.id !== this.#tab) this.#switch(t.id);
      });
      strip.append(b);
    }
    const page = document.createElement('div');
    page.className = 'page';
    page.id = 'book-page';
    // A page with nothing focusable in it, such as Messages, can still take focus, as the tabs pattern asks.
    page.tabIndex = 0;
    page.setAttribute('role', 'tabpanel');
    // The console's log already reads each message aloud, so this list does not.
    const said = document.createElement('ol');
    said.className = 'said';
    book.append(strip, page, said);
    this.#panel = this.#layer.panel(TITLES[tab], '', book, (event) => this.#key(event), () => {
      this.#panel = null;
      this.#page = null;
    });
    this.#panel.classList.add('book-panel');
    this.#switch(tab, uid, naming);
  }

  /** Draw the open tab again after the game has changed, and show what the turn said. */
  refresh(messages: readonly Message[] = []): void {
    if (!this.open) return;
    this.#switch(this.#tab, this.#page?.chosen?.(), false, true);
    const said = this.#panel!.querySelector('.said')!;
    // On the Messages tab the turn's lines are already at the end of the list.
    if (this.#tab === 'messages') return;
    said.replaceChildren(
      ...messages.map((m) => {
        const li = document.createElement('li');
        li.className = m.tone;
        li.textContent = shortText(m.text);
        return li;
      }),
    );
  }

  close(): void {
    if (this.open) this.#layer.close();
  }

  #key(event: KeyboardEvent): boolean {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p') {
      if (this.#tab !== 'messages') this.#switch('messages');
      return true;
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const at = TABS.findIndex((t) => t.id === this.#tab);
      const next = TABS[(at + (event.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length]!;
      this.#switch(next.id);
      return true;
    }
    if (this.#page?.onKey?.(event)) return true;
    return this.#scroll(event.key);
  }

  /** Scroll the page from the keyboard, as the open screen takes every key. */
  #scroll(key: string): boolean {
    const page = this.#panel?.querySelector<HTMLElement>('.page');
    if (!page) return false;
    const line = 3 * 18;
    const by: Readonly<Record<string, number>> = {
      ArrowUp: -line,
      ArrowDown: line,
      PageUp: -(page.clientHeight - 18),
      PageDown: page.clientHeight - 18,
      Home: -page.scrollHeight,
      End: page.scrollHeight,
    };
    const move = by[key];
    if (move === undefined) return false;
    page.scrollTop += move;
    return true;
  }

  /** Show a tab. A redraw keeps keyboard focus in the page, on the chosen item's first button, rather than the tab. */
  #switch(tab: BookTab, uid?: number, naming = false, redraw = false): void {
    const panel = this.#panel;
    const game = this.#game;
    if (!panel || !game || !this.#handlers) return;
    const changed = tab !== this.#tab;
    if (changed) panel.querySelector('.said')?.replaceChildren();
    this.#tab = tab;
    // What is new is worked out before this look marks it seen.
    const newJournal = this.#noticed.newInJournal(game);
    const newCharacter = this.#noticed.newInCharacter(game);
    const page =
      tab === 'bag'
        ? bagPage(game, this.#handlers, () => this.close(), uid, naming)
        : tab === 'character'
          ? characterPage(game)
          : tab === 'journal'
            ? journalPage(game, newJournal, this.#halos, this.#pictures())
            : messagesPage(this.#history());
    this.#page = page;
    this.#noticed.look(tab, game);
    const pageEl = panel.querySelector<HTMLElement>('.page')!;
    pageEl.replaceChildren(page.body);
    // The newest message is at the bottom, so Messages opens there. Another tab opens at its top.
    if (tab === 'messages') pageEl.scrollTop = pageEl.scrollHeight;
    else if (changed && !redraw) pageEl.scrollTop = 0;
    panel.querySelector('.head .title')!.replaceChildren(letters(TITLES[tab].toUpperCase()));
    panel.querySelector('.head .sub')!.textContent = page.sub;
    panel.setAttribute('aria-label', TITLES[tab]);
    panel.querySelector('.page')!.setAttribute('aria-labelledby', `book-tab-${tab}`);
    for (const b of panel.querySelectorAll<HTMLElement>('.tab')) {
      const id = b.dataset.tab as BookTab;
      b.classList.toggle('selected', id === tab);
      b.setAttribute('aria-selected', String(id === tab));
      b.tabIndex = id === tab ? 0 : -1;
      const fresh = id === 'character' ? newCharacter : id === 'journal' ? newJournal.size > 0 : false;
      b.classList.toggle('news', fresh && id !== tab);
    }
    // Focus can move only once the page is on screen: into the name box, onto the item's first button after a change, or to the tab.
    const focus = naming
      ? panel.querySelector<HTMLElement>('.detail input')
      : redraw
        ? (panel.querySelector<HTMLElement>('.detail .button') ?? panel.querySelector<HTMLElement>('.choice.selected'))
        : null;
    (focus ?? panel.querySelector<HTMLElement>(`.tab[data-tab="${tab}"]`))?.focus({ preventScroll: true });
  }
}

function section(title: string): HTMLElement {
  const h = document.createElement('h5');
  h.textContent = title;
  return h;
}

function line(text: string, className = ''): HTMLElement {
  const p = document.createElement('p');
  if (className) p.className = className;
  p.textContent = text;
  return p;
}

/** The Character tab: level and health, the stats, the fighting numbers and the skills, with what has improved this run in gold. */
function characterPage(game: Game): Page {
  const sheet = characterSheet(game);
  const body = document.createElement('div');
  body.className = 'sheet';
  const top = document.createElement('div');
  top.className = 'top';
  top.innerHTML = `<span>LEVEL <b>${sheet.level}</b></span><span>XP <b>${sheet.experience}/${sheet.nextLevel}</b></span><span>HEALTH <b>${sheet.health}/${sheet.mostHealth}</b></span><span>DEEPEST <b>${sheet.deepest}</b></span>`;
  body.append(top);

  body.append(section('STATS'));
  const stats = document.createElement('div');
  stats.className = 'stats';
  for (const s of sheet.stats) {
    const cell = document.createElement('div');
    cell.className = `stat${s.gained > 0 ? ' up' : ''}`;
    cell.innerHTML = `<span class="label">${SHORT[s.name] ?? s.name}</span><b>${s.now}</b>${s.gained > 0 ? `<span class="gain">+${s.gained}</span>` : ''}`;
    cell.title = s.name;
    stats.append(cell);
  }
  body.append(stats);

  body.append(section('FIGHTING'));
  body.append(line(`Attack ${sheet.attack.base} + ${sheet.attack.learned} learned, with ${sheet.attack.weapon}.`));
  body.append(line(`Defence ${sheet.defence.base} + ${sheet.defence.learned} learned. Armour takes ${sheet.armour} off each hit.`));

  body.append(section('SKILLS'));
  const table = document.createElement('table');
  table.className = 'skills';
  table.innerHTML = '<tr><th></th><th>BASE</th><th>LEARNED</th><th>TOTAL</th><th></th></tr>';
  for (const s of sheet.skills) {
    const tr = document.createElement('tr');
    if (s.gained > 0) tr.className = 'up';
    const cells = [s.words, String(s.base), String(s.learned), String(s.total), s.gained > 0 ? `+${s.gained}` : ''];
    cells.forEach((text, i) => {
      const td = document.createElement('td');
      td.textContent = text;
      if (i === 4) td.className = 'gain';
      tr.append(td);
    });
    table.append(tr);
  }
  body.append(table);
  body.append(line('Gold shows what has improved since the run began.', 'note'));
  return { body, sub: 'STATS AND SKILLS' };
}

/** The Journal tab: the kinds of item identified or named, and the monster manual. New entries since the last look are marked. */
function journalPage(game: Game, fresh: ReadonlySet<string>, halos: ReadonlySet<string>, pictures: boolean): Page {
  const body = document.createElement('div');
  body.className = 'journal';
  const items = journalItems(game);
  body.append(section('ITEMS'));
  if (items.length === 0) body.append(line('Nothing identified yet. Try things to learn what they are.', 'note'));
  for (const e of items) {
    const row = document.createElement('div');
    row.className = `entry${e.known ? '' : ' named'}`;
    const colour = e.kind === 'scroll' ? TILES.items.scroll : colourOfWords(e.looks);
    const isNew = fresh.has(`${e.id}${e.known ? '' : ':named'}`);
    row.innerHTML = `${icon(e.kind === 'glass' ? 'gem' : e.kind, colour)}<span class="looks"></span><span class="is"></span>${isNew ? '<span class="new">NEW</span>' : ''}`;
    row.querySelector('.looks')!.textContent = e.appearance;
    row.querySelector('.is')!.textContent = e.is;
    body.append(row);
  }

  const manual = monsterManual(game);
  body.append(section('MONSTERS'));
  if (manual.length === 0) body.append(line('No monsters met yet.', 'note'));
  for (const m of manual) {
    const entry = document.createElement('div');
    entry.className = 'monster';
    const isNew = fresh.has(`met:${m.kind}`) || fresh.has(`killed:${m.kind}`);
    const head = document.createElement('div');
    head.className = 'name';
    head.innerHTML = `<span class="badge" style="color:${monsterColour(m.kind)}"></span><b></b><span class="where"></span>${isNew ? '<span class="new">NEW</span>' : ''}`;
    const badge = head.querySelector<HTMLElement>('.badge')!;
    if (pictures) badge.innerHTML = figureIcon(m.kind);
    else badge.textContent = m.letter;
    head.querySelector('b')!.textContent = m.name;
    head.querySelector('.where')!.textContent = `First met on level ${m.metOn}. ${m.kills > 0 ? `Killed ${m.kills}.` : 'Not yet beaten.'}`;
    entry.append(head);
    for (const l of m.lore) entry.append(line(l));
    if (m.hurt > 0) entry.append(line(`It has hurt you for ${m.hurt} this run.`));
    if (m.kills === 0) entry.append(line('Kill one to learn how it fights.', 'note'));
    body.append(entry);
  }
  body.append(section('HALOS'));
  const learned = HALOS.filter((h) => halos.has(h.id));
  if (learned.length === 0) body.append(line('A coloured ring round a monster means it has a condition. Look at one to learn what its colour means.', 'note'));
  for (const h of learned) {
    const row = document.createElement('div');
    row.className = 'entry';
    row.innerHTML = `<span class="halo" style="--halo:${h.colour}"></span><span class="looks"></span><span class="is"></span>`;
    row.querySelector('.looks')!.textContent = h.colourName;
    row.querySelector('.is')!.textContent = h.meaning;
    body.append(row);
  }
  return { body, sub: 'WHAT YOU HAVE LEARNED' };
}

/** The Messages tab: every message this run, oldest first, in its tone's colour. */
function messagesPage(history: readonly Message[]): Page {
  const list = document.createElement('ol');
  list.className = 'history';
  for (const m of history) {
    const li = document.createElement('li');
    li.className = m.tone;
    li.textContent = m.text;
    list.append(li);
  }
  return { body: list, sub: `${history.length} THIS RUN` };
}
