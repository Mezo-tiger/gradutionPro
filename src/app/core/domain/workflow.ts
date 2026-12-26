// Ported from assets/workflow.js: renewals and inspections, with their permissions and state rules.
import {
  ROLE, PERMISSION, STATUS, INSPECTION_STATES, INSPECTION_TRANSITIONS, assertActorPermission,
  assertMachineTransition, canCancelInspection,
} from './domain';
import { RENEWAL_STATES, RENEWAL_TRANSITIONS } from './renewal-states';
import { findActiveService } from './catalogue.state';
import { evaluateEligibility, approvalBlockers } from './eligibility';
import { snapshotFee } from './fees';
import { nextSeqId } from './ids';
import type { WorkflowActor, WorkflowApplication, WorkflowState, Renewal, WorkflowInspection, Invoice, WorkflowCertificate } from './workflow.model';

type At = Date;

function auditEntry(state: WorkflowState, actor: WorkflowActor, action: string, entity: string, reason = '', at: At = new Date()) {
  state.audit.push({ id: nextSeqId('aud', state.audit.map(item => item.id)), actorId: actor.id, action, entity, reason, at: at.toISOString() });
}

function notify(state: WorkflowState, role: string, title: string, body: string) {
  state.notifications.push({ id: nextSeqId('not', state.notifications.map(item => item.id)), role: role as never, title, body, read: false });
}

const renewalService = () => findActiveService('svc-renew')!;

// ---------------------------------------------------------------------------
// Renewals
// ---------------------------------------------------------------------------
function renewalOf(application: WorkflowApplication): Renewal {
  if (!application.renewal) throw new Error('This application is not a renewal.');
  return application.renewal;
}

function financeSettled(application: WorkflowApplication, state: WorkflowState): boolean {
  const renewal = renewalOf(application);
  if (renewal.financeSettled) return true;
  if (renewal.waiver?.approved) return true;
  const invoice = state.invoices.find(item => item.id === renewal.invoiceId);
  return invoice?.status === 'Paid';
}

function renewalRecord(_application: unknown, _state: unknown, { state: renewalState, ...extra }: { state: string } & Partial<Renewal> & { origin?: string }): Renewal {
  return { state: renewalState, invoiceId: null, waiver: null, financeSettled: false, recommendation: null, ...extra };
}

// Owner or company renewal. The owner pays at submission (spec 6.10), so the request is financially settled.
export function submitRenewal(
  state: WorkflowState,
  { vesselId, certificateId, note = '' }: { vesselId: string; certificateId: string; note?: string },
  actor: WorkflowActor,
  at: At = new Date(),
): WorkflowApplication {
  assertActorPermission(actor, PERMISSION.SUBMIT);
  if (![ROLE.OWNER, ROLE.COMPANY].includes(actor.role as never)) {
    throw new Error('Renewals are submitted by the owner or company. Authorised agents cannot pay for them.');
  }
  const vessel = state.vessels.find(item => item.id === vesselId);
  if (!vessel) throw new Error('Choose a vessel.');
  const certificate = state.certificates.find(item => item.id === certificateId && item.vesselId === vessel.id);
  if (!certificate) throw new Error('Choose the certificate to renew.');
  const check = evaluateEligibility(state as never, {
    service: renewalService(), vessel: vessel as never, applicantRole: actor.role,
    userId: actor.id, ownerId: actor.ownerId, organizationId: actor.organizationId,
  });
  if (!check.eligible) throw new Error(`${check.failed[0].label}. ${check.failed[0].nextAction}`);

  const fee = snapshotFee(renewalService(), vessel as never);
  const invoiceId = nextSeqId('INV', state.invoices.map(item => item.id));
  const applicationId = nextSeqId('REN', state.applications.map(item => item.id));
  state.invoices.push({
    id: invoiceId, applicationId, ownerId: vessel.ownerId, organizationId: vessel.organizationId,
    amount: fee.total, status: 'Paid', note: 'Renewal fee (paid at submission)', items: fee.items, createdBy: actor.id,
  });
  const application: WorkflowApplication = {
    id: applicationId, serviceId: 'svc-renew', vesselId: vessel.id, certificateId: certificate.id,
    ownerId: vessel.ownerId, organizationId: vessel.organizationId, status: STATUS.SUBMITTED,
    assignedOfficerId: 'usr-officer', recommendation: null, managerDecision: null,
    requiredDocumentsVerified: false, invoiceId, waiver: null, feeVersion: fee.version, feeSnapshot: fee,
    renewal: renewalRecord(null, state, { state: RENEWAL_STATES.REQUESTED, invoiceId, financeSettled: true, origin: 'owner' }),
    timeline: [{ label: 'Renewal submitted and fee paid', actor: actor.name || actor.id, at: at.toISOString() }],
  };
  state.applications.push(application);
  auditEntry(state, actor, 'SUBMIT_RENEWAL', applicationId, note, at);
  notify(state, ROLE.OFFICER, 'Renewal assigned', `${applicationId} requires recommendation.`);
  return application;
}

