import { browserKey, holdable, type GameInput } from '../input/gameInput';
import { letters } from './letters';

/**
 * Things shown over the game: pop-up lists beside a key or a square, and
 * panels such as the bag. One is open at a time. While one is open it
 * takes the keys first: arrows choose, Enter picks, Escape closes, and a
 * choice's letter picks it.
 */

export interface Choice {
  readonly label: string;
  readonly icon?: string;
  readonly letter?: string;
  readonly note?: string;
  readonly disabled?: boolean;
  readonly pick: () => void;
}

export class Layer {
  readonly #root: HTMLElement;
  readonly #input: GameInput;
  #onClose: (() => void) | null = null;
  /** The key capture from before this layer opened, such as the start menu's, given back on close. */
  #before: GameInput['capture'] = null;
  /** Where keyboard focus was before this layer opened, given back on close. */
  #focusBefore: HTMLElement | null = null;

  constructor(root: HTMLElement, input: GameInput) {
    this.#root = root;
    this.#input = input;
    root.addEventListener('pointerdown', (event) => {
      // A press outside the pop-up closes it.
      if (event.target === root) this.close();
    });
    root.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  get open(): boolean {
    return !this.#root.hidden;
  }

  /** Show something over the game. Keys go to onKey first, if given. */
  show(content: HTMLElement, options: { dim?: boolean; onKey?: (event: KeyboardEvent) => boolean; onClose?: () => void } = {}): void {
    this.close();
    this.#root.replaceChildren(content);
    this.#root.classList.toggle('dim', options.dim ?? true);
    this.#root.hidden = false;
    this.#onClose = options.onClose ?? null;
    this.#before = this.#input.capture;
    this.#focusBefore = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKey = options.onKey;
    this.#input.capture = (event) => {
      // Ctrl P is the game's message history, never the browser's print, so it goes to the open screen.
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p') {
        onKey?.(event);
        return 'used';
      }
      if (browserKey(event)) return 'browser';
      if (event.key === 'Escape') {
        this.close();
        return 'used';
      }
      onKey?.(event);
      // While something is open, the game takes no other keys.
      return 'used';
    };
  }

  close(): void {
    if (this.#root.hidden) return;
    this.#root.hidden = true;
    this.#root.replaceChildren();
    this.#input.capture = this.#before;
    this.#before = null;
    if (this.#focusBefore?.isConnected) this.#focusBefore.focus({ preventScroll: true });
    this.#focusBefore = null;
    const done = this.#onClose;
    this.#onClose = null;
    done?.();
  }

  /** A list to pick from, placed near a point on the page, or in the middle. */
  list(title: string, choices: readonly Choice[], near?: { x: number; y: number }, onClose?: () => void): void {
    const box = document.createElement('div');
    box.className = 'popup';
    box.setAttribute('role', 'menu');
    const heading = document.createElement('h3');
    heading.textContent = title;
    box.append(heading);
    const buttons = choices.map((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice';
      b.disabled = c.disabled ?? false;
      b.setAttribute('role', 'menuitem');
      b.innerHTML = `${c.letter ? `<span class="letter">${c.letter}</span>` : ''}${c.icon ?? ''}<span class="label"></span>${c.note ? `<span class="note"></span>` : ''}`;
      b.querySelector('.label')!.textContent = c.label;
      if (c.note) b.querySelector('.note')!.textContent = c.note;
      b.addEventListener('click', () => {
        this.close();
        c.pick();
      });
      box.append(b);
      return b;
    });
    let selected = choices.findIndex((c) => !c.disabled);
    const select = (i: number): void => {
      selected = i;
      buttons.forEach((b, j) => b.classList.toggle('selected', j === i));
      buttons[i]?.focus({ preventScroll: true });
      buttons[i]?.scrollIntoView({ block: 'nearest' });
    };
    this.show(box, {
      dim: false,
      ...(onClose ? { onClose } : {}),
      onKey: (event) => {
        const move = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
        if (move !== 0 && choices.length > 0) {
          let i = selected;
          for (let n = 0; n < choices.length; n++) {
            i = (i + move + choices.length) % choices.length;
            if (!choices[i]!.disabled) break;
          }
          select(i);
          return true;
        }
        if (event.key === 'Enter' || event.key === ' ') {
          buttons[selected]?.click();
          return true;
        }
        const byLetter = choices.findIndex((c) => c.letter === event.key && !c.disabled);
        if (byLetter >= 0) {
          buttons[byLetter]!.click();
          return true;
        }
        return false;
      },
    });
    place(box, near);
    select(selected);
  }

  /** A panel in the middle of the screen, with a title in the series' letters. */
  panel(title: string, sub: string, body: HTMLElement, onKey?: (event: KeyboardEvent) => boolean, onClose?: () => void): HTMLElement {
    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', title);
    const head = document.createElement('div');
    head.className = 'head';
    const t = document.createElement('div');
    t.className = 'title';
    if (title) t.append(letters(title.toUpperCase()));
    const s = document.createElement('div');
    s.className = 'sub';
    s.textContent = sub;
    const close = button('Close', () => this.close());
    close.classList.add('close');
    head.append(t, s, close);
    const wrap = document.createElement('div');
    wrap.className = 'body';
    wrap.append(body);
    panel.append(head, wrap);
    this.show(panel, { dim: true, ...(onKey ? { onKey } : {}), ...(onClose ? { onClose } : {}) });
    // Keyboard focus moves into the panel, so Tab reaches its buttons.
    (wrap.querySelector<HTMLElement>('button, input') ?? close).focus({ preventScroll: true });
    return panel;
  }
}

/** Put a pop-up beside a point, kept on screen; above the point if there is room. */
function place(box: HTMLElement, near?: { x: number; y: number }): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const r = box.getBoundingClientRect();
  if (!near) {
    box.style.left = `${Math.max(4, (w - r.width) / 2)}px`;
    box.style.top = `${Math.max(4, (h - r.height) / 2)}px`;
    return;
  }
  const left = Math.min(Math.max(4, near.x - r.width / 2), w - r.width - 4);
  const top = near.y - r.height - 12 >= 4 ? near.y - r.height - 12 : Math.min(near.y + 12, h - r.height - 4);
  box.style.left = `${left}px`;
  box.style.top = `${Math.max(4, top)}px`;
}

/** A plain button that pushes in. */
export function button(word: string, onTap: () => void, primary = false): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `button${primary ? ' primary' : ''}`;
  b.textContent = word;
  // The keyboard and screen readers press it with a click, which holdable takes as a tap.
  holdable(b, { tap: onTap });
  return b;
}
