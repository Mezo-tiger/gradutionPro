// Ported from assets/review.js: officer document decisions, recommendation, notes, manager rejection,
// return to officer, queues, and the owner's replacement upload.
import { ROLE, PERMISSION, STATUS, assertActorPermission, assertTransition } from './domain';
import { nextSeqId } from './ids';
import { approvalBlockers } from './eligibility';
import type { WorkflowActor, WorkflowApplication, WorkflowState } from './workflow.model';

export const REJECTION_CATEGORIES: readonly string[] = [
  'Incomplete Documents', 'Eligibility', 'Regulatory Requirement', 'Incorrect Information', 'Other',
];
export const RESPONSE_DAYS = 14;

const TERMINAL: readonly string[] = [STATUS.REJECTED, STATUS.CANCELLED, STATUS.EXPIRED, STATUS.ISSUED];

export interface ReviewDocument {
  id: string;
  applicationId: string;
  name: string;
  required: boolean;
  status: string;
  version?: number;
  file?: { name: string; size: number; type: string } | null;
  history?: unknown[];
  replacement?: { reason: string; deadline: string; fulfilledAt?: string } | null;
  reviewedBy?: string;
  reviewedAt?: string;
}

export type ReviewState = Omit<WorkflowState, 'documents'> & { documents: ReviewDocument[] };

function audit(state: ReviewState, actor: WorkflowActor, action: string, entity: string, reason = '', at: Date = new Date()) {
  state.audit.push({ id: nextSeqId('aud', state.audit.map(item => item.id)), actorId: actor.id, action, entity, reason, at: at.toISOString() });
}

function notify(state: ReviewState, role: string, title: string, body: string) {
  state.notifications.push({ id: nextSeqId('not', state.notifications.map(item => item.id)), role: role as never, title, body, read: false });
}

function applicationOrThrow(state: ReviewState, id: string): WorkflowApplication {
  const application = state.applications.find(item => item.id === id);
  if (!application) throw new Error('Application not found.');
  return application;
}

function openOrThrow(application: WorkflowApplication): void {
  if (TERMINAL.includes(application.status)) throw new Error(`A ${application.status.toLowerCase()} application cannot be changed.`);
}

export function documentsFor(state: ReviewState, applicationId: string): ReviewDocument[] {
  return state.documents.filter(item => item.applicationId === applicationId);
}

// Recomputes the flag that the approval rules read.
function syncDocumentFlag(state: ReviewState, application: WorkflowApplication): void {
  const docs = documentsFor(state, application.id).filter(item => item.required);
  application.requiredDocumentsVerified = docs.length > 0 && docs.every(item => item.status === 'Verified');
}

// Approve, reject, or request a replacement for one document (spec 7.6).
export function reviewDocument(
  state: ReviewState,
  documentId: string,
  { decision, reason = '', deadline = null }: { decision: string; reason?: string; deadline?: string | null },
  actor: WorkflowActor,
  at: Date = new Date(),
): ReviewDocument {
  assertActorPermission(actor, PERMISSION.REVIEW);
  if (actor.role !== ROLE.OFFICER) throw new Error('Only an officer verifies documents.');
  const document = state.documents.find(item => item.id === documentId);
  if (!document) throw new Error('Document not found.');
  const application = applicationOrThrow(state, document.applicationId);
  openOrThrow(application);
  const text = String(reason).trim();
  if (decision === 'approve') {
    document.status = 'Verified';
  } else if (decision === 'reject') {
    if (!text) throw new Error('A reason is required to reject a document.');
    document.status = 'Rejected';
  } else if (decision === 'replace') {
    if (!text) throw new Error('A reason is required to request a replacement.');
    const due = deadline ? new Date(deadline) : new Date(at.getTime() + RESPONSE_DAYS * 86400000);
    if (due.getTime() <= at.getTime()) throw new Error('The replacement deadline must be in the future.');
    document.status = 'Needs replacement';
    document.replacement = { reason: text, deadline: due.toISOString().slice(0, 10) };
    notify(state, application.organizationId ? ROLE.COMPANY : ROLE.OWNER, 'Document replacement requested', `${document.name} for ${application.id}: ${text}`);
  } else {
    throw new Error('Choose approve, reject or request replacement.');
  }
  document.reviewedBy = actor.id;
  document.reviewedAt = at.toISOString();
  syncDocumentFlag(state, application);
  audit(state, actor, `DOCUMENT_${decision.toUpperCase()}`, document.id, text, at);
  return document;
}