// Manager-created renewal (spec 15.1). The owner is read from the vessel record.
export function createManagerRenewal(state: WorkflowState, { certificateId }: { certificateId: string }, actor: WorkflowActor, at: At = new Date()): WorkflowApplication {
  assertActorPermission(actor, PERMISSION.FINAL_DECISION);
  const certificate = state.certificates.find(item => item.id === certificateId);
  if (!certificate) throw new Error('Choose an existing certificate.');
  const vessel = state.vessels.find(item => item.id === certificate.vesselId);
  if (!vessel) throw new Error('The certificate has no vessel record.');
  if (!vessel.ownerId && !vessel.organizationId) throw new Error('The vessel has no responsible owner on record.');
  const fee = snapshotFee(renewalService(), vessel as never);
  const applicationId = nextSeqId('REN', state.applications.map(item => item.id));
  const application: WorkflowApplication = {
    id: applicationId, serviceId: 'svc-renew', vesselId: vessel.id, certificateId: certificate.id,
    ownerId: vessel.ownerId, organizationId: vessel.organizationId, status: STATUS.UNDER_REVIEW,
    assignedOfficerId: 'usr-officer', recommendation: null, managerDecision: null,
    requiredDocumentsVerified: true, invoiceId: null, waiver: null, feeVersion: fee.version, feeSnapshot: fee,
    renewal: renewalRecord(null, state, { state: RENEWAL_STATES.REQUESTED, origin: 'manager' }),
    timeline: [{ label: 'Renewal initiated by Manager', actor: actor.name || actor.id, at: at.toISOString() }],
  };
  state.applications.push(application);
  auditEntry(state, actor, 'INITIATE_ADMIN_RENEWAL', applicationId, `Certificate ${certificate.number}`, at);
  notify(state, ROLE.OFFICER, 'Renewal needs recommendation', `${applicationId} was initiated by a manager.`);
  return application;
}

// Officer recommendation. The officer cannot approve, invoice, waive or issue.
export function recommendRenewal(
  state: WorkflowState,
  applicationId: string,
  { decision, note = '' }: { decision: string; note?: string },
  actor: WorkflowActor,
  at: At = new Date(),
): WorkflowApplication {
  assertActorPermission(actor, PERMISSION.RECOMMEND);
  if (actor.role !== ROLE.OFFICER) throw new Error('Only an officer recommends renewals.');
  const application = state.applications.find(item => item.id === applicationId);
  if (!application) throw new Error('Renewal not found.');
  const renewal = renewalOf(application);
  if (!['approve', 'reject'].includes(decision)) throw new Error('Choose approve or reject.');
  if (decision === 'reject' && !String(note).trim()) throw new Error('A written reason is required to recommend rejection.');
  assertMachineTransition(renewal.state, RENEWAL_STATES.RECOMMENDED, RENEWAL_TRANSITIONS, 'renewal');
  renewal.state = RENEWAL_STATES.RECOMMENDED;
  renewal.recommendation = { decision, note: String(note).trim(), officerId: actor.id, at: at.toISOString() };
  application.recommendation = renewal.recommendation;
  application.status = STATUS.RECOMMENDED;
  application.timeline.push({
    label: decision === 'approve' ? 'Officer recommended renewal' : 'Officer recommended rejection',
    actor: actor.name || actor.id, at: at.toISOString(),
  });
  auditEntry(state, actor, decision === 'approve' ? 'RECOMMEND_RENEWAL' : 'RECOMMEND_RENEWAL_REJECTION', applicationId, note, at);
  notify(state, ROLE.MANAGER, 'Renewal recommendation received', `${applicationId} is ready for a decision.`);
  return application;
}

