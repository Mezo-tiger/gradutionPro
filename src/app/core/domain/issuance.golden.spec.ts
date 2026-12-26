// Golden tests: the issuance rule and the certificate check must match the vanilla source for every combination.
import { describe, it, expect } from 'vitest';
import golden from './golden-issuance.json';
import { canIssue, certificateSatisfies } from './issuance';

type G = {
  cases: { rec: { decision: string } | null; docs: boolean; md: string | null; w: { approved: boolean } | null; inv: string | null; result: boolean }[];
  certs: { status: string | null; result: boolean }[];
  certsNoValid: { status: string; result: boolean }[];
};
const g = golden as unknown as G;

describe('issuance rule matches the vanilla source', () => {
  it('every combination of recommendation, documents, manager decision, waiver and invoice gives the same answer', () => {
    for (const c of g.cases) {
      const application = { invoiceId: c.inv ? 'INV-T' : null, waiver: c.w, recommendation: c.rec, requiredDocumentsVerified: c.docs, managerDecision: c.md } as never;
      const state = { invoices: c.inv ? [{ id: 'INV-T', status: c.inv }] : [] };
      expect(canIssue(application, state), JSON.stringify(c)).toBe(c.result);
    }
  });

  it('only the approval path with a cleared fee can issue', () => {
    expect(g.cases.filter(c => c.result).length).toBe(5);
  });
});

describe('certificate check matches the vanilla source', () => {
  it('valid and expiring certificates satisfy a service; expired, suspended and revoked do not', () => {
    for (const c of g.certs) {
      expect(certificateSatisfies(c.status === null ? null : { status: c.status }), String(c.status)).toBe(c.result);
    }
    for (const c of g.certsNoValid) {
      expect(certificateSatisfies({ status: c.status }, { requireValid: false }), c.status).toBe(c.result);
    }
  });
});
