// Golden scenarios for invitations and notifications: replays gen/generate7.mjs and compares every step result,
// error, and the final state. The listing sweeps with the current clock, so that call runs at the fixed clock the
// source was generated with.
import { describe, it, expect, vi, afterEach } from 'vitest';
import golden from './golden-people-notify.json';
import { SEED } from './seed.data';
import * as I from './invitations';
import * as N from './notifications';
import type { InvitationState } from './invitations';
import type { NotifyState } from './notifications';

type Step = { fn: string; args: unknown[]; at: string };
type Golden = {
  steps: Record<string, Step[]>;
  setups: string[];
  results: Record<string, { log: { fn: string; ok: boolean; result?: unknown; error?: string }[]; state: unknown }>;
  pure: { invoiceDueDays: number; notificationTexts: [string, string][]; activeAfterInvitations: string[] };
};
const g = golden as unknown as Golden;
const ACTOR: Record<string, string> = { owner: 'usr-owner', company: 'usr-company', officer: 'usr-officer', admin: 'usr-admin' };
const FIXED = new Date('2026-12-08T10:00:00Z');

afterEach(() => { vi.useRealTimers(); });

function atFixedClock<T>(fn: () => T): T {
  vi.useFakeTimers();
  vi.setSystemTime(FIXED);
  try { return fn(); } finally { vi.useRealTimers(); }
}

const setups: Record<string, (s: NotifyState) => void> = {
  notifyScenario: s => {
    s.invoices.push({ id: 'INV-9', applicationId: 'APP-2026-1284', ownerId: 'own-001', organizationId: null, amount: 100, status: 'Outstanding', createdAt: '2026-11-01T00:00:00Z' } as never);
  },
};

function run(name: string, steps: Step[]) {
  const state = structuredClone(SEED) as unknown as InvitationState & NotifyState;
  setups[name]?.(state);
  const actorOf = (key: string) => state.users.find(u => u.id === ACTOR[key]);
  const resolve = (a: unknown, at: string) => (typeof a === 'string' && a.startsWith('$actor:') ? actorOf(a.slice(7))
    : a === '$now' ? new Date(at) : a);
  const log: { fn: string; ok: boolean; result?: unknown; error?: string }[] = [];
  for (const step of steps) {
    const resolved = step.args.map(a => resolve(a, step.at));
    const call = () => {
      if (name === 'invitationScenario') return (I as unknown as Record<string, (...a: unknown[]) => unknown>)[step.fn](state, ...resolved);
      return (N as unknown as Record<string, (...a: unknown[]) => unknown>)[step.fn](state, ...resolved);
    };
    try {
      const result = step.fn === 'listInvitations' ? atFixedClock(call) : call();
      log.push({ fn: step.fn, ok: true, result: result ?? null });
    } catch (e) {
      log.push({ fn: step.fn, ok: false, error: (e as Error).message });
    }
  }
  return { log, state };
}

describe('invitations and notifications match the vanilla source', () => {
  for (const name of Object.keys(g.steps)) {
    it(`scenario ${name}: every step result, error and the final state are identical`, () => {
      const got = run(name, g.steps[name]);
      const expected = g.results[name];
      expect(got.log.length).toBe(expected.log.length);
      got.log.forEach((entry, i) => {
        const want = expected.log[i];
        expect(entry.ok, `${name} step ${i} ${entry.fn} ok`).toBe(want.ok);
        if (want.ok) expect(entry.result, `${name} step ${i} ${entry.fn} result`).toEqual(want.result);
        else expect(entry.error, `${name} step ${i} ${entry.fn} error`).toBe(want.error);
      });
      expect(got.state).toEqual(expected.state);
    });
  }

  it('the owner listing after the invitation scenario', () => {
    const state = run('invitationScenario', g.steps['invitationScenario']).state;
    const owner = state.users.find(u => u.id === 'usr-owner')!;
    const listed = atFixedClock(() => I.listInvitations(state, owner as never)).map(i => i.id);
    expect(listed).toEqual(g.pure.activeAfterInvitations);
  });

  it('invoice due window and the notification texts', () => {
    expect(N.INVOICE_DUE_DAYS).toBe(g.pure.invoiceDueDays);
    const state = run('notifyScenario', g.steps['notifyScenario']).state;
    const texts = state.notifications.map(n => [N.notificationText(n, 'en'), N.notificationText(n, 'ar')]);
    expect(texts).toEqual(g.pure.notificationTexts);
  });
});
