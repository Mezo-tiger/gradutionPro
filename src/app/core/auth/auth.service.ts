import { Injectable, inject, signal } from '@angular/core';
import { Role, ROLES } from './role';
import { StateService } from '../state/state.service';

// The signed-in session. It is kept in the application state (activeRole), as the source keeps it,
// so a page refresh keeps the user signed in.
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly state = inject(StateService);

  readonly currentRole = signal<Role | null>(this.savedRole());

  private savedRole(): Role | null {
    const role = this.state.repository.getState()['activeRole'];
    return (ROLES as readonly string[]).includes(String(role)) ? (role as Role) : null;
  }

  signIn(role: Role): void {
    this.currentRole.set(role);
  }

  signOut(): void {
    this.state.repository.update(next => {
      // Only the role changes, as the source's sign-out does.
      next['activeRole'] = 'public';
    });
    this.currentRole.set(null);
  }
}
