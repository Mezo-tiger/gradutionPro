import { Injectable, signal } from '@angular/core';

// One notice for the whole application, as the source has one toast element. It survives page changes,
// so a message shown just before a redirect (for example "Account created") is still visible after it.
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly message = signal<string | null>(null);

  show(text: string): void {
    this.message.set(text);
  }
}
