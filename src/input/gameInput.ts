import browser from '../data/browser.json';
import { Signal } from '../core/signal';
import type { Direction } from '../rules/grid';

/**
 * The game's input layer. Keys, taps, long presses and the mouse become
 * intents, such as "move north" or "open the bag", and the game code asks
 * about those, never about keys. The look lab keeps its own smaller layer
 * in input.ts.
 */

export type Intent =
  | { readonly kind: 'move'; readonly direction: Direction; readonly run: boolean }
  | {
      readonly kind:
        | 'wait'
        | 'rest'
        | 'pickUp'
        | 'use'
        | 'wieldWear'
        | 'takeOff'
        | 'drop'
        | 'throw'
        | 'fire'
        | 'name'
        | 'bag'
        | 'down'
        | 'up'
        | 'look'
        | 'skills'
        | 'journal'
        | 'history'
        | 'newGame'
        | 'cancel'
        | 'confirm'
        | 'zoomIn'
        | 'zoomOut';
    };

/** The intents that need nothing more than their kind. */
export type IntentKind = Exclude<Intent['kind'], 'move'>;

/** A tap or long press at a point on the page. */
export interface Press {
  readonly x: number;
  readonly y: number;
  readonly long: boolean;
}

/** How long a press must be held to count as a long press, in milliseconds. */
export const LONG_PRESS_MS = browser.longPressMs;
/** How far a finger may drift and still count as a press, in CSS pixels. */
const DRIFT = 12;

const MOVE_KEYS: Readonly<Record<string, Direction>> = {
  ArrowUp: 'north',
  ArrowDown: 'south',
  ArrowLeft: 'west',
  ArrowRight: 'east',
  q: 'northwest',
  w: 'north',
  e: 'northeast',
  a: 'west',
  d: 'east',
  z: 'southwest',
  x: 'south',
  c: 'southeast',
};

const MOVE_CODES: Readonly<Record<string, Direction>> = {
  Numpad8: 'north',
  Numpad2: 'south',
  Numpad4: 'west',
  Numpad6: 'east',
  Numpad7: 'northwest',
  Numpad9: 'northeast',
  Numpad1: 'southwest',
  Numpad3: 'southeast',
};

/** Keys without Shift. Shifted letters are listed in their capital form. */
const KEYS: Readonly<Record<string, IntentKind>> = {
  ' ': 'wait',
  s: 'wait',
  '.': 'wait',
  h: 'rest',
  g: 'pickUp',
  ',': 'pickUp',
  u: 'use',
  W: 'wieldWear',
  T: 'takeOff',
  D: 'drop',
  t: 'throw',
  f: 'fire',
  C: 'name',
  i: 'bag',
  '>': 'down',
  '<': 'up',
  l: 'look',
  ';': 'look',
  K: 'skills',
  J: 'journal',
  N: 'newGame',
  Escape: 'cancel',
  Enter: 'confirm',
  '+': 'zoomIn',
  '=': 'zoomIn',
  '-': 'zoomOut',
};

/** The intent a key press asks for, or null if none. */
export function intentForKey(event: Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>): Intent | null {
  if (event.ctrlKey || event.metaKey) return event.key.toLowerCase() === 'p' ? { kind: 'history' } : null;
  if (event.altKey) return null;
  const direction = MOVE_CODES[event.code] ?? MOVE_KEYS[event.key] ?? MOVE_KEYS[event.key.toLowerCase()];
  if (direction && !(event.key.length === 1 && KEYS[event.key])) return { kind: 'move', direction, run: event.shiftKey };
  if (event.code === 'Numpad5' || event.code === 'NumpadDecimal') return { kind: 'wait' };
  const kind = KEYS[event.key];
  return kind ? { kind } : null;
}

/** A press on an on-screen key, such as a console key: which one, and whether it was held. */
export interface ButtonPress {
  readonly button: string;
  readonly long: boolean;
}

/** What a key capture does with a key: uses it, passes it on to the game, or leaves it to the browser. */
export type Captured = 'used' | 'game' | 'browser';

/** Keys an open pop-up leaves to the browser: Tab to move between buttons, and shortcuts such as reload. */
export function browserKey(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>): boolean {
  return event.key === 'Tab' || event.ctrlKey || event.metaKey || event.altKey || /^F\d+$/.test(event.key);
}

/** Whether a key press is typing into a text box, which is not meant for the game. */
function typingInControl(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.tagName === 'TEXTAREA' || target instanceof HTMLInputElement;
}

/**
 * The one input layer. Keys become intents; presses on the map become taps
 * and long presses; the pointer over the map reports where it is.
 *
 * Something on screen, such as a list, can take keys first: while a
 * capture is set, each key goes to it, and only keys it does not use go on
 * to be intents.
 */
export class GameInput {
  readonly intent = new Signal<Intent>();
  /** A tap or long press on the map. */
  readonly pressed = new Signal<Press>();
  /** The pointer moved over the map, or left it (null). */
  readonly hovered = new Signal<{ x: number; y: number } | null>();
  /** Any key or press: used to stop a walk part way. */
  readonly interrupted = new Signal();
  /** An on-screen key was pressed. */
  readonly button = new Signal<ButtonPress>();
  /** The map was dragged, by this many CSS pixels. */
  readonly panned = new Signal<{ dx: number; dy: number }>();
  /** The map was zoomed by a factor: more than 1 is closer. */
  readonly zoomed = new Signal<number>();
  /** Keys go here first while set. */
  capture: ((event: KeyboardEvent) => Captured) | null = null;

  readonly #stop = new AbortController();

