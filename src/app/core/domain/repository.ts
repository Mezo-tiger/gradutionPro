// Ported from assets/repository.js: the local storage adapter. The application reads and writes its whole state
// through this class. Storage and event dispatch are injected, so the behaviour can be tested without a browser.
export const STORAGE_KEY = 'maritime.platform.final.v1';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface StateEvents {
  dispatch(name: string, detail: unknown): void;
}

export interface VersionedState {
  version: number;
  updatedAt?: string;
  [key: string]: unknown;
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export class LocalRepository<S extends VersionedState> {
  private state: S;

  constructor(private readonly seed: S, private readonly storage: KeyValueStorage, private readonly events: StateEvents, private readonly now: () => Date = () => new Date()) {
    this.seed = clone(seed);
    this.state = this.read();
  }

  private read(): S {
    try {
      const saved = JSON.parse(this.storage.getItem(STORAGE_KEY) || 'null');
      return saved?.version === this.seed.version ? saved : clone(this.seed);
    } catch {
      return clone(this.seed);
    }
  }

  getState(): S {
    return clone(this.state);
  }

  // A saved state of another version is ignored and the seed is used instead.
  update(mutator: (next: S) => void): S {
    const next = clone(this.state);
    mutator(next);
    next.updatedAt = this.now().toISOString();
    this.state = next;
    this.storage.setItem(STORAGE_KEY, JSON.stringify(next));
    this.events.dispatch('maritime:state', clone(next));
    return clone(next);
  }

  reset(): S {
    this.state = clone(this.seed);
    this.storage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    this.events.dispatch('maritime:state', clone(this.state));
    return clone(this.state);
  }
}