// Manager chooses how the fee is handled after the officer's recommendation.
export function settleRenewalFee(
  state: WorkflowState,
  applicationId: string,
  { option, reason = '' }: { option: string; reason?: string },
  actor: WorkflowActor,
  at: At = new Date(),
): WorkflowApplication {
  const application = state.applications.find(item => item.id === applicationId);
  if (!application) throw new Error('Renewal not found.');
  const renewal = renewalOf(application);
  if (!renewal.recommendation) throw new Error('The officer must recommend this renewal before the fee is settled.');
  if (option === 'invoice') {
    assertActorPermission(actor, PERMISSION.CREATE_INVOICE);
    assertMachineTransition(renewal.state, RENEWAL_STATES.INVOICED, RENEWAL_TRANSITIONS, 'renewal');
    const vessel = state.vessels.find(item => item.id === application.vesselId)!;
    const invoiceId = nextSeqId('INV', state.invoices.map(item => item.id));
    state.invoices.push({
      id: invoiceId, applicationId, ownerId: vessel.ownerId, organizationId: vessel.organizationId,
      amount: application.feeSnapshot.total, status: 'Outstanding', note: 'Renewal fee invoiced by manager',
      items: application.feeSnapshot.items, createdBy: actor.id,
    });
    renewal.invoiceId = invoiceId;
    renewal.state = RENEWAL_STATES.INVOICED;
    application.invoiceId = invoiceId;
    application.status = STATUS.AWAITING_PAYMENT;
    auditEntry(state, actor, 'CREATE_RENEWAL_INVOICE', invoiceId, '', at);
    notify(state, vessel.organizationId ? ROLE.COMPANY : ROLE.OWNER, 'Renewal invoice ready', `${invoiceId} is payable by the vessel's account.`);
  } else if (option === 'waive') {
    assertActorPermission(actor, PERMISSION.WAIVE_FEE);
    if (!String(reason).trim()) throw new Error('A written reason is required to waive the fee.');
    assertMachineTransition(renewal.state, RENEWAL_STATES.WAIVED, RENEWAL_TRANSITIONS, 'renewal');
    renewal.state = RENEWAL_STATES.WAIVED;
    renewal.waiver = { approved: true, reason: String(reason).trim(), managerId: actor.id, at: at.toISOString() };
    application.waiver = renewal.waiver;
    auditEntry(state, actor, 'AUTHORIZE_FEE_WAIVER', applicationId, reason, at);
  } else {
    throw new Error('Choose invoice or waiver.');
  }
  return application;
}

// The owner or company pays an invoice. Staff never pay (spec 1, 10.3).
export function payInvoice(state: WorkflowState, invoiceId: string, actor: WorkflowActor, at: At = new Date()): Invoice {
  assertActorPermission(actor, PERMISSION.PAY);
  if (![ROLE.OWNER, ROLE.COMPANY].includes(actor.role as never)) throw new Error("Only the vessel's owner account can pay.");
  const invoice = state.invoices.find(item => item.id === invoiceId);
  if (!invoice) throw new Error('Invoice not found.');
  const mine = actor.role === ROLE.OWNER ? invoice.ownerId === actor.ownerId : invoice.organizationId === actor.organizationId;
  if (!mine) throw new Error('This invoice belongs to another account.');
  if (invoice.status !== 'Outstanding') throw new Error(`This invoice is already ${invoice.status.toLowerCase()}.`);
  invoice.status = 'Paid';
  invoice.paidAt = at.toISOString();
  state.payments.push({
    id: nextSeqId('PAY', state.payments.map(item => item.id)), invoiceId, amount: invoice.amount,
    method: 'Simulated', status: 'Test outcome recorded', at: at.toISOString(),
  });
  const application = state.applications.find(item => item.id === invoice.applicationId);
  if (application?.renewal?.state === RENEWAL_STATES.INVOICED) {
    assertMachineTransition(application.renewal.state, RENEWAL_STATES.APPROVED, RENEWAL_TRANSITIONS, 'renewal');
    application.renewal.state = RENEWAL_STATES.APPROVED;
    application.renewal.financeSettled = true;
    application.status = STATUS.APPROVED;
    application.timeline.push({ label: 'Invoice paid. Renewal approved', actor: actor.name || actor.id, at: at.toISOString() });
  }
  auditEntry(state, actor, 'PAY_INVOICE', invoiceId, '', at);
  return invoice;
}

