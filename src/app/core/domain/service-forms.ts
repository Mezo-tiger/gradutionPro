// Ported from serviceApplicationForm() and the service submission handler in assets/app.js: the fields of each
// service form, and the submission that creates the application. Claim and name reservation have their own pages.
import { STATUS, PERMISSION, ROLE, assertActorPermission } from './domain';
import type { RoleId } from './domain';
import { evaluateEligibility } from './eligibility';
import { snapshotFee } from './fees';
import { nextId } from './ids';
import { requiredDocuments } from './documents';
import { requestInspection } from './workflow';
import { visibleVessels } from './visibility';
import { findActiveService } from './catalogue.state';
import { submitOwnershipClaim } from './claim-submission';

export interface FormOption { value: string; label: string }
export interface FormField {
  kind: 'select' | 'input' | 'date' | 'textarea';
  name: string;
  label: string;
  required: boolean;
  full?: boolean;
  options?: FormOption[];
  type?: string;
  pattern?: string;
  placeholder?: string;
}

const plain = (values: string[]): FormOption[] => values.map(value => ({ value, label: value }));

// The fields of each service form, in the source's order.
export function serviceFields(state: Record<string, unknown> & { vessels: { id: string; name: string; registration: string }[]; certificates: { id: string; vesselId: string | null; number: string; type: string }[]; inspections: { id: string; vesselId: string | null; outcome: string }[] }, role: RoleId, serviceId: string): FormField[] {
  const vessels = visibleVessels(state as never, role) as unknown as { id: string; name: string; registration: string }[];
  const vesselOptions: FormOption[] = vessels.map(item => ({ value: item.id, label: `${item.name} · ${item.registration}` }));
  const vesselField: FormField = { kind: 'select', name: 'vesselId', label: 'Vessel', required: true, options: vesselOptions };
  const details = (label: string): FormField => ({ kind: 'textarea', name: 'details', label, required: true, full: true });
  switch (serviceId) {
    case 'svc-claim':
      return [
        { kind: 'input', name: 'registration', label: 'Existing registration number', required: true },
        { kind: 'input', name: 'imo', label: 'IMO number', required: true, pattern: 'IMO [0-9]{7}', placeholder: 'IMO 1234567' },
        details('Ownership basis'),
      ];
    case 'svc-amend':
      return [vesselField,
        { kind: 'select', name: 'changeType', label: 'Change category', required: true, options: plain(['Vessel name', 'Technical particulars', 'Engine details', 'Dimensions or tonnage']) },
        details('Current and proposed details')];
    case 'svc-inspection':
      return [vesselField,
        { kind: 'select', name: 'inspectionType', label: 'Inspection type', required: true, options: plain(['Registration inspection', 'Safety inspection', 'Annual inspection', 'Special inspection']) },
        { kind: 'date', name: 'preferredDate', label: 'Preferred date', required: true },
        { kind: 'input', name: 'location', label: 'Port or location', required: true }];
    case 'svc-certificate':
      return [vesselField,
        { kind: 'select', name: 'certificateType', label: 'Certificate type', required: true, options: plain(['Certificate of Registry', 'Safety Certificate', 'Minimum Safe Manning Certificate', 'Operating Certificate']) },
        details('Request details')];
    case 'svc-replace-certificate':
      return [
        { kind: 'select', name: 'certificateId', label: 'Certificate', required: true, options: state.certificates.filter(item => vessels.some(v => v.id === item.vesselId)).map(item => ({ value: item.id, label: `${item.number} · ${item.type}` })) },
        { kind: 'select', name: 'reason', label: 'Reason', required: true, options: plain(['Lost', 'Damaged', 'Unreadable']) },
        details('Declaration')];
    case 'svc-transfer':
      return [vesselField,
        { kind: 'select', name: 'buyerType', label: 'Buyer type', required: false, options: plain(['Individual', 'Company or Organization']) },
        { kind: 'input', name: 'buyerName', label: 'Buyer legal name', required: true },
        { kind: 'input', name: 'buyerIdentifier', label: 'Buyer identifier', required: true },
        details('Transfer details')];
    case 'svc-permit':
      return [vesselField,
        { kind: 'select', name: 'area', label: 'Operating area', required: false, options: plain(['National waters', 'International voyage', 'Port operations']) },
        { kind: 'date', name: 'startDate', label: 'Requested start date', required: true },
        { kind: 'select', name: 'duration', label: 'Permit duration', required: false, options: plain(['3 months', '6 months', '12 months']) }];
    case 'svc-compliance':
      return [vesselField,
        { kind: 'select', name: 'category', label: 'Compliance category', required: false, options: plain(['Safety', 'Environmental', 'Crew and manning', 'Insurance']) },
        details('Submission note')];
    case 'svc-inspection-followup':
      return [
        { kind: 'select', name: 'inspectionId', label: 'Previous inspection', required: true, options: state.inspections.filter(item => vessels.some(v => v.id === item.vesselId)).map(item => ({ value: item.id, label: `${item.id} · ${state.vessels.find(v => v.id === item.vesselId)?.name} · ${item.outcome}` })) },
        { kind: 'date', name: 'preferredDate', label: 'Preferred follow-up date', required: true },
        details('Corrective actions completed')];
    default:
      return [];
  }
}