// Officer's checklist and recommendation (spec 7.3). Approval needs a complete checklist.
export function checklistFor(state: ReviewState, application: WorkflowApplication) {
  const docs = documentsFor(state, application.id).filter(item => item.required);
  const verified = docs.filter(item => item.status === 'Verified').length;
  const blockers = approvalBlockers(application as never, state as never).filter(item => !/must recommend/.test(item));
  return { documents: { verified, total: docs.length }, blockers, complete: docs.length > 0 && verified === docs.length && blockers.length === 0 };
}

export function recommendApplication(
  state: ReviewState,
  applicationId: string,
  { decision, note = '', category = '' }: { decision: string; note?: string; category?: string },
  actor: WorkflowActor,
  at: Date = new Date(),
): WorkflowApplication {
  assertActorPermission(actor, PERMISSION.RECOMMEND);
  if (actor.role !== ROLE.OFFICER) throw new Error('Only an officer recommends an application.');
  const application = applicationOrThrow(state, applicationId);
  if (application.renewal) throw new Error('Renewals are recommended from the renewal screen.');
  openOrThrow(application);
  if (!([STATUS.SUBMITTED, STATUS.RESUBMITTED, STATUS.UNDER_REVIEW] as string[]).includes(application.status)) {
    throw new Error(`An application in "${application.status}" cannot be recommended now.`);
  }
  const text = String(note).trim();
  if (decision === 'approve') {
    const check = checklistFor(state, application);
    if (!check.complete) {
      const reasons: string[] = [];
      if (check.documents.verified < check.documents.total) reasons.push(`${check.documents.total - check.documents.verified} document(s) not verified`);
      reasons.push(...check.blockers);
      throw new Error(`Cannot recommend approval yet: ${reasons.join('; ')}`);
    }
  } else if (decision === 'reject') {
    if (!REJECTION_CATEGORIES.includes(category)) throw new Error('Choose a rejection category.');
    if (!text) throw new Error('A written explanation is required to recommend rejection.');
  } else {
    throw new Error('Choose approve or reject.');
  }
  if (application.status === STATUS.SUBMITTED || application.status === STATUS.RESUBMITTED) {
    assertTransition(application, STATUS.UNDER_REVIEW);
    application.status = STATUS.UNDER_REVIEW;
  }
  assertTransition(application, STATUS.RECOMMENDED);
  application.recommendation = {
    decision, category: decision === 'reject' ? category : null, note: text, officerId: actor.id, at: at.toISOString(),
  } as never;
  application.status = STATUS.RECOMMENDED;
  application.timeline.push({
    label: decision === 'approve' ? 'Officer recommended approval' : `Officer recommended rejection (${category})`,
    actor: actor.name || actor.id, at: at.toISOString(),
  });
  audit(state, actor, decision === 'approve' ? 'RECOMMEND_APPROVAL' : 'RECOMMEND_REJECTION', applicationId, text, at);
  notify(state, ROLE.MANAGER, 'Application ready for decision', `${applicationId}: officer recommends ${decision === 'approve' ? 'approval' : 'rejection'}.`);
  return application;
}

// Internal notes are visible to staff only (spec 7.3).
export function addInternalNote(state: ReviewState, applicationId: string, text: string, actor: WorkflowActor, at: Date = new Date()): WorkflowApplication {
  if (![ROLE.OFFICER, ROLE.MANAGER].includes(actor.role as never)) throw new Error('Only staff can write internal notes.');
  const note = String(text || '').trim();
  if (!note) throw new Error('Write the note before saving.');
  const application = applicationOrThrow(state, applicationId);
  const notes = (application as { internalNotes?: unknown[] }).internalNotes ?? [];
  notes.push({ actorId: actor.id, actorName: actor.name || actor.id, text: note, at: at.toISOString() });
  (application as { internalNotes?: unknown[] }).internalNotes = notes;
  return application;
}

export function managerReject(
  state: ReviewState,
  applicationId: string,
  { category, reason }: { category?: string; reason?: string },
  actor: WorkflowActor,
  at: Date = new Date(),
): WorkflowApplication {
  assertActorPermission(actor, PERMISSION.FINAL_DECISION);
  if (actor.role !== ROLE.MANAGER) throw new Error('Only a manager makes the final rejection.');
  const application = applicationOrThrow(state, applicationId);
  if (application.renewal) throw new Error('Renewals are rejected from the renewal screen.');
  if (!REJECTION_CATEGORIES.includes(category ?? '')) throw new Error('Choose a rejection category.');
  if (!String(reason || '').trim()) throw new Error('A written explanation is required.');
  assertTransition(application, STATUS.REJECTED);
  application.managerDecision = 'reject';
  application.status = STATUS.REJECTED;
  application.timeline.push({ label: `Application rejected (${category}): ${String(reason).trim()}`, actor: actor.name || actor.id, at: at.toISOString() });
  audit(state, actor, 'FINAL_REJECTION', applicationId, `${category}: ${String(reason).trim()}`, at);
  notify(state, application.organizationId ? ROLE.COMPANY : ROLE.OWNER, 'Application rejected', `${applicationId}: ${category}. You may apply again; the new request will be linked to this one.`);
  return application;
}

