// Ported from assets/domain.js (phase 29). Roles, statuses, permissions, state machines.
// Behaviour must match the vanilla source; the ported tests in domain.spec.ts check it.

export const ROLE = {
  PUBLIC: 'public',
  OWNER: 'owner',
  COMPANY: 'company',
  AGENT: 'agent',
  PROFESSIONAL: 'professional',
  OFFICER: 'officer',
  MANAGER: 'manager',
  ADMIN: 'admin',
} as const;
export type RoleId = (typeof ROLE)[keyof typeof ROLE];

export const ACCOUNT_ROLES: readonly RoleId[] = [
  ROLE.OWNER, ROLE.COMPANY, ROLE.AGENT, ROLE.PROFESSIONAL, ROLE.OFFICER, ROLE.MANAGER, ROLE.ADMIN,
];

// Only these may appear in public self-registration (spec 5.1).
export const SELF_REGISTRATION_ROLES: readonly RoleId[] = [ROLE.OWNER, ROLE.COMPANY, ROLE.PROFESSIONAL];

export const STATUS = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under Review',
  INFO_REQUIRED: 'Additional Information Required',
  RESUBMITTED: 'Resubmitted',
  RECOMMENDED: 'Recommended',
  AWAITING_PAYMENT: 'Awaiting Invoice Payment',
  PAID: 'Paid',
  PENDING_APPROVAL: 'Pending Final Approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  ISSUED: 'Certificate Issued',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled',
} as const;
export type ApplicationStatus = (typeof STATUS)[keyof typeof STATUS];

export const PERMISSION = {
  OWN_RECORDS: 'records:own',
  ORG_RECORDS: 'records:organization',
  SUBMIT: 'applications:submit',
  PAY: 'invoices:pay',
  INVITE_AGENT: 'access:invite-agent',
  TEAM_MANAGE: 'team:manage',
  REVIEW: 'applications:review',
  RECOMMEND: 'applications:recommend',
  FINAL_DECISION: 'applications:decide',
  CREATE_INVOICE: 'invoices:create',
  WAIVE_FEE: 'fees:waive',
  ISSUE_CERTIFICATE: 'certificates:issue',
  CONFIGURE: 'platform:configure',
  AUDIT: 'audit:read',
} as const;
export type Permission = (typeof PERMISSION)[keyof typeof PERMISSION];

export interface RoleDefinition {
  label: string;
  userId: string;
  permissions: readonly Permission[];
}

const P = PERMISSION;
export const ROLE_CONFIG: Record<RoleId, RoleDefinition> = {
  [ROLE.OWNER]: { label: 'Ship Owner', userId: 'usr-owner', permissions: [P.OWN_RECORDS, P.SUBMIT, P.PAY, P.INVITE_AGENT] },
  // Legal owner of the company account. Fleet manager and viewer are team roles, not separate accounts.
  [ROLE.COMPANY]: { label: 'Company Owner', userId: 'usr-company', permissions: [P.ORG_RECORDS, P.SUBMIT, P.PAY, P.INVITE_AGENT, P.TEAM_MANAGE] },
  // No payment, no ownership change, no team or invitation rights.
  [ROLE.AGENT]: { label: 'Authorised Agent', userId: 'usr-agent', permissions: [P.SUBMIT] },
  [ROLE.PROFESSIONAL]: { label: 'Maritime Professional', userId: 'usr-professional', permissions: [] },
  // Recommends only. Never approves, issues, waives, invoices or pays.
  [ROLE.OFFICER]: { label: 'Reviewing Officer', userId: 'usr-officer', permissions: [P.REVIEW, P.RECOMMEND] },
  // Audit is read by administrators only (spec 9.11), so it is not granted here.
  [ROLE.MANAGER]: { label: 'Approvals Manager', userId: 'usr-manager', permissions: [P.FINAL_DECISION, P.CREATE_INVOICE, P.WAIVE_FEE, P.ISSUE_CERTIFICATE] },
  // Configures and reads the audit log. Never decides applications or issues certificates.
  [ROLE.ADMIN]: { label: 'Platform Administrator', userId: 'usr-admin', permissions: [P.CONFIGURE, P.AUDIT] },
  [ROLE.PUBLIC]: { label: 'Public', userId: '', permissions: [] },
};

