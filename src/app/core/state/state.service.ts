import { Injectable, inject, signal } from '@angular/core';
import { LocalRepository, KeyValueStorage, StateEvents, VersionedState } from '../domain/repository';
import { SEED } from '../domain/seed.data';
import { ToastService } from '../ui/toast.service';

// The application state: one repository for the whole app, saved in the browser as the source does.
const browserStorage: KeyValueStorage = {
  getItem: key => (typeof localStorage === 'undefined' ? null : localStorage.getItem(key)),
  setItem: (key, value) => { if (typeof localStorage !== 'undefined') localStorage.setItem(key, value); },
};
const browserEvents: StateEvents = {
  dispatch: (name, detail) => {
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(name, { detail }));
  },
};

@Injectable({ providedIn: 'root' })
export class StateService {
  private readonly toast = inject(ToastService);
  readonly repository = new LocalRepository<VersionedState>(SEED as unknown as VersionedState, browserStorage, browserEvents);

  // Counts every saved change. Pages read this so they redraw after a change, as the source re-renders.
  readonly version = signal(0);

  // Ported from mutate() in assets/app.js: change the state, then show the message. A refused change keeps the page
  // as it is and shows the reason instead.
  mutate(message: string, mutator: (next: Record<string, unknown>) => void): boolean {
    try {
      this.repository.update(next => mutator(next as Record<string, unknown>));
    } catch (error) {
      this.toast.show((error as Error).message);
      return false;
    }
    this.version.update(n => n + 1);
    this.toast.show(message);
    return true;
  }
}
