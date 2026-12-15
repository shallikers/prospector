/**
 * A typed event, in the role of a Godot signal. Listeners connect to it, and
 * the owner emits it with a payload whose type the compiler checks.
 */
export class Signal<T = void> {
  readonly #listeners = new Set<(payload: T) => void>();

  /** Call the listener each time the signal is emitted. Returns a function that disconnects it. */
  connect(listener: (payload: T) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  emit(payload: T): void {
    for (const listener of [...this.#listeners]) listener(payload);
  }

  /** Disconnect every listener. */
  clear(): void {
    this.#listeners.clear();
  }
}
