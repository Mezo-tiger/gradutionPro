// Golden tests: the eligibility and document engines must return exactly what the vanilla source returns.
// golden-engine.json and seed.data.ts are generated from assets/domain.js by gen/generate2.mjs.
import { describe, it, expect } from 'vitest';
import golden from './golden-engine.json';
import { SEED } from './seed.data';
import { SERVICES } from './catalogue.data';
import { evaluateEligibility } from './eligibility';
import { requiredDocuments } from './documents';
import type { RoleId } from './domain';
import type { Service } from './catalogue.model';

const service = (id: string): Service => SERVICES.find(s => s.id === id) as Service;
const vessel = (id: string | null) => (id === null ? null : SEED.vessels.find(v => v.id === id) ?? null);

describe('eligibility matches the vanilla source', () => {
  it('every service, vessel and applicant combination gives the same eligible result and failing rules', () => {
    for (const c of golden.eligibility) {
      const got = evaluateEligibility(SEED as never, {
        service: service(c.service),
        vessel: vessel(c.vessel) as never,
        applicantRole: c.ctx.applicantRole as RoleId,
        userId: c.ctx.userId,
        ownerId: c.ctx.ownerId,
        organizationId: c.ctx.organizationId,
      });
      expect(got, `${c.service} vessel=${c.vessel} role=${c.ctx.applicantRole}`).toEqual(c.result);
    }
  });
});

describe('required documents match the vanilla source', () => {
  it('every service, vessel and account type gives the same document list', () => {
    for (const c of golden.documents) {
      const got = requiredDocuments(service(c.service), vessel(c.vessel) as never, c.role as RoleId);
      expect(got, `${c.service} vessel=${c.vessel} role=${c.role}`).toEqual(c.result);
    }
  });
});