// Manager's final approval of a renewal after the officer's recommendation.
export function approveRenewal(state: WorkflowState, applicationId: string, actor: WorkflowActor, at: At = new Date()): WorkflowApplication {
  assertActorPermission(actor, PERMISSION.FINAL_DECISION);
  const application = state.applications.find(item => item.id === applicationId);
  if (!application) throw new Error('Renewal not found.');
  const renewal = renewalOf(application);
  const blockers = approvalBlockers(application as never, state as never);
  if (blockers.length) throw new Error(`Approval blocked: ${blockers.join(' ')}`);
  if (!financeSettled(application, state)) throw new Error('The fee must be paid or waived before approval.');
  assertMachineTransition(renewal.state, RENEWAL_STATES.APPROVED, RENEWAL_TRANSITIONS, 'renewal');
  renewal.state = RENEWAL_STATES.APPROVED;
  application.managerDecision = 'approve';
  application.status = STATUS.APPROVED;
  auditEntry(state, actor, 'APPROVE_RENEWAL', applicationId, '', at);
  return application;
}

export function rejectRenewal(
  state: WorkflowState,
  applicationId: string,
  { category, reason }: { category?: string; reason?: string },
  actor: WorkflowActor,
  at: At = new Date(),
): WorkflowApplication {
  assertActorPermission(actor, PERMISSION.FINAL_DECISION);
  if (!String(reason || '').trim()) throw new Error('A written explanation is required to reject a renewal.');
  const application = state.applications.find(item => item.id === applicationId);
  if (!application) throw new Error('Renewal not found.');
  const renewal = renewalOf(application);
  assertMachineTransition(renewal.state, RENEWAL_STATES.REJECTED, RENEWAL_TRANSITIONS, 'renewal');
  renewal.state = RENEWAL_STATES.REJECTED;
  application.managerDecision = 'reject';
  application.status = STATUS.REJECTED;
  auditEntry(state, actor, 'REJECT_RENEWAL', applicationId, `${category || 'Other'}: ${reason}`, at);
  return application;
}

// Certificate issue after approval (spec 8.4). A renewal extends the certificate by one year (placeholder term).
export function issueRenewal(state: WorkflowState, applicationId: string, actor: WorkflowActor, at: At = new Date()): WorkflowCertificate {
  assertActorPermission(actor, PERMISSION.ISSUE_CERTIFICATE);
  const application = state.applications.find(item => item.id === applicationId);
  if (!application) throw new Error('Renewal not found.');
  const renewal = renewalOf(application);
  const blockers = approvalBlockers(application as never, state as never);
  if (blockers.length) throw new Error(`Issue blocked: ${blockers.join(' ')}`);
  if (!financeSettled(application, state)) throw new Error('The fee must be paid or waived before the certificate is issued.');
  assertMachineTransition(renewal.state, RENEWAL_STATES.ISSUED, RENEWAL_TRANSITIONS, 'renewal');
  const expiry = new Date(at);
  expiry.setFullYear(expiry.getFullYear() + 1);
  const certificate = {
    id: nextSeqId('cert', state.certificates.map(item => item.id)),
    number: `SAF-${at.getFullYear()}-${String(state.certificates.length + 11000).padStart(5, '0')}`,
    vesselId: application.vesselId, applicationId, type: 'Renewed Safety Certificate',
    status: 'Valid', expiresAt: expiry.toISOString().slice(0, 10), supersedes: application.certificateId || null,
  };
  state.certificates.push(certificate);
  renewal.state = RENEWAL_STATES.ISSUED;
  application.status = STATUS.ISSUED;
  auditEntry(state, actor, 'ISSUE_CERTIFICATE', certificate.number, applicationId, at);
  return certificate;
}