export function returnToOfficer(state: ReviewState, applicationId: string, { reason }: { reason?: string }, actor: WorkflowActor, at: Date = new Date()): WorkflowApplication {
  assertActorPermission(actor, PERMISSION.FINAL_DECISION);
  if (actor.role !== ROLE.MANAGER) throw new Error('Only a manager returns an application to the officer.');
  if (!String(reason || '').trim()) throw new Error('Give the reason for returning the application.');
  const application = applicationOrThrow(state, applicationId);
  if (application.renewal) throw new Error('Renewals are returned from the renewal screen.');
  assertTransition(application, STATUS.UNDER_REVIEW);
  application.recommendation = null;
  application.status = STATUS.UNDER_REVIEW;
  application.timeline.push({ label: `Returned to officer: ${String(reason).trim()}`, actor: actor.name || actor.id, at: at.toISOString() });
  audit(state, actor, 'RETURN_TO_OFFICER', applicationId, String(reason).trim(), at);
  notify(state, ROLE.OFFICER, 'Application returned for review', `${applicationId}: ${String(reason).trim()}`);
  return application;
}

// Officer queue and manager queue (spec 7.2, 8.2).
export function queueFor(state: ReviewState, role: string): WorkflowApplication[] {
  if (role === ROLE.OFFICER) {
    return state.applications.filter(item => !item.renewal && ([STATUS.SUBMITTED, STATUS.RESUBMITTED, STATUS.UNDER_REVIEW, STATUS.INFO_REQUIRED] as string[]).includes(item.status));
  }
  if (role === ROLE.MANAGER) {
    return state.applications.filter(item => !item.renewal && item.status === STATUS.RECOMMENDED);
  }
  return [];
}

// Owner, company or linked agent uploads the requested replacement (spec 6.7, 12.2).
// The previous version stays in the document's history. The officer then reviews the new file.
export function uploadReplacement(
  state: ReviewState,
  documentId: string,
  { file }: { file: { name: string; size: number; type: string } | null },
  actor: WorkflowActor,
  now: Date = new Date(),
): ReviewDocument {
  const document = state.documents.find(item => item.id === documentId);
  if (!document) throw new Error('Document not found.');
  const application = applicationOrThrow(state, document.applicationId);
  openOrThrow(application);
  const vessel = state.vessels.find(item => item.id === application.vesselId);
  const allowed = (actor.role === ROLE.OWNER && application.ownerId && application.ownerId === actor.ownerId)
    || (actor.role === ROLE.COMPANY && application.organizationId && application.organizationId === actor.organizationId)
    || (actor.role === ROLE.AGENT && vessel && (vessel.agentIds || []).includes(actor.id));
  if (!allowed) throw new Error('Only the responsible owner, company or a linked agent can upload this document.');
  if (document.status !== 'Needs replacement') throw new Error('This document has not been asked for again.');
  const deadline = document.replacement?.deadline;
  if (deadline && now.getTime() > new Date(deadline + 'T23:59:59Z').getTime()) {
    throw new Error(`The replacement deadline (${deadline}) has passed. Contact the officer.`);
  }
  if (!file || !file.name) throw new Error('Choose a file to upload.');
  const ext = (file.name.split('.').pop() ?? '').toLowerCase();
  if (!['pdf', 'jpg', 'jpeg', 'png'].includes(ext)) throw new Error('Unsupported format. Use PDF, JPG or PNG.');
  if (file.size > 10 * 1024 * 1024) throw new Error('The file is larger than 10 MB.');
  if (file.size === 0) throw new Error('The file is empty.');
  document.history = [...(document.history || []), { version: document.version || 1, file: document.file || null, status: document.status, replacedBy: actor.id, at: now.toISOString() }];
  document.version = (document.version || 1) + 1;
  document.file = { name: file.name, size: file.size, type: file.type };
  document.status = 'Uploaded';
  if (document.replacement) document.replacement.fulfilledAt = now.toISOString();
  audit(state, actor, 'UPLOAD_REPLACEMENT', document.id, `version ${document.version}: ${file.name}`, now);
  notify(state, ROLE.OFFICER, 'Replacement uploaded', `${document.name} for ${application.id} needs review.`);
  return document;
}
