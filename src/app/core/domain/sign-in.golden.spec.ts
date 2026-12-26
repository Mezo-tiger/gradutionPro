// Golden tests for sign-in: replays gen/generate12.mjs and compares every decision with the vanilla source.
import { describe, it, expect } from 'vitest';
import golden from './golden-signin.json';
import { SEED } from './seed.data';
import { signIn, SignInState } from './sign-in';

type G = {
  results: { email: string; password: string; outcome: string; role?: string; userId?: string; message?: string }[];
  maintResults: { email: string; blocked: string | null }[];
};
const g = golden as unknown as G;
const fresh = () => structuredClone(SEED) as unknown as SignInState;

describe('sign-in decisions match the vanilla source', () => {
  it('every demo account and every refusal gives the same outcome', () => {
    for (const c of g.results) {
      const got = signIn(fresh(), c.email, c.password);
      if (c.outcome === 'signed-in') {
        expect(got.ok, c.email).toBe(true);
        if (got.ok) {
          expect(got.role, c.email).toBe(c.role);
          expect(got.userId, c.email).toBe(c.userId);
        }
      } else {
        expect(got.ok, c.email).toBe(false);
        if (!got.ok) expect(got.message, c.email).toBe(c.message);
      }
    }
  });

  it('maintenance mode blocks everyone except administrators, the same way the source does', () => {
    const state = fresh();
    state.settings = { maintenanceMode: true, maintenanceMessage: 'Back soon.' };
    for (const c of g.maintResults) {
      const got = signIn(structuredClone(state), c.email, 'demo-password');
      if (c.blocked) {
        expect(got).toEqual({ ok: false, message: c.blocked });
      } else {
        expect(got.ok, c.email).toBe(true);
      }
    }
  });
});

describe('invitation acceptance on sign-in', () => {
  it('a pending invitation becomes active on the first sign-in, with the same notice as the source', () => {
    const state = fresh();
    const agent = state.users.find(u => u.id === 'usr-agent')!;
    agent.inviteStatus = 'Pending';
    const got = signIn(state, agent.email, 'demo-password');
    expect(got.ok).toBe(true);
    if (got.ok) expect(got.notice).toBe('Invitation accepted. Your linked vessels are now available.');
    expect(state.users.find(u => u.id === 'usr-agent')!.inviteStatus).toBe('Active');
  });
});
