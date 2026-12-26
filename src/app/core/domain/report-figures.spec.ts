import { reportFigures } from './visibility';
import { ROLE_CONFIG } from './domain';

const companyId = ROLE_CONFIG.company.userId;

// Decision D6: the reports figures count only the role's records. Two companies share the system; the company sees its own.
function state() {
  return {
    users: [{ id: companyId, role: 'company', name: 'Maha', organizationId: 'org-1', ownerId: null, teamAccess: null, active: true }],
    organizations: [{ id: 'org-1' }, { id: 'org-2' }],
    vessels: [
      { id: 'ves-a', name: 'A', organizationId: 'org-1', ownerId: null, status: 'Active', pendingClaim: null, teamAccess: null },
      { id: 'ves-b', name: 'B', organizationId: 'org-2', ownerId: null, status: 'Active', pendingClaim: null, teamAccess: null },
    ],
    applications: [
      { id: 'APP-A', serviceId: 'svc-register', vesselId: 'ves-a', ownerId: null, organizationId: 'org-1', status: 'Approved', invoiceId: null, timeline: [] },
      { id: 'APP-B', serviceId: 'svc-register', vesselId: 'ves-b', ownerId: null, organizationId: 'org-2', status: 'Approved', invoiceId: null, timeline: [] },
    ],
    certificates: [
      { id: 'c1', vesselId: 'ves-a', status: 'Valid' },
      { id: 'c2', vesselId: 'ves-b', status: 'Valid' },
    ],
    invoices: [
      { id: 'i1', applicationId: 'APP-A', status: 'Paid' },
      { id: 'i2', applicationId: 'APP-B', status: 'Paid' },
    ],
    audit: [
      { id: 'a1', actorId: companyId, entity: 'x' },
      { id: 'a2', actorId: 'usr-other', entity: 'APP-B' },
      { id: 'a3', actorId: 'usr-other', entity: 'APP-A' },
    ],
  };
}

describe('report figures are limited to the role\'s records (D6)', () => {
  it('counts only the company\'s applications, certificates, paid invoices and audit events', () => {
    const f = reportFigures(state() as never, 'company');
    expect(f.applicationCount).toBe(1);
    expect(f.validCertificates).toBe(1);
    expect(f.paidInvoices).toBe(1);
    expect(f.auditEvents).toBe(2);
  });
});
