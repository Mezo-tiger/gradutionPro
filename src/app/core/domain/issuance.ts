// Ported from assets/domain.js: when a certificate may be issued, and which certificates satisfy a service.
import { CERTIFICATE_STATES } from './domain';
import type { WorkflowApplication } from './workflow.model';

export interface IssuanceInvoice { id: string; status: string }

export interface IssuanceState {
  invoices: IssuanceInvoice[];
}

// A certificate is issued only after an officer's approval recommendation, verified documents, the Manager's
// approval, and a financial clearance (a paid invoice or an approved waiver). Spec 8.4.
export function canIssue(application: Pick<WorkflowApplication, 'invoiceId' | 'waiver' | 'recommendation' | 'requiredDocumentsVerified' | 'managerDecision'>, state: IssuanceState): boolean {
  const invoice = state.invoices.find(item => item.id === application.invoiceId);
  const financiallyCleared = Boolean(application.waiver?.approved) || invoice?.status === 'Paid';
  return Boolean(
    application.recommendation?.decision === 'approve' &&
    application.requiredDocumentsVerified &&
    application.managerDecision === 'approve' &&
    financiallyCleared,
  );
}

// An expired certificate can be renewed but cannot satisfy a service that needs a valid one (spec 17.4).
export function certificateSatisfies(certificate: { status: string } | null | undefined, { requireValid = true }: { requireValid?: boolean } = {}): boolean {
  if (!certificate) return false;
  if (!requireValid) return true;
  return ([CERTIFICATE_STATES.VALID, CERTIFICATE_STATES.EXPIRING] as string[]).includes(certificate.status);
}
