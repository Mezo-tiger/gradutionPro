// Ported from the direct actions in assets/app.js (no dialog): the replacement resubmission, the Officer's approval
// recommendation and document decisions (in review.ts), and the Manager's final approval.
// The source's own timeline and audit helpers are kept as they are: timeline entries go first, and audit ids use AUD-.
import { STATUS, PERMISSION } from './domain';
import { assertTransition } from './domain';
import { approvalBlockers } from './eligibility';
import { approveRenewal } from './workflow';
import { nextId } from './ids';

export interface ActionState {
  applications: { id: string; status: string; renewal?: unknown; managerDecision?: string | null; requiredDocumentsVerified: boolean; invoiceId: string | null; waiver: { approved: boolean; reason?: string; managerId?: string; at?: string } | null; timeline: { label: string; actor: string; at: string }[]; recommendation: unknown; vesselId: string | null; serviceId?: string; organizationId?: string | null; ownerId?: string | null }[];
  documents: { id: string; applicationId: string; status: string }[];
  audit: { id: string; actorId: string; action: string; entity: string; reason: string; at: string }[];
  invoices: { id: string; status: string; [key: string]: unknown }[];
  notifications?: unknown[];
  organizations?: unknown[];
  users?: unknown[];
  [key: string]: unknown;
}

export interface ActionActor { id: string; name?: string; role?: string; ownerId?: string | null; organizationId?: string | null; teamAccess?: string | null }

// addTimeline() in the source: the newest entry goes first.
export function addTimeline(application: { timeline: { label: string; actor: string; at: string }[] }, label: string, actor: string, now: Date = new Date()): void {
  application.timeline.unshift({ label, actor, at: now.toISOString() });
}

// audit() in the source (not the workflow's audit): newest first, with AUD- ids.
export function appAudit(state: ActionState, actorId: string, action: string, entity: string, reason = '', now: Date = new Date()): void {
  state.audit.unshift({ id: nextId('AUD', state.audit), actorId, action, entity, reason, at: now.toISOString() });
}

// respond-info: the owner or company uploads the requested evidence and resubmits. All of the application's documents
// are marked verified, as the source does, and the application goes back to the Officer.
export function resubmitAfterInfo(state: ActionState, applicationId: string, actor: ActionActor, now: Date = new Date()): void {
  const application = state.applications.find(item => item.id === applicationId);
  if (!application) throw new Error('Application not found.');
  application.status = STATUS.RESUBMITTED;
  application.requiredDocumentsVerified = true;
  state.documents.filter(item => item.applicationId === applicationId).forEach(document => { document.status = 'Verified'; });
  addTimeline(application, 'Additional information supplied and resubmitted', actor.name ?? '', now);
  appAudit(state, actor.id, 'RESUBMIT_APPLICATION', applicationId, '', now);
}

// manager-approve: a renewal is approved by the renewal rule; any other application needs no blocker left.
export function approveByManager(state: ActionState & Record<string, unknown>, applicationId: string, actor: ActionActor, now: Date = new Date()): void {
  const application = state.applications.find(item => item.id === applicationId);
  if (!application) throw new Error('Application not found.');
  if (application.renewal) {
    approveRenewal(state as never, applicationId, actor as never, now);
    return;
  }
  const blockers = approvalBlockers(application as never, state as never);
  if (blockers.length) throw new Error(`Approval blocked: ${blockers.join(' ')}`);
  // Decision D5 (approved by the client): the fee must be paid or waived before the final approval. A service without a fee has no invoice.
  const feeInvoice = state.invoices.find(item => item.id === application.invoiceId);
  const feeSettled = application.waiver?.approved === true || feeInvoice?.status === 'Paid';
  if (application.invoiceId && !feeSettled) throw new Error('The fee must be paid or waived before approval.');
  assertTransition(application, STATUS.APPROVED);
  application.managerDecision = 'approve';
  application.status = STATUS.APPROVED;
  addTimeline(application, 'Final approval recorded', actor.name ?? '', now);
  appAudit(state, actor.id, 'FINAL_APPROVAL', applicationId, '', now);
}

export { PERMISSION };
