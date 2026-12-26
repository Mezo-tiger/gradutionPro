import { submitOwnershipClaim } from './claim-submission';

function state() {
  return {
    vessels: [{ id: 'ves-9', name: 'MV Test', registration: 'OM-9', imo: 'IMO 9384721', ownerId: 'own-1', organizationId: null, pendingClaim: null }],
    applications: [] as { id: string }[],
    audit: [] as { id: string }[],
    notifications: [] as { id: string }[],
  };
}
const owner = { id: 'usr-claimant', name: 'Claimant', role: 'owner' } as never;
const officer = { id: 'usr-officer', name: 'Sarah', role: 'officer' } as never;
const now = new Date('2026-12-23T09:00:00Z');

describe('ownership claim submission', () => {
  it('holds the vessel as a pending claim and creates an application for the officer', () => {
    const s = state();
    const id = submitOwnershipClaim(s, { registration: 'OM-9', imo: 'IMO 9384721', details: 'Bought the vessel in 2026 from the previous owner.', actor: owner, claimant: { ownerId: 'own-2', organizationId: null }, now });
    expect(id).toBe('CLM-0001');
    expect(s.applications.length).toBe(1);
    expect((s.vessels[0] as unknown as { pendingClaim: { status: string } }).pendingClaim.status).toBe('Pending verification');
    expect(s.audit.length).toBe(1);
    expect(s.notifications.length).toBe(1);
  });

  it('refuses an actor who may not submit (an officer)', () => {
    const s = state();
    expect(() => submitOwnershipClaim(s, { registration: 'OM-9', imo: 'IMO 9384721', details: 'Bought the vessel in 2026 from the previous owner.', actor: officer, claimant: { ownerId: 'own-2', organizationId: null } })).toThrow();
    expect(s.applications.length).toBe(0);
  });

  it('refuses a basis that is too short, and creates nothing', () => {
    const s = state();
    expect(() => submitOwnershipClaim(s, { registration: 'OM-9', imo: 'IMO 9384721', details: 'short', actor: owner, claimant: { ownerId: 'own-2', organizationId: null } })).toThrowError(/Describe the basis/);
    expect(s.applications.length).toBe(0);
    expect(s.notifications.length).toBe(0);
  });
});
