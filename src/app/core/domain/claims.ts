// Ported from assets/domain.js: claiming an existing vessel (spec 6.3). The vessel is linked only after an officer verifies.
import { assertMachineTransition } from './domain';
import { findVesselByIdentifier } from './eligibility';
import type { EngineState } from './engine.model';

export const CLAIM_STATUS = Object.freeze({ PENDING: 'Pending verification', VERIFIED: 'Verified', REJECTED: 'Rejected' });

export const CLAIM_TRANSITIONS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'Pending verification': ['Verified', 'Rejected'],
  Verified: [],
  Rejected: [],
});

// Organisations are verified once, by an officer (spec 5.4).
export const ORGANIZATION_TRANSITIONS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'Pending verification': ['Active', 'Rejected'],
  Active: [],
  Rejected: [],
});

export interface ClaimVessel {
  id: string;
  name?: string;
  imo?: string;
  registration?: string;
  ownerId: string | null;
  organizationId: string | null;
  pendingClaim?: {
    status: string;
    claimantOwnerId: string | null;
    claimantOrganizationId: string | null;
    basis: string;
    decidedBy: string | null;
    reason: string | null;
  } | null;
}

export interface ClaimState extends EngineState {
  vessels: ClaimVessel[];
}

export interface ClaimInput {
  identifiers: { imo?: string | null; registration?: string | null };
  basis?: string;
  claimant: { ownerId?: string | null; organizationId?: string | null };
}

export function submitClaim(state: ClaimState, { identifiers, basis, claimant }: ClaimInput): ClaimVessel {
  const vessel = findVesselByIdentifier(state as never, identifiers) as unknown as ClaimVessel | null;
  if (!vessel) throw new Error('No vessel matches that IMO or registration number.');
  const linked = (claimant.ownerId && vessel.ownerId === claimant.ownerId)
    || (claimant.organizationId && vessel.organizationId === claimant.organizationId);
  if (linked) throw new Error('This vessel is already linked to your account.');
  if (vessel.pendingClaim?.status === CLAIM_STATUS.PENDING) {
    throw new Error('A claim for this vessel is already pending verification.');
  }
  if (!basis || String(basis).trim().length < 10) throw new Error('Describe the basis of your ownership.');
  vessel.pendingClaim = {
    status: CLAIM_STATUS.PENDING,
    claimantOwnerId: claimant.ownerId || null,
    claimantOrganizationId: claimant.organizationId || null,
    basis: String(basis).trim(),
    decidedBy: null,
    reason: null,
  };
  return vessel;
}

export interface ClaimDecision { decision: string; reason?: string; actorId: string }

export function decideClaim(state: ClaimState, vesselId: string, { decision, reason, actorId }: ClaimDecision): ClaimVessel {
  const vessel = state.vessels.find(item => item.id === vesselId);
  if (!vessel?.pendingClaim) throw new Error('There is no claim to decide on this vessel.');
  const claim = vessel.pendingClaim;
  const target = decision === 'approve' ? CLAIM_STATUS.VERIFIED : CLAIM_STATUS.REJECTED;
  assertMachineTransition(claim.status, target, CLAIM_TRANSITIONS as never, 'claim');
  if (decision !== 'approve' && !String(reason || '').trim()) throw new Error('A written reason is required to reject a claim.');
  claim.status = target;
  claim.decidedBy = actorId;
  claim.reason = reason ? String(reason).trim() : null;
  if (decision === 'approve') {
    vessel.ownerId = claim.claimantOwnerId;
    vessel.organizationId = claim.claimantOrganizationId;
  }
  return vessel;
}

export function isClaimPendingVessel(vessel: { pendingClaim?: { status: string } | null } | null | undefined): boolean {
  return vessel?.pendingClaim?.status === CLAIM_STATUS.PENDING;
}
