// Ported from assets/domain.js: what each account area may see (applications and vessels).
import { ROLE, STATUS, ROLE_CONFIG } from './domain';
import type { RoleId } from './domain';

export interface VisibleUser {
  id: string;
  name?: string;
  role: RoleId;
  ownerId?: string | null;
  organizationId?: string | null;
}

export interface VisibilityVessel {
  id: string;
  ownerId: string | null;
  organizationId: string | null;
  agentIds?: readonly string[];
  pendingClaim?: { status: string; claimantOwnerId?: string | null; claimantOrganizationId?: string | null } | null;
}

export interface VisibilityApplication {
  id: string;
  serviceId?: string;
  timeline?: { label: string; actor: string; at: string }[];
  vesselId: string | null;
  ownerId: string | null;
  organizationId: string | null;
  assignedOfficerId?: string | null;
  status: string;
}

export interface VisibilityState {
  users: readonly VisibleUser[];
  activeUserId?: string;
  vessels: readonly VisibilityVessel[];
  applications: readonly VisibilityApplication[];
}

export function isClaimPending(vessel: VisibilityVessel): boolean {
  return vessel.pendingClaim?.status === 'Pending verification';
}

// The signed-in user for an area: the active user if it matches the role, else the role's seed user.
export function userFor(state: VisibilityState, role: RoleId): VisibleUser | undefined {
  return state.users.find(item => item.id === state.activeUserId && item.role === role)
    ?? state.users.find(item => item.id === ROLE_CONFIG[role]?.userId);
}

const MANAGER_QUEUE: readonly string[] = [STATUS.RECOMMENDED, STATUS.AWAITING_PAYMENT, STATUS.PAID, STATUS.PENDING_APPROVAL, STATUS.APPROVED, STATUS.ISSUED];

export function visibleVessels(state: VisibilityState, role: RoleId): VisibilityVessel[] {
  const user = userFor(state, role);
  if (role === ROLE.AGENT) return state.vessels.filter(item => (item.agentIds ?? []).includes(user!.id));
  if (role === ROLE.PROFESSIONAL) return [];
  if (role === ROLE.OWNER) {
    return state.vessels.filter(item =>
      item.ownerId === user!.ownerId || (isClaimPending(item) && item.pendingClaim!.claimantOwnerId === user!.ownerId));
  }
  if (role === ROLE.COMPANY) {
    return state.vessels.filter(item =>
      item.organizationId === user!.organizationId || (isClaimPending(item) && item.pendingClaim!.claimantOrganizationId === user!.organizationId));
  }
  if (role === ROLE.OFFICER || role === ROLE.MANAGER || role === ROLE.ADMIN) return [...state.vessels];
  return [];
}

export function visibleApplications(state: VisibilityState, role: RoleId): VisibilityApplication[] {
  const user = userFor(state, role);
  if (role === ROLE.AGENT) {
    const vesselIds = new Set(visibleVessels(state, role).map(item => item.id));
    return state.applications.filter(item => item.vesselId !== null && vesselIds.has(item.vesselId));
  }
  if (role === ROLE.PROFESSIONAL) return [];
  if (role === ROLE.OWNER) return state.applications.filter(item => item.ownerId === user!.ownerId);
  if (role === ROLE.COMPANY) return state.applications.filter(item => item.organizationId === user!.organizationId);
  if (role === ROLE.OFFICER) return state.applications.filter(item => item.assignedOfficerId === user!.id);
  if (role === ROLE.MANAGER) return state.applications.filter(item => MANAGER_QUEUE.includes(item.status));
  if (role === ROLE.ADMIN) return [...state.applications];
  return [];
}

// Decision D6 (client: count only the records the role can see): the figures of the Reports page are limited to the role's records.
// Applications are the role's applications; certificates are those of the role's vessels; paid invoices are those of the role's
// applications; audit events are the role's own actions and the actions on its records; the status distribution uses the role's applications.
export function reportFigures(state: Record<string, any>, role: RoleId) {
  const applications = visibleApplications(state as never, role);
  const applicationIds = new Set(applications.map(item => item.id));
  const vesselIds = new Set(visibleVessels(state as never, role).map(item => item.id));
  const userId = userFor(state as never, role)?.id;
  const entityIds = new Set<string>([...applicationIds, ...vesselIds]);
  return {
    applications,
    applicationCount: applications.length,
    validCertificates: (state['certificates'] as { status: string; vesselId: string | null }[]).filter(item => item.status === 'Valid' && item.vesselId !== null && vesselIds.has(item.vesselId)).length,
    paidInvoices: (state['invoices'] as { status: string; applicationId: string | null }[]).filter(item => item.status === 'Paid' && item.applicationId !== null && applicationIds.has(item.applicationId)).length,
    auditEvents: (state['audit'] as { actorId: string | null; entity: string }[]).filter(item => (userId !== undefined && item.actorId === userId) || entityIds.has(item.entity)).length,
  };
}