// ---------------------------------------------------------------------------
// Inspections
// ---------------------------------------------------------------------------
export function requestInspection(
  state: WorkflowState,
  { vesselId, inspectionType, preferredDate, location, notes = '' }: { vesselId: string; inspectionType?: string; preferredDate?: string; location?: string; notes?: string },
  actor: WorkflowActor,
  at: At = new Date(),
): WorkflowInspection {
  assertActorPermission(actor, PERMISSION.SUBMIT);
  if (![ROLE.OWNER, ROLE.COMPANY, ROLE.AGENT].includes(actor.role as never)) {
    throw new Error('Only owners, companies and their agents can request an inspection.');
  }
  const vessel = state.vessels.find(item => item.id === vesselId);
  if (!vessel) throw new Error('Choose a vessel.');
  // Representation only. The duplicate-request rule runs before the application is stored.
  const represented = vessel.ownerId === actor.ownerId
    || Boolean(actor.organizationId && vessel.organizationId === actor.organizationId)
    || (vessel.agentIds ?? []).includes(actor.id);
  if (!represented) throw new Error('You are not the owner or an authorised representative of this vessel.');
  if (!preferredDate) throw new Error('Give a preferred date.');
  if (!String(location || '').trim()) throw new Error('Give the inspection location.');
  const record: WorkflowInspection = {
    id: nextSeqId('ins', state.inspections.map(item => item.id)),
    vesselId, applicationId: null, status: INSPECTION_STATES.REQUESTED,
    inspectionType: inspectionType || 'Safety inspection',
    preferredDate, location: String(location).trim(), notes: String(notes).trim(), requestedBy: actor.id,
    scheduledAt: null, inspector: null, outcome: 'Pending', result: null,
  };
  state.inspections.push(record);
  auditEntry(state, actor, 'REQUEST_INSPECTION', record.id, '', at);
  notify(state, ROLE.OFFICER, 'Inspection requested', `${record.id} needs a date and an inspector.`);
  return record;
}

export function scheduleInspection(
  state: WorkflowState,
  inspectionId: string,
  { scheduledAt, inspector, location }: { scheduledAt: string; inspector: string; location?: string },
  actor: WorkflowActor,
  at: At = new Date(),
): WorkflowInspection {
  assertActorPermission(actor, PERMISSION.REVIEW);
  const record = state.inspections.find(item => item.id === inspectionId);
  if (!record) throw new Error('Inspection not found.');
  if (!scheduledAt || new Date(scheduledAt).getTime() <= at.getTime()) throw new Error('The inspection date must be in the future.');
  if (!String(inspector || '').trim()) throw new Error('Assign an inspector.');
  assertMachineTransition(record.status, INSPECTION_STATES.SCHEDULED, INSPECTION_TRANSITIONS, 'inspection');
  record.status = INSPECTION_STATES.SCHEDULED;
  record.scheduledAt = scheduledAt;
  record.inspector = String(inspector).trim();
  record.location = String(location || record.location).trim();
  record.outcome = 'Scheduled';
  const vessel = state.vessels.find(item => item.id === record.vesselId);
  notify(state, vessel?.organizationId ? ROLE.COMPANY : ROLE.OWNER, 'Inspection scheduled', `${record.id} is scheduled. Accept or propose one new date.`);
  auditEntry(state, actor, 'SCHEDULE_INSPECTION', record.id, record.inspector, at);
  return record;
}