  constructor(map: HTMLElement) {
    const signal = this.#stop.signal;
    window.addEventListener(
      'keydown',
      (event) => {
        if (typingInControl(event.target)) return;
        // Enter or Space on a focused button presses it, as the browser does.
        if (event.target instanceof HTMLButtonElement && (event.key === 'Enter' || event.key === ' ')) return;
        const captured = this.capture?.(event) ?? 'game';
        if (captured === 'browser') return;
        if (captured === 'used') {
          event.preventDefault();
          return;
        }
        const intent = intentForKey(event);
        if (!intent) return;
        event.preventDefault();
        this.interrupted.emit();
        this.intent.emit(intent);
      },
      { signal },
    );
    holdable(map, {
      tap: (x, y) => this.#press({ x, y, long: false }),
      long: (x, y) => this.#press({ x, y, long: true }),
      signal,
    });
    map.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'mouse') this.hovered.emit({ x: event.clientX, y: event.clientY });
    }, { signal });
    map.addEventListener('pointerleave', () => this.hovered.emit(null), { signal });
    this.#panAndZoom(map, signal);
  }

  /** Make an element an on-screen key: a tap or hold on it is reported as a button press. */
  key(element: HTMLElement, button: string): void {
    holdable(element, {
      tap: () => this.pressButton(button, false),
      long: () => this.pressButton(button, true),
      signal: this.#stop.signal,
    });
  }

  pressButton(button: string, long: boolean): void {
    this.interrupted.emit();
    this.button.emit({ button, long });
  }

  /** Drag with one finger or the mouse to pan; pinch with two fingers, or turn the wheel, to zoom. */
  #panAndZoom(map: HTMLElement, signal: AbortSignal): void {
    const down = new Map<number, { x: number; y: number }>();
    let dragging = false;
    let spread = 0;
    const gap = (): number => {
      const [a, b] = [...down.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    map.addEventListener('pointerdown', (event) => {
      down.set(event.pointerId, { x: event.clientX, y: event.clientY });
      dragging = false;
      spread = gap();
    }, { signal });
    map.addEventListener('pointermove', (event) => {
      const last = down.get(event.pointerId);
      if (!last) return;
      const now = { x: event.clientX, y: event.clientY };
      if (down.size >= 2) {
        down.set(event.pointerId, now);
        const g = gap();
        if (spread > 0 && g > 0) this.zoomed.emit(g / spread);
        spread = g;
        return;
      }
      if (!dragging && Math.hypot(now.x - last.x, now.y - last.y) <= DRIFT) return;
      dragging = true;
      down.set(event.pointerId, now);
      this.panned.emit({ dx: now.x - last.x, dy: now.y - last.y });
    }, { signal });
    const up = (event: PointerEvent): void => {
      down.delete(event.pointerId);
      spread = gap();
    };
    map.addEventListener('pointerup', up, { signal });
    map.addEventListener('pointercancel', up, { signal });
    map.addEventListener('wheel', (event) => {
      event.preventDefault();
      this.zoomed.emit(event.deltaY < 0 ? 1.12 : 1 / 1.12);
    }, { signal, passive: false });
  }

  /** Report an intent asked for by an on-screen key. */
  press(intent: Intent): void {
    this.interrupted.emit();
    this.intent.emit(intent);
  }

  dispose(): void {
    this.#stop.abort();
  }

  #press(press: Press): void {
    this.interrupted.emit();
    this.pressed.emit(press);
  }
}

/**
 * Tell taps from long presses on an element. A long press is a hold of
 * LONG_PRESS_MS, or a right click. It fires as soon as the hold is long
 * enough, so a finger knows it has worked.
 */
export function holdable(
  element: HTMLElement,
  handlers: { tap: (x: number, y: number) => void; long?: (x: number, y: number) => void; signal?: AbortSignal },
): void {
  let timer: number | null = null;
  let start: { x: number; y: number; id: number } | null = null;
  let held = false;
  const clear = (): void => {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
  };
  const options = handlers.signal ? { signal: handlers.signal } : {};
  const cancel = (): void => {
    element.classList.remove('pressed');
    clear();
    start = null;
  };
  element.addEventListener('pointerdown', (event) => {
    if (event.button === 2) return;
    if (event.button !== 0) return;
    // A second finger is a pinch, not a press.
    if (start) {
      cancel();
      return;
    }
    start = { x: event.clientX, y: event.clientY, id: event.pointerId };
    held = false;
    element.classList.add('pressed');
    clear();
    if (handlers.long) {
      const long = handlers.long;
      timer = window.setTimeout(() => {
        held = true;
        timer = null;
        element.classList.remove('pressed');
        if (start) long(start.x, start.y);
      }, LONG_PRESS_MS);
    }
  }, options);
  element.addEventListener('pointermove', (event) => {
    if (start && event.pointerId === start.id && Math.hypot(event.clientX - start.x, event.clientY - start.y) > DRIFT) {
      clear();
      start = null;
      element.classList.remove('pressed');
    }
  }, options);
  element.addEventListener('pointerup', (event) => {
    element.classList.remove('pressed');
    clear();
    if (start && event.pointerId === start.id && !held) handlers.tap(event.clientX, event.clientY);
    start = null;
  }, options);
  element.addEventListener('pointercancel', cancel, options);
  element.addEventListener('pointerleave', cancel, options);
  // A click with no pointer behind it, from a screen reader or the keyboard, is a tap.
  element.addEventListener('click', (event) => {
    if (event.detail !== 0) return;
    const r = element.getBoundingClientRect();
    handlers.tap(r.left + r.width / 2, r.top + r.height / 2);
  }, options);
  element.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    cancel();
    (handlers.long ?? handlers.tap)(event.clientX, event.clientY);
  }, options);
}
