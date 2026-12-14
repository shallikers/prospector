import lookLab from '../data/lookLab.json';
import type { HudColours, HudLayout } from './lookSettings';

const HUD = lookLab.hud;

/** What the HUD shows about the prospector. */
export interface Status {
  readonly health: number;
  readonly maxHealth: number;
  readonly depth: number;
  readonly deepest: number;
  readonly weapon: string;
  readonly armour: string;
}

/** The look lab's stand-in status: the requirements' starting kit, from the data file. */
export const LAB_STATUS: Status = {
  health: HUD.health,
  maxHealth: HUD.maxHealth,
  depth: HUD.depth,
  deepest: HUD.deepest,
  weapon: HUD.weapon,
  armour: HUD.armour,
};

/** Health in words, as the game shows it by default. */
export function healthInWords(health: number, maxHealth: number): string {
  const share = maxHealth > 0 ? health / maxHealth : 0;
  if (share >= 1) return 'Unhurt';
  if (share >= 0.75) return 'Bruised';
  if (share >= 0.5) return 'Hurt';
  if (share >= 0.25) return 'Badly hurt';
  return 'Near collapse';
}

/**
 * The HUD: health, depth, the weapon and armour, and the message log. The
 * same parts are laid out three ways, chosen in the look lab: a classic
 * side panel and log, a modern overlay, or a hybrid of the two. The layout
 * is a class on the page; the style sheet in index.html does the rest.
 */
export class Hud {
  readonly #app: HTMLElement;
  readonly #hearts: HTMLElement;
  readonly #healthWords: HTMLElement;
  readonly #depth: HTMLElement;
  readonly #weapon: HTMLElement;
  readonly #armour: HTMLElement;
  readonly #messages: HTMLElement;

  constructor(app: HTMLElement) {
    this.#app = app;
    this.#hearts = find(app, '#hearts');
    this.#healthWords = find(app, '#health-words');
    this.#depth = find(app, '#depth');
    this.#weapon = find(app, '#weapon');
    this.#armour = find(app, '#armour');
    this.#messages = find(app, '#messages');
  }

  setLayout(layout: HudLayout): void {
    this.#app.classList.remove('hud-classic', 'hud-modern', 'hud-hybrid');
    this.#app.classList.add(`hud-${layout}`);
    this.#app.dataset.hud = layout;
  }

  setColours(colours: HudColours): void {
    const style = this.#app.style;
    style.setProperty('--panel', colours.panel);
    style.setProperty('--text', colours.text);
    style.setProperty('--dim', colours.dim);
    style.setProperty('--accent', colours.accent);
  }

  setStatus(status: Status): void {
    this.#hearts.replaceChildren();
    for (let i = 0; i < status.maxHealth; i++) {
      const heart = document.createElement('span');
      heart.className = i < status.health ? 'heart full' : 'heart empty';
      // The variation selector asks for the plain text heart, not a coloured emoji, so the palette colours it.
      heart.textContent = '\u2665\uFE0E';
      this.#hearts.append(heart);
    }
    this.#hearts.title = `${status.health} of ${status.maxHealth}`;
    this.#healthWords.textContent = healthInWords(status.health, status.maxHealth);
    this.#depth.textContent = status.depth === status.deepest ? `Depth ${status.depth}` : `Depth ${status.depth} · deepest ${status.deepest}`;
    this.#weapon.textContent = status.weapon;
    this.#armour.textContent = status.armour;
  }

  /** Add messages to the log. Only the newest are kept; the older ones fade. */
  say(lines: readonly string[]): void {
    for (const line of lines) {
      const item = document.createElement('li');
      item.textContent = line;
      this.#messages.append(item);
    }
    while (this.#messages.children.length > HUD.messagesKept) this.#messages.firstElementChild?.remove();
    const items = [...this.#messages.children];
    items.forEach((item, i) => {
      (item as HTMLElement).dataset.age = String(items.length - 1 - i);
    });
  }
}

function find(root: HTMLElement, selector: string): HTMLElement {
  const element = root.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`The page has no ${selector}`);
  return element;
}