export function cancelInspection(state: WorkflowState, inspectionId: string, { reason }: { reason?: string }, actor: WorkflowActor, at: At = new Date()): WorkflowInspection {
  if (!String(reason || '').trim()) throw new Error('A reason is required to cancel an inspection.');
  const record = state.inspections.find(item => item.id === inspectionId);
  if (!record) throw new Error('Inspection not found.');
  if (![ROLE.OWNER, ROLE.COMPANY, ROLE.AGENT, ROLE.OFFICER].includes(actor.role as never)) throw new Error('Your role cannot cancel inspections.');
  if (record.status === INSPECTION_STATES.SCHEDULED && !canCancelInspection(record as never, at)) {
    throw new Error('Inspections can be cancelled only up to 24 hours before the slot.');
  }
  assertMachineTransition(record.status, INSPECTION_STATES.CANCELLED, INSPECTION_TRANSITIONS, 'inspection');
  record.status = INSPECTION_STATES.CANCELLED;
  record.outcome = 'Cancelled';
  auditEntry(state, actor, 'CANCEL_INSPECTION', record.id, reason, at);
  return record;
}

const RESULT_TARGET: Record<string, string> = {
  passed: INSPECTION_STATES.PASSED,
  conditional: INSPECTION_STATES.CONDITIONAL,
  failed: INSPECTION_STATES.FAILED,
};

export function recordInspectionResult(
  state: WorkflowState,
  inspectionId: string,
  { result, notes = '' }: { result: string; notes?: string },
  actor: WorkflowActor,
  at: At = new Date(),
): WorkflowInspection {
  assertActorPermission(actor, PERMISSION.REVIEW);
  const record = state.inspections.find(item => item.id === inspectionId);
  if (!record) throw new Error('Inspection not found.');
  const target = Object.prototype.hasOwnProperty.call(RESULT_TARGET, result) ? RESULT_TARGET[result] : undefined;
  if (!target) throw new Error('Choose Passed, Conditional or Failed.');
  const application = state.applications.find(item => item.id === record.applicationId);
  const locked = [STATUS.RECOMMENDED, STATUS.AWAITING_PAYMENT, STATUS.PAID, STATUS.PENDING_APPROVAL, STATUS.APPROVED, STATUS.ISSUED] as string[];
  if (application && locked.includes(application.status) && record.status !== INSPECTION_STATES.CORRECTED) {
    throw new Error('The result cannot change after the application went to the Manager. Record a new inspection with a reason instead.');
  }
  assertMachineTransition(record.status, target, INSPECTION_TRANSITIONS, 'inspection');
  record.status = target;
  record.result = result;
  record.outcome = target;
  record.notes = String(notes).trim();
  auditEntry(state, actor, 'RECORD_INSPECTION_RESULT', record.id, target, at);
  return record;
}

export function submitCorrection(state: WorkflowState, inspectionId: string, { evidence }: { evidence?: string }, actor: WorkflowActor, at: At = new Date()): WorkflowInspection {
  assertActorPermission(actor, PERMISSION.SUBMIT);
  const record = state.inspections.find(item => item.id === inspectionId);
  if (!record) throw new Error('Inspection not found.');
  if (!String(evidence || '').trim()) throw new Error('Attach or name the corrective-action evidence.');
  assertMachineTransition(record.status, INSPECTION_STATES.CORRECTED, INSPECTION_TRANSITIONS, 'inspection');
  record.status = INSPECTION_STATES.CORRECTED;
  record.outcome = 'Corrected';
  record.correctionEvidence = String(evidence).trim();
  auditEntry(state, actor, 'SUBMIT_CORRECTION', record.id, record.correctionEvidence, at);
  return record;
}

export function passCorrection(state: WorkflowState, inspectionId: string, actor: WorkflowActor, at: At = new Date()): WorkflowInspection {
  assertActorPermission(actor, PERMISSION.REVIEW);
  const record = state.inspections.find(item => item.id === inspectionId);
  if (!record) throw new Error('Inspection not found.');
  assertMachineTransition(record.status, INSPECTION_STATES.PASSED, INSPECTION_TRANSITIONS, 'inspection');
  record.status = INSPECTION_STATES.PASSED;
  record.outcome = 'Passed';
  auditEntry(state, actor, 'PASS_CORRECTED_INSPECTION', record.id, '', at);
  return record;
}