export type TeamAccess = 'Fleet manager' | 'Viewer';

// Team members of a company act with their own access level (spec 6.12).
export const TEAM_ACCESS_PERMISSIONS: Record<TeamAccess, readonly Permission[]> = {
  'Fleet manager': [P.ORG_RECORDS, P.SUBMIT],
  Viewer: [P.ORG_RECORDS],
};

export interface Actor {
  id?: string;
  role: RoleId;
  teamAccess?: TeamAccess | null;
}

export function hasPermission(role: RoleId, permission: Permission): boolean {
  return ROLE_CONFIG[role]?.permissions.includes(permission) ?? false;
}

export function actorCan(actor: Actor | null | undefined, permission: Permission): boolean {
  if (!actor) return false;
  if (actor.teamAccess) return (TEAM_ACCESS_PERMISSIONS[actor.teamAccess] ?? []).includes(permission);
  return hasPermission(actor.role, permission);
}

export function assertActorPermission(actor: Actor | null | undefined, permission: Permission): void {
  if (!actorCan(actor, permission)) {
    const who = actor?.teamAccess ? `Team access "${actor.teamAccess}"` : (actor?.role ? ROLE_CONFIG[actor.role]?.label ?? actor.role : 'Unknown');
    throw new Error(`${who} cannot perform this action.`);
  }
}

export function assertPermission(role: RoleId, permission: Permission): void {
  if (!hasPermission(role, permission)) {
    throw new Error(`The ${ROLE_CONFIG[role]?.label ?? role} role cannot perform this action.`);
  }
}

// ---------------------------------------------------------------------------
// State machines. Each machine maps a state to the states it may move to.
// ---------------------------------------------------------------------------
export type Machine = Readonly<Record<string, readonly string[]>>;

export const TRANSITIONS: Machine = {
  [STATUS.SUBMITTED]: [STATUS.UNDER_REVIEW, STATUS.CANCELLED],
  [STATUS.UNDER_REVIEW]: [STATUS.INFO_REQUIRED, STATUS.RECOMMENDED, STATUS.REJECTED],
  [STATUS.INFO_REQUIRED]: [STATUS.RESUBMITTED, STATUS.CANCELLED],
  [STATUS.RESUBMITTED]: [STATUS.UNDER_REVIEW],
  // UNDER_REVIEW = manager returned it to the officer
  [STATUS.RECOMMENDED]: [STATUS.AWAITING_PAYMENT, STATUS.PENDING_APPROVAL, STATUS.APPROVED, STATUS.REJECTED, STATUS.UNDER_REVIEW],
  [STATUS.AWAITING_PAYMENT]: [STATUS.PAID, STATUS.CANCELLED, STATUS.REJECTED],
  [STATUS.PAID]: [STATUS.PENDING_APPROVAL, STATUS.APPROVED, STATUS.REJECTED],
  [STATUS.PENDING_APPROVAL]: [STATUS.APPROVED, STATUS.REJECTED, STATUS.UNDER_REVIEW],
  [STATUS.APPROVED]: [STATUS.ISSUED],
  [STATUS.REJECTED]: [],
  [STATUS.ISSUED]: [],
  [STATUS.EXPIRED]: [],
  [STATUS.CANCELLED]: [],
};

export const INSPECTION_STATES = {
  REQUESTED: 'Requested',
  SCHEDULED: 'Scheduled',
  PASSED: 'Passed',
  CONDITIONAL: 'Conditional',
  FAILED: 'Failed',
  CORRECTED: 'Corrected',
  CANCELLED: 'Cancelled',
} as const;

