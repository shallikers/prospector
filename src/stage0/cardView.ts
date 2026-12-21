import type { Discovery } from '../play/discovery';
import type { Game } from '../rules/game/game';
import { itemColour } from './colours';
import { icon, itemIcon } from './icons';
import { button } from './overlays';

/**
 * The discovery card: a panel at the top of the map that says what a turn
 * found out, after drinking, reading, zapping, or learning what an item is.
 * It does not stop play. It stays until it is tapped, or until the next
 * action, and sits above the bag when the bag is open.
 */
export class CardView {
  readonly #root: HTMLElement;

  constructor(root: HTMLElement) {
    this.#root = root;
    root.addEventListener('click', (event) => {
      // A tap anywhere on the card but its buttons puts it away.
      if (!(event.target instanceof HTMLElement && event.target.closest('.button'))) this.hide();
    });
  }

  show(card: Discovery, game: Game, name: (uid: number) => void): void {
    const box = document.createElement('div');
    box.className = 'card';
    const head = document.createElement('div');
    head.className = 'head';
    const it = card.item;
    const picture = it ? icon(itemIcon(it.kind, it.type), itemColour(it, game)) : card.picture ? icon(card.picture, 'var(--gold-hi)') : '';
    head.innerHTML = `${picture}<span class="title"></span>${card.learned ? '<span class="learned">LEARNED</span>' : ''}`;
    head.querySelector('.title')!.textContent = card.title;
    box.append(head);
    for (const line of card.lines) {
      const p = document.createElement('p');
      // The log reads these lines aloud already; the card announces only its title.
      p.setAttribute('aria-hidden', 'true');
      p.textContent = line;
      box.append(p);
    }
    const nameable = card.nameable;
    if (nameable !== undefined) {
      const row = document.createElement('div');
      row.className = 'buttons';
      row.append(
        button('Name it', () => {
          this.hide();
          name(nameable);
        }),
      );
      box.append(row);
    }
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = 'TAP TO CLOSE';
    box.append(hint);
    this.#root.replaceChildren(box);
  }

  /** Put the card away. The card's place stays in the page, empty, so a screen reader hears the next one. */
  hide(): void {
    this.#root.replaceChildren();
  }
}
