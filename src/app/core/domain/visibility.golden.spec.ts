// Golden test: navigation and visibility must equal the vanilla source. States are rebuilt here exactly as gen/generate3.mjs builds them.
import { describe, it, expect } from 'vitest';
import golden from './golden-visibility.json';
import { SEED } from './seed.data';
import { NAV } from './nav';
import { visibleApplications, visibleVessels, VisibilityState } from './visibility';
import type { RoleId } from './domain';

const base = structuredClone(SEED) as unknown as VisibilityState & Record<string, unknown>;

// Same steps as generate3.mjs: first vessel not owned by own-002 gets a pending claim by own-002.
function withClaim(): VisibilityState {
  const s = structuredClone(base) as typeof base;
  const v = s.vessels.find(x => x.ownerId !== 'own-002')!;
  Object.assign(v, { pendingClaim: { status: 'Pending verification', claimantOwnerId: 'own-002', claimantOrganizationId: null } });
  return s;
}

function claimantSession(): VisibilityState {
  const s = withClaim() as VisibilityState & { users: unknown[]; activeUserId?: string };
  s.users.push({ id: 'usr-claimant', role: 'owner', name: 'Claimant (test only)', ownerId: 'own-002', organizationId: null, status: 'Active' });
  s.activeUserId = 'usr-claimant';
  return s;
}

const states: Record<string, () => VisibilityState> = {
  seed: () => structuredClone(base) as unknown as VisibilityState,
  claimPending: withClaim,
  claimantSession,
};

describe('navigation matches the vanilla source', () => {
  it('every area has the same entries, in the same order', () => {
    expect(NAV).toEqual(golden.nav);
  });
});

describe('visibility matches the vanilla source', () => {
  it('applications and vessels visible to each role are the same, including the claim branch', () => {
    for (const c of golden.visibility) {
      const state = states[c.state]();
      const role = c.role as RoleId;
      expect(visibleApplications(state, role).map(a => a.id), `${c.state} ${c.role} applications`).toEqual(c.applications);
      expect(visibleVessels(state, role).map(v => v.id), `${c.state} ${c.role} vessels`).toEqual(c.vessels);
    }
  });
});