export const INSPECTION_TRANSITIONS: Machine = {
  [INSPECTION_STATES.REQUESTED]: [INSPECTION_STATES.SCHEDULED, INSPECTION_STATES.CANCELLED],
  [INSPECTION_STATES.SCHEDULED]: [INSPECTION_STATES.PASSED, INSPECTION_STATES.CONDITIONAL, INSPECTION_STATES.FAILED, INSPECTION_STATES.CANCELLED],
  [INSPECTION_STATES.CONDITIONAL]: [INSPECTION_STATES.CORRECTED],
  [INSPECTION_STATES.CORRECTED]: [INSPECTION_STATES.PASSED],
  [INSPECTION_STATES.PASSED]: [],
  [INSPECTION_STATES.FAILED]: [],
  [INSPECTION_STATES.CANCELLED]: [],
};

export const CERTIFICATE_STATES = {
  GENERATED: 'Generated',
  VALID: 'Valid',
  EXPIRING: 'Expiring Soon',
  EXPIRED: 'Expired',
  SUSPENDED: 'Suspended',
  REVOKED: 'Revoked',
} as const;

export const CERTIFICATE_TRANSITIONS: Machine = {
  [CERTIFICATE_STATES.GENERATED]: [CERTIFICATE_STATES.VALID],
  [CERTIFICATE_STATES.VALID]: [CERTIFICATE_STATES.EXPIRING, CERTIFICATE_STATES.EXPIRED, CERTIFICATE_STATES.SUSPENDED, CERTIFICATE_STATES.REVOKED],
  [CERTIFICATE_STATES.EXPIRING]: [CERTIFICATE_STATES.EXPIRED, CERTIFICATE_STATES.SUSPENDED, CERTIFICATE_STATES.REVOKED],
  [CERTIFICATE_STATES.EXPIRED]: [],
  [CERTIFICATE_STATES.SUSPENDED]: [CERTIFICATE_STATES.VALID, CERTIFICATE_STATES.REVOKED],
  [CERTIFICATE_STATES.REVOKED]: [],
};

export const VESSEL_STATES = {
  PENDING_REGISTRATION: 'Pending registration',
  ACTIVE: 'Active',
  REGISTRATION_EXPIRING: 'Registration expiring',
  EXPIRED: 'Expired',
  SUSPENDED: 'Suspended',
  CANCELLED: 'Cancelled',
} as const;

export const VESSEL_TRANSITIONS: Machine = {
  [VESSEL_STATES.PENDING_REGISTRATION]: [VESSEL_STATES.ACTIVE, VESSEL_STATES.CANCELLED],
  [VESSEL_STATES.ACTIVE]: [VESSEL_STATES.REGISTRATION_EXPIRING, VESSEL_STATES.SUSPENDED, VESSEL_STATES.CANCELLED],
  [VESSEL_STATES.REGISTRATION_EXPIRING]: [VESSEL_STATES.ACTIVE, VESSEL_STATES.EXPIRED, VESSEL_STATES.SUSPENDED, VESSEL_STATES.CANCELLED],
  [VESSEL_STATES.EXPIRED]: [VESSEL_STATES.ACTIVE],
  [VESSEL_STATES.SUSPENDED]: [VESSEL_STATES.ACTIVE, VESSEL_STATES.CANCELLED],
  [VESSEL_STATES.CANCELLED]: [],
};

export function canTransition(from: string, to: string, machine: Machine = TRANSITIONS): boolean {
  return (machine[from] ?? []).includes(to);
}

export function assertMachineTransition(current: string, to: string, machine: Machine, label = 'record'): void {
  if (!canTransition(current, to, machine)) {
    throw new Error(`A ${label} in state "${current}" cannot move to "${to}".`);
  }
}

export interface InspectionSlot {
  status: string;
  scheduledAt: string;
}

// Inspections can be cancelled only up to 24 hours before the slot (spec 11.4).
export function canCancelInspection(inspection: InspectionSlot, now: Date = new Date()): boolean {
  if (!canTransition(inspection.status, INSPECTION_STATES.CANCELLED, INSPECTION_TRANSITIONS)) return false;
  const slot = new Date(inspection.scheduledAt).getTime();
  return slot - now.getTime() >= 24 * 60 * 60 * 1000;
}

// Application transitions use the application machine, with the message the source uses.
export function assertTransition(application: { status: string }, to: string): void {
  if (!canTransition(application.status, to)) {
    throw new Error(`A ${application.status} application cannot move to ${to}.`);
  }
}
