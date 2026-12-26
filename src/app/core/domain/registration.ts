// Ported from the payment and submission of the registration wizard (wizard-pay) in assets/app.js.
// The vessel, its paid invoice, its documents and the application are created together. A refused change creates nothing.
import { STATUS, PERMISSION, ROLE, VESSEL_STATES, assertActorPermission } from './domain';
import { evaluateEligibility, findDuplicateVessel } from './eligibility';
import { snapshotFee } from './fees';
import { nextId } from './ids';
import { requiredDocuments } from './documents';
import { useReservation, nameAvailability } from './names';
import { addTimeline, appAudit } from './app-actions';
import type { WizardDraft } from './wizard';
import { findActiveService } from './catalogue.state';

export interface RegistrationActor { id: string; name?: string; role: string; ownerId?: string | null; organizationId?: string | null }

export function submitRegistration(
  state: Record<string, any>,
  draft: WizardDraft & Record<string, any>,
  actor: RegistrationActor,
  now: Date = new Date(),
): { applicationId: string; vesselId: string } {
  const service = findActiveService('svc-register')!;
  const role = actor.role as never;
  const applicationId = nextId('APP', state['applications']);
  const vesselId = nextId('ves', state['vessels']);
  const invoiceId = nextId('INV', state['invoices']);
  assertActorPermission(actor as never, PERMISSION.SUBMIT);
  const check = evaluateEligibility(state as never, { service, vessel: null, applicantRole: role, userId: actor.id, ownerId: actor.ownerId, organizationId: actor.organizationId });
  if (!check.eligible) throw new Error(`${check.failed[0].label}. ${check.failed[0].nextAction}`);
  const name = String(draft.name ?? '');
  const reserved = useReservation(state as never, name, actor as never, vesselId, now);
  if (!reserved) {
    const availability = nameAvailability(state as never, name, now);
    if (!availability.available) throw new Error(availability.reason ?? 'This name is not available.');
  }
  const duplicate = findDuplicateVessel(state as never, { imo: String(draft.imo ?? '') });
  if (duplicate) throw new Error(`${duplicate.name} is already registered (${duplicate.imo}). If you are the owner, use Claim Existing Vessel.`);
  const grossTonnage = Number(draft.grossTonnage) || 0;
  const fee = snapshotFee(service, { grossTonnage, type: draft.type } as never);
  const docs = requiredDocuments(service, { type: draft.type, grossTonnage } as never, role);
  (state['vessels'] as unknown[]).push({
    id: vesselId, name: draft.name, imo: draft.imo, flag: draft.flag, callSign: draft.callSign || '',
    registration: 'Pending', ownerId: role === ROLE.OWNER ? actor.ownerId : null,
    organizationId: role === ROLE.COMPANY ? actor.organizationId : null, type: draft.type,
    grossTonnage, netTonnage: Number(draft.netTonnage), length: Number(draft.length), breadth: Number(draft.breadth),
    draft: Number(draft.draft), engine: draft.engine, builder: draft.builder, yearBuilt: Number(draft.yearBuilt),
    status: VESSEL_STATES.PENDING_REGISTRATION, agentIds: [],
  });
  (state['invoices'] as unknown[]).push({
    id: invoiceId, applicationId, ownerId: role === ROLE.OWNER ? actor.ownerId : null,
    organizationId: role === ROLE.COMPANY ? actor.organizationId : null, amount: fee.total, status: 'Paid',
    note: 'Vessel registration fee', items: fee.items, createdBy: actor.id,
  });
  docs.forEach(doc => {
    (state['documents'] as unknown[]).push({ id: nextId('doc', state['documents']), applicationId, vesselId, name: doc.name, status: 'Uploaded', required: true, file: draft.files?.[doc.name] || null });
  });
  const application = {
    id: applicationId, feeVersion: fee.version, feeSnapshot: fee, serviceId: 'svc-register', vesselId,
    ownerId: role === ROLE.OWNER ? actor.ownerId : null, organizationId: role === ROLE.COMPANY ? actor.organizationId : null,
    status: STATUS.SUBMITTED, assignedOfficerId: 'usr-officer', recommendation: null, managerDecision: null,
    requiredDocumentsVerified: false, invoiceId, waiver: null, timeline: [] as { label: string; actor: string; at: string }[],
  };
  (state['applications'] as unknown[]).push(application);
  addTimeline(application as never, 'Application submitted and fee paid', actor.name ?? '', now);
  appAudit(state as never, actor.id, 'SUBMIT_APPLICATION', applicationId, '', now);
  (state['notifications'] as unknown[]).push({ id: nextId('not', state['notifications']), role: ROLE.OFFICER, title: 'New application assigned', body: `${applicationId} requires review.`, read: false });
  return { applicationId, vesselId };
}
