type Listener<S> = (next: S, previous: S) => void;

/** Minimal finite state machine: a current state plus a table of allowed transitions. */
export class StateMachine<S extends string> {
  private readonly listeners = new Set<Listener<S>>();

  constructor(
    private current: S,
    private readonly transitions: Readonly<Record<S, readonly S[]>>,
  ) {}

  get state(): S {
    return this.current;
  }

  can(next: S): boolean {
    return this.transitions[this.current].includes(next);
  }

  transition(next: S): void {
    if (!this.can(next)) {
      throw new Error(`Illegal transition: ${this.current} -> ${next}`);
    }
    const previous = this.current;
    this.current = next;
    this.listeners.forEach((listener) => listener(next, previous));
  }

  /** Subscribes to state changes; returns an unsubscribe function. */
  onChange(listener: Listener<S>): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
