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
        | 'history'
        | 'newGame'
        | 'cancel'
        | 'confirm';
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
export const LONG_PRESS_MS = 450;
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
  N: 'newGame',
  Escape: 'cancel',
  Enter: 'confirm',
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
  /** Keys go here first while set. Return true if the key was used. */
  capture: ((event: KeyboardEvent) => boolean) | null = null;

  readonly #stop = new AbortController();

  constructor(map: HTMLElement) {
    const signal = this.#stop.signal;
    window.addEventListener(
      'keydown',
      (event) => {
        if (typingInControl(event.target)) return;
        if (this.capture?.(event)) {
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
  element.addEventListener('pointerdown', (event) => {
    if (event.button === 2) return;
    if (event.button !== 0) return;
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
  const cancel = (): void => {
    element.classList.remove('pressed');
    clear();
    start = null;
  };
  element.addEventListener('pointercancel', cancel, options);
  element.addEventListener('pointerleave', cancel, options);
  element.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    cancel();
    (handlers.long ?? handlers.tap)(event.clientX, event.clientY);
  }, options);
}
