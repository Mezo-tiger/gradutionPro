import { approveByManager } from './app-actions';
import { STATUS } from './domain';

function state(invoice: { id: string; status: string } | null, waiver = false) {
  return {
    applications: [{ id: 'APP-1', status: STATUS.RECOMMENDED, requiredDocumentsVerified: true, invoiceId: invoice ? invoice.id : null, waiver: { approved: waiver }, recommendation: { decision: 'approve' }, timeline: [], managerDecision: null, serviceId: 'svc-register', vesselId: null }],
    documents: [],
    inspections: [],
    audit: [],
    invoices: invoice ? [{ ...invoice }] : [],
  } as never;
}
const manager = { id: 'usr-manager', name: 'Khalid', role: 'manager' } as never;

describe('final approval and the fee (D5)', () => {
  it('refuses an approval while the invoice is outstanding', () => {
    expect(() => approveByManager(state({ id: 'INV-1', status: 'Outstanding' }) as never, 'APP-1', manager)).toThrowError(/The fee must be paid or waived before approval/);
  });
  it('allows an approval once the invoice is paid', () => {
    expect(() => approveByManager(state({ id: 'INV-1', status: 'Paid' }) as never, 'APP-1', manager)).not.toThrow();
  });
  it('allows an approval with an approved waiver', () => {
    expect(() => approveByManager(state({ id: 'INV-1', status: 'Outstanding' }, true) as never, 'APP-1', manager)).not.toThrow();
  });
  it('allows an approval of a service with no fee (no invoice)', () => {
    expect(() => approveByManager(state(null) as never, 'APP-1', manager)).not.toThrow();
  });
});
