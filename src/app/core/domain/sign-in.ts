// Ported from the sign-in handler in assets/app.js. This is a prototype: the password is checked for length only,
// and a real backend would verify it. Decisions match the source.
import { signInBlockedBy } from './admin';
import { ROLE } from './domain';

export interface SignInUser {
  id: string;
  email: string;
  role: string;
  revoked?: boolean;
  licenceStatus?: string;
  inviteStatus?: string;
}

export interface SignInState {
  users: SignInUser[];
  settings?: { maintenanceMode?: boolean; maintenanceMessage?: string };
  activeRole?: string;
  activeUserId?: string;
}

export type SignInResult =
  | { ok: true; role: string; userId: string; notice: string | null }
  | { ok: false; message: string };

export function signIn(state: SignInState, email: string, password: string): SignInResult {
  const wanted = String(email || '').trim().toLowerCase();
  const account = state.users.find(user => user.email.toLowerCase() === wanted);
  if (!account || String(password || '').length < 8) return { ok: false, message: 'Email or password is incorrect.' };
  const blocked = signInBlockedBy(state as never, account as never);
  if (blocked) return { ok: false, message: blocked };
  if (account.revoked) return { ok: false, message: 'This account no longer has access. Contact the vessel owner.' };
  if (account.role === ROLE.PROFESSIONAL && account.licenceStatus !== 'Verified') {
    return { ok: false, message: 'Your licence number is still being verified. You will be able to sign in once it is approved.' };
  }
  let notice: string | null = null;
  if (account.inviteStatus === 'Pending') {
    account.inviteStatus = 'Active';
    notice = 'Invitation accepted. Your linked vessels are now available.';
  }
  state.activeRole = account.role;
  state.activeUserId = account.id;
  return { ok: true, role: account.role, userId: account.id, notice };
}
