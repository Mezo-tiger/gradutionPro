import { PERMISSION, STATUS, ROLE, assertActorPermission } from './domain';
import type { Actor } from './domain';
import { submitClaim } from './claims';
import { snapshotFee } from './fees';
import { addTimeline } from './app-actions';
import { findActiveService } from './catalogue.state';
import { nextId, nextSeqId } from './ids';

export interface ClaimSubmission {
  registration: string;
  imo: string;
  details: string;
  actor: Actor & { id: string; name: string };
  claimant: { ownerId: string | null; organizationId: string | null };
  now?: Date;
}

// Ported from the ownership claim submission in assets/app.js: the vessel is held as a pending claim, an application is created
// for the officer to verify, the audit entry and the officer notification are written. Returns the new application id.
export function submitOwnershipClaim(state: Record<string, any>, input: ClaimSubmission): string {
  const now = input.now ?? new Date();
  assertActorPermission(input.actor, PERMISSION.SUBMIT);
  const service = findActiveService('svc-claim');
  if (!service) throw new Error('The ownership claim service is not available.');
  const applicationId = nextId('CLM', state['applications']);
  const vessel = submitClaim(state as never, { identifiers: { registration: input.registration, imo: input.imo }, basis: input.details, claimant: input.claimant } as never);
  const fee = snapshotFee(service, null);
  const application = {
    id: applicationId, feeVersion: fee.version, feeSnapshot: fee, serviceId: 'svc-claim', vesselId: vessel.id,
    ownerId: input.claimant.ownerId, organizationId: input.claimant.organizationId, status: STATUS.SUBMITTED,
    assignedOfficerId: 'usr-officer', recommendation: null, managerDecision: null, requiredDocumentsVerified: false,
    invoiceId: null, waiver: null, timeline: [] as { label: string; actor: string; at: string }[], evidence: [] as string[],
  };
  state['applications'].push(application);
  addTimeline(application, 'Ownership claim submitted', input.actor.name, now);
  state['audit'].push({ id: nextSeqId('aud', state['audit'].map((item: { id: string }) => item.id)), actorId: input.actor.id, action: 'SUBMIT_OWNERSHIP_CLAIM', entity: applicationId, reason: '', at: now.toISOString() });
  state['notifications'].push({ id: nextId('not', state['notifications']), role: ROLE.OFFICER, title: 'Ownership claim assigned', body: `${applicationId} requires verification.`, read: false });
  return applicationId;
}
