// Ported from assets/domain.js: eligibility engine, duplicate lookup, approval blockers.
import type { ApplicationRecord, EngineState, VesselRecord } from './engine.model';
import type { Service } from './catalogue.model';
import type { RoleId } from './domain';
import { ROLE, STATUS, INSPECTION_STATES, VESSEL_STATES } from './domain';
import { RULE_CHECKS, eligibilityRulesFor } from './rules';

export const CLAIM_PENDING = 'Pending verification';
export const TERMINAL_APPLICATION: readonly string[] = [STATUS.REJECTED, STATUS.CANCELLED, STATUS.EXPIRED, STATUS.ISSUED];

export function isClaimPending(vessel: VesselRecord | null | undefined): boolean {
  return vessel?.pendingClaim?.status === CLAIM_PENDING;
}

export interface VesselIdentifiers {
  imo?: string | null;
  registration?: string | null;
}

// IMO and registration numbers are compared without spaces and in capitals.
export function findVesselByIdentifier(state: EngineState, { imo, registration }: VesselIdentifiers): VesselRecord | null {
  const normalise = (value: unknown) => String(value || '').replace(/\s+/g, '').toUpperCase();
  return state.vessels.find(vessel =>
    (imo && normalise(vessel.imo) === normalise(imo)) ||
    (registration && normalise(vessel.registration) === normalise(registration))
  ) ?? null;
}

export function findDuplicateVessel(state: EngineState, identifiers: VesselIdentifiers): VesselRecord | null {
  return findVesselByIdentifier(state, identifiers);
}

// undefined and null are kept distinct, as in the source: a missing owner is not the same as a null owner.
export interface EligibilityContext {
  applicantRole: RoleId;
  userId: string;
  ownerId?: string | null;
  organizationId?: string | null;
}

export interface FailedRule {
  id: string;
  label: string;
  nextAction: string;
}

export interface EligibilityResult {
  eligible: boolean;
  failed: FailedRule[];
}

// Returns the exact failing rules, so an applicant sees why they cannot start.
export function evaluateEligibility(
  state: EngineState,
  { service, vessel, applicantRole, userId, ownerId, organizationId }: { service: Service | undefined; vessel: VesselRecord | null } & EligibilityContext,
): EligibilityResult {
  const failed: FailedRule[] = [];
  const fail = (id: string, label: string, nextAction: string) => failed.push({ id, label, nextAction });

  if (!service) {
    return { eligible: false, failed: [{ id: 'service', label: 'Service not found', nextAction: 'Choose a service from the catalogue.' }] };
  }
  if (service.status !== 'Active') {
    fail('service-active', 'This service is not currently available', 'Choose another service.');
    return { eligible: false, failed };
  }
  if (organizationId) {
    const organization = state.organizations.find(item => item.id === organizationId);
    if (organization && organization.status !== 'Active') {
      fail('company-verified', 'Your company is waiting for officer verification', 'Services open after an officer verifies the registration number. You can still browse.');
    }
  }
  if (!service.audience.includes(applicantRole)) {
    fail('audience', 'Your account type cannot use this service', 'Use an account type that is allowed for this service.');
  }

  if (service.id === 'svc-register') {
    if (applicantRole === ROLE.AGENT) {
      fail('agent-register', 'Authorised agents cannot register new vessels', 'Ask the owner or company to register the vessel.');
    }
    if (vessel && vessel.status === VESSEL_STATES.ACTIVE) {
      fail('no-active-registration', 'The vessel already has an active registration', 'Use Claim Existing Vessel if you are the owner.');
    }
  }

  if (vessel && isClaimPending(vessel) && service.id !== 'svc-claim') {
    fail('ownership-pending', "This vessel's ownership claim is pending verification", "Wait for the officer's decision before requesting changes.");
  }

  if (vessel && service.id !== 'svc-register' && service.id !== 'svc-claim' && service.id !== 'svc-name') {
    const linked = vessel.ownerId === ownerId
      || (Boolean(organizationId) && vessel.organizationId === organizationId)
      || (vessel.agentIds ?? []).includes(userId);
    if (!linked) {
      fail('authorised-representative', 'You are not the owner or an authorised representative of this vessel', 'Claim the vessel first, or ask the owner to link you.');
    }
  }

  if (vessel && service.renewal) {
    const certificate = state.certificates.find(item => item.vesselId === vessel.id);
    if (!certificate) {
      fail('certificate-exists', 'A certificate on record is required to renew', 'Request a certificate issuance first.');
    }
  }

  // Conditional checks need a vessel. Before a vessel is chosen they are checked, not enforced; they run again at submission.
  if (vessel) {
    eligibilityRulesFor(service.id).forEach(rule => {
      if (!rule.enabled) return;
      const check = RULE_CHECKS[rule.check];
      if (!check) return;
      if (!check.test(state, vessel, service)) fail(rule.id, rule.label || check.label, rule.nextAction || check.nextAction);
    });
  }

  if (vessel) {
    const pending = state.applications.find((item: ApplicationRecord) =>
      item.vesselId === vessel.id && item.serviceId === service.id && !TERMINAL_APPLICATION.includes(item.status)
    );
    if (pending) {
      fail('no-pending-request', `A request for this vessel is already in progress (${pending.id})`, 'Wait for the open request to finish, or track it.');
    }
  }

  return { eligible: failed.length === 0, failed };
}

export interface ApprovalState extends EngineState {}

// What still blocks a final approval (spec 8.3, 19).
export function approvalBlockers(application: ApplicationRecord, state: ApprovalState): string[] {
  const blockers: string[] = [];
  if (application.recommendation?.decision !== 'approve') {
    blockers.push('An officer must recommend approval first.');
  }
  const unverified = state.documents.filter(item => item.applicationId === application.id && item.required && item.status !== 'Verified');
  if (unverified.length) {
    blockers.push(`${unverified.length} required document(s) are not verified.`);
  }
  const inspection = state.inspections.find(item => item.applicationId === application.id);
  if (inspection?.status === INSPECTION_STATES.FAILED) {
    blockers.push('The inspection failed.');
  } else if (inspection?.status === INSPECTION_STATES.CONDITIONAL) {
    blockers.push('Corrective actions from the inspection are still outstanding.');
  }
  return blockers;
}
