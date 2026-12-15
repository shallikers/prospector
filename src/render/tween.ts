/** A change over time: called each frame with how far through it is, from 0 to 1. */
interface Tween {
  readonly duration: number;
  elapsed: number;
  readonly update: (t: number) => void;
  readonly done: (() => void) | undefined;
}

/**
 * Simple tweening, as the requirements ask: hops, lunges and recoils are
 * each a short change from one pose to another. The list is moved on once
 * a frame.
 */
export class Tweens {
  #active: Tween[] = [];

  /** Start a tween. It is called with t = 0 at once, and with t = 1 at the end. */
  add(durationMs: number, update: (t: number) => void, done?: () => void): void {
    update(0);
    this.#active.push({ duration: Math.max(1, durationMs), elapsed: 0, update, done });
  }

  /** Whether anything is still moving. */
  get busy(): boolean {
    return this.#active.length > 0;
  }

  /** Move every tween on by a frame's time. */
  step(deltaMs: number): void {
    const running = this.#active;
    this.#active = [];
    for (const tween of running) {
      tween.elapsed += deltaMs;
      const t = Math.min(1, tween.elapsed / tween.duration);
      tween.update(t);
      if (t < 1) this.#active.push(tween);
      else tween.done?.();
    }
  }

  /** Jump every tween to its end. */
  finish(): void {
    this.step(Number.POSITIVE_INFINITY);
  }
}

/** Starts fast and slows into the end. */
export function easeOut(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

/** Out and back: 0 at the start and end, 1 in the middle. */
export function outAndBack(t: number): number {
  return Math.sin(Math.PI * t);
}
