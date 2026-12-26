// Ported from actorOf() and canAct() in assets/app.js: the person who is signed in, and what they may do.
import { actorCan, PERMISSION, RoleId } from './domain';
import type { Permission, TeamAccess } from './domain';
import { userFor, VisibilityState } from './visibility';

export interface SessionActor {
  id: string;
  role: string;
  name?: string;
  ownerId?: string | null;
  organizationId?: string | null;
  teamAccess?: TeamAccess | null;
}

export interface SessionState extends VisibilityState {
  activeRole?: string;
  users: (VisibilityState['users'][number] & { name?: string; teamAccess?: TeamAccess | null; ownerId?: string | null; organizationId?: string | null })[];
}

// The signed-in account's actor. The team access level is part of the account (spec 6.12).
export function actorOf(state: SessionState): SessionActor {
  const role = (state.activeRole ?? 'public') as RoleId;
  const user = userFor(state, role) as SessionState['users'][number] | undefined;
  return {
    id: user?.id ?? '',
    role,
    name: user?.name,
    ownerId: user?.ownerId,
    organizationId: user?.organizationId,
    teamAccess: user?.teamAccess || null,
  };
}

export function canAct(state: SessionState, permission: Permission): boolean {
  return actorCan(actorOf(state) as never, permission);
}

export { PERMISSION };
