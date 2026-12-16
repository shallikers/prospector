import { Signal } from '../core/signal';
import type { Direction } from '../rules/grid';

/**
 * What the player asks for. Game code asks about these, never about keys.
 * This is the series' input layer pattern, with Prospector's own actions:
 * eight ways to step, and wait.
 */
export type Action = { readonly kind: 'step'; readonly direction: Direction } | { readonly kind: 'wait' };

/** A point on the play area, from -1 to 1 across and from -1 (bottom) to 1 (top). */
export interface PlayPoint {
  readonly x: number;
  readonly y: number;
}

const step = (direction: Direction): Action => ({ kind: 'step', direction });

/**
 * Which keys ask for which action. Keys are matched by event.key, so the
 * Hack letters follow the keyboard layout, and by event.code for the number
 * pad, so it works whether Num Lock is on or off.
 */
const BY_KEY: Readonly<Record<string, Action>> = {
  ArrowUp: step('north'),
  ArrowDown: step('south'),
  ArrowLeft: step('west'),
  ArrowRight: step('east'),
  k: step('north'),
  j: step('south'),
  h: step('west'),
  l: step('east'),
  y: step('northwest'),
  u: step('northeast'),
  b: step('southwest'),
  n: step('southeast'),
  '.': { kind: 'wait' },
};

const BY_CODE: Readonly<Record<string, Action>> = {
  Numpad8: step('north'),
  Numpad2: step('south'),
  Numpad4: step('west'),
  Numpad6: step('east'),
  Numpad7: step('northwest'),
  Numpad9: step('northeast'),
  Numpad1: step('southwest'),
  Numpad3: step('southeast'),
  Numpad5: { kind: 'wait' },
  NumpadDecimal: { kind: 'wait' },
};

/** The action a key press asks for, or null if it asks for none. */
export function actionForKey(event: Pick<KeyboardEvent, 'key' | 'code'>): Action | null {
  return BY_CODE[event.code] ?? BY_KEY[event.key] ?? null;
}

/** The key that opens and closes the look lab's settings panel: the one left of 1. */
const PANEL_KEY = '`';

/** The key that starts the level again in the look lab. */
const RESTART_KEY = 'Escape';

/**
 * Whether a key press is typing into a text box, not meant for the game.
 * Lists and sliders do not count: the game keeps the arrow keys even when
 * one of them still has focus.
 */
function typingInControl(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.tagName === 'TEXTAREA') return true;
  return target instanceof HTMLInputElement && target.type === 'text';
}

/**
 * The one input layer. It turns keys and mouse clicks into actions and
 * points, and emits them as signals.
 */
export class Input {
  /** The player asked for an action. */
  readonly action = new Signal<Action>();
  /** The player clicked the play area. */
  readonly pointerPressed = new Signal<PlayPoint>();
  /** The pointer moved over the play area, or left it (null). */
  readonly pointerMoved = new Signal<PlayPoint | null>();
  /** The player pressed any key that asks for an action, or clicked: used to stop a walk part way. */
  readonly interrupted = new Signal();
  /** The player asked to open or close the look lab's settings panel. */
  readonly panelToggled = new Signal();
  /** The player asked to start the level again. */
  readonly restartAsked = new Signal();

  readonly #area: HTMLElement;
  readonly #stop = new AbortController();

  /** @param area The element that shows the play area. Points are measured across it. */
  constructor(area: HTMLElement) {
    this.#area = area;
    const options = { signal: this.#stop.signal };
    window.addEventListener('keydown', (event) => {
      if (typingInControl(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === PANEL_KEY) {
        this.panelToggled.emit();
        return;
      }
      if (event.key === RESTART_KEY) {
        this.restartAsked.emit();
        return;
      }
      const action = actionForKey(event);
      if (!action) return;
      // Stop the arrows scrolling the page, or changing a list or slider that still has focus.
      event.preventDefault();
      this.interrupted.emit();
      this.action.emit(action);
    }, options);
    area.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      this.interrupted.emit();
      this.pointerPressed.emit(this.#point(event));
    }, options);
    area.addEventListener('pointermove', (event) => this.pointerMoved.emit(this.#point(event)), options);
    area.addEventListener('pointerleave', () => this.pointerMoved.emit(null), options);
  }

  /** Report an action asked for by something other than a key, such as a HUD button. */
  press(action: Action): void {
    this.interrupted.emit();
    this.action.emit(action);
  }

  dispose(): void {
    this.#stop.abort();
  }

  #point(event: PointerEvent): PlayPoint {
    const box = this.#area.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * 2 - 1,
      y: 1 - ((event.clientY - box.top) / box.height) * 2,
    };
  }
}