// Submits a service application: the rules are checked again, the fee is recorded, the documents are listed, and the
// Officer is notified. The source's own timeline and audit helpers are used.
export function submitServiceApplication(
  state: Record<string, unknown> & Record<string, any>,
  serviceId: string,
  data: Record<string, string>,
  actor: { id: string; name?: string; role: string; ownerId?: string | null; organizationId?: string | null },
  now: Date = new Date(),
): string {
  const service = findActiveService(serviceId);
  if (!service) throw new Error('Service not found.');
  const role = actor.role as RoleId;
  if (serviceId === 'svc-claim') {
    return submitOwnershipClaim(state, {
      registration: data['registration'], imo: data['imo'], details: data['details'],
      actor: { ...actor, name: actor.name ?? '', id: actor.id } as never,
      claimant: { ownerId: role === 'owner' ? actor.ownerId ?? null : null, organizationId: role === 'company' ? actor.organizationId ?? null : null },
      now,
    });
  }
  const linkedInspection = (state['inspections'] as { id: string; vesselId: string | null }[]).find(item => item.id === data['inspectionId']);
  const linkedCertificate = (state['certificates'] as { id: string; vesselId: string | null }[]).find(item => item.id === data['certificateId']);
  const vesselId = data['vesselId'] || linkedInspection?.vesselId || linkedCertificate?.vesselId;
  const vessel = (state['vessels'] as { id: string; ownerId: string | null; organizationId: string | null; agentIds?: string[] }[]).find(item => item.id === vesselId);
  const applicationId = nextId(serviceId.replace('svc-', '').toUpperCase(), state['applications'] as never[]);
  assertActorPermission(actor as never, PERMISSION.SUBMIT);
  const check = evaluateEligibility(state as never, { service, vessel: vessel as never, applicantRole: role, userId: actor.id, ownerId: actor.ownerId, organizationId: actor.organizationId });
  if (!check.eligible) throw new Error(`${check.failed[0].label}. ${check.failed[0].nextAction}`);
  const feeSnapshot = snapshotFee(service, vessel as never);
  const details = Object.fromEntries(Object.entries(data).filter(([key]) => !key.startsWith('document-')));
  const applications = state['applications'] as Record<string, unknown>[];
  applications.push({
    id: applicationId, feeVersion: feeSnapshot.version, feeSnapshot, serviceId: service.id,
    vesselId: vessel?.id || null,
    ownerId: role === ROLE.OWNER ? actor.ownerId : vessel?.ownerId || null,
    organizationId: role === ROLE.COMPANY ? actor.organizationId : vessel?.organizationId || null,
    status: STATUS.SUBMITTED, assignedOfficerId: 'usr-officer', recommendation: null, managerDecision: null,
    requiredDocumentsVerified: true, invoiceId: null, waiver: null, details,
    timeline: [{ label: `${service.title} submitted`, actor: actor.name ?? '', at: now.toISOString() }],
  });
  requiredDocuments(service, vessel as never, role).forEach(({ name, required }) => {
    (state['documents'] as unknown[]).push({ id: nextId('doc', state['documents'] as never), applicationId, vesselId: vessel?.id || null, name, status: 'Submitted', required });
  });
  if (service.id === 'svc-inspection') {
    requestInspection(state as never, { vesselId: vessel?.id as string, inspectionType: data['inspectionType'], preferredDate: data['preferredDate'], location: data['location'], notes: data['notes'] || '' }, actor as never, now);
  }
  if (service.id === 'svc-inspection-followup') {
    (state['inspections'] as unknown[]).push({ id: nextId('ins', state['inspections'] as never), vesselId: vessel?.id, applicationId, status: 'Requested', scheduledAt: data['preferredDate'], outcome: 'Pending' });
  }
  if (state['drafts']) delete (state['drafts'] as Record<string, unknown>)[service.id];
  (state['audit'] as unknown[]).unshift({ id: nextId('AUD', state['audit'] as never), actorId: actor.id, action: 'SUBMIT_SERVICE_APPLICATION', entity: applicationId, reason: service.title, at: now.toISOString() });
  (state['notifications'] as unknown[]).push({ id: nextId('not', state['notifications'] as never), role: ROLE.OFFICER, title: 'New application assigned', body: `${applicationId} requires review.`, read: false });
  return applicationId;
}

