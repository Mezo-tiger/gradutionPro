// Golden tests for performance and vessel name reservation: replays gen/generate8.mjs.
// Functions that read the current clock run under fake timers at the fixed time the source was generated with.
import { describe, it, expect, vi, afterEach } from 'vitest';
import golden from './golden-performance-names.json';
import { SEED } from './seed.data';
import * as P from './performance';
import * as M from './names';
import type { PerfState } from './performance';
import type { NameState } from './names';

const FIXED = new Date('2026-12-08T10:00:00Z');
const ACTOR: Record<string, string> = { owner: 'usr-owner', company: 'usr-company', officer: 'usr-officer', admin: 'usr-admin', agent: 'usr-agent' };
const g = golden as unknown as {
  perf: { steps: [string, unknown[]][]; log: { fn: string; ok: boolean; result?: unknown; error?: string }[]; state: unknown;
    pure: { working: [string, boolean][]; elapsed: [string, string, number][]; overdue: [string, string, boolean][];
      officerPerformanceAtFixed: unknown; officerTasksAtFixed: unknown; managerAnalytics: unknown; timestamps: unknown[]; reviewTargetDays: number } };
  names: { steps: [string, unknown[], string][]; log: { fn: string; ok: boolean; result?: unknown; error?: string }[]; state: unknown };
};

afterEach(() => { vi.useRealTimers(); });
function atFixed<T>(fn: () => T): T {
  vi.useFakeTimers();
  vi.setSystemTime(FIXED);
  try { return fn(); } finally { vi.useRealTimers(); }
}

// Same setup as gen/generate8.mjs (perfSetup).
function perfSetup(s: PerfState & Record<string, any>) {
  s['users'].push({ id: 'usr-co-pending', role: 'company', name: 'New Co', email: 'x@newco.example.test', status: 'Pending verification', organizationId: 'org-002' } as never);
  s['vessels'][0].pendingClaim = { status: 'Pending verification', claimantOwnerId: 'own-002', claimantOrganizationId: null } as never;
  const app = s.applications.find(a => a.id === 'APP-2026-1284')!;
  app.status = 'Under Review';
  s['documents'].find((d: { id: string }) => d.id === 'doc-005')!.reviewedBy = 'usr-officer';
  s['inspections'].push({ id: 'ins-900', vesselId: 'ves-001', applicationId: null, status: 'Scheduled', scheduledAt: '2026-12-02T09:00:00Z' } as never);
  s['inspections'].push({ id: 'ins-901', vesselId: 'ves-002', applicationId: null, status: 'Requested' } as never);
  s['documents'].push({ id: 'doc-900', applicationId: 'APP-2026-1284', name: 'Extra doc', required: true, status: 'Uploaded' } as never);
}

describe('performance matches the vanilla source', () => {
  it('every officer, task and tick step gives the same result', () => {
    const state = structuredClone(SEED) as unknown as PerfState & Record<string, any>;
    perfSetup(state);
    g.perf.steps.forEach(([fn, args], i) => {
      const want = g.perf.log[i];
      const resolved = args.map(a => (a === '$now' ? FIXED.toISOString() : a)) as unknown[];
      let got: unknown;
      try {
        if (fn === 'officerPerformance') got = P.officerPerformance(state, new Date(resolved[0] as string));
        else if (fn === 'officerTasks') got = P.officerTasks(state, resolved[0] as string, new Date(resolved[1] as string));
        else if (fn === 'officerTasksWithState') got = P.officerTasksWithState(state, resolved[0] as string, new Date(resolved[1] as string));
        else if (fn === 'setTaskDone') got = P.setTaskDone(state, resolved[0] as string, resolved[1] as string, resolved[2] as boolean, new Date(resolved[3] as string));
        else throw new Error('unknown ' + fn);
        expect(want.ok, `${fn} ${i} ok`).toBe(true);
        expect(got ?? null, `${fn} ${i} result`).toEqual(want.result);
      } catch (e) {
        if (want.ok) throw e;
        expect((e as Error).message).toBe(want.error);
      }
    });
    expect(state).toEqual(g.perf.state);
  });

  it('working days, overdue checks and the per-application timestamps match', () => {
    const cfg = { weekend: ['Friday', 'Saturday'], holidays: ['2026-12-08'] };
    for (const [d, want] of g.perf.pure.working) expect(P.isWorkingDay(new Date(d), cfg)).toBe(want);
    for (const [s, e, want] of g.perf.pure.elapsed) expect(P.workingDaysElapsed(Date.parse(s), Date.parse(e), cfg)).toBe(want);
    for (const [s, e, want] of g.perf.pure.overdue) expect(P.isOverdue(Date.parse(s), Date.parse(e))).toBe(want);
    expect(P.reviewTargetDays()).toBe(g.perf.pure.reviewTargetDays);
    expect(SEED.applications.map(a => [a.id, P.submittedAt(a as never), P.reviewedAt(a as never), P.decidedAt(a as never)])).toEqual(g.perf.pure.timestamps);
  });

  it('the officer views and the manager analytics at the fixed clock', () => {
    const state = structuredClone(SEED) as unknown as PerfState & Record<string, any>;
    perfSetup(state);
    expect(P.officerPerformance(structuredClone(state), FIXED)).toEqual(g.perf.pure.officerPerformanceAtFixed);
    expect(P.officerTasks(structuredClone(state), 'usr-officer', FIXED)).toEqual(g.perf.pure.officerTasksAtFixed);
    const analytics = atFixed(() => P.managerAnalytics(structuredClone(state)));
    expect(analytics).toEqual(g.perf.pure.managerAnalytics);
  });
});

describe('vessel name reservation matches the vanilla source', () => {
  it('every step (reservations, availability, use, expiry) gives the same result and final state', () => {
    const state = structuredClone(SEED) as unknown as NameState & Record<string, any>;
    state.reservations = [];
    const actorOf = (key: string) => state['users'].find((u: { id: string }) => u.id === ACTOR[key]);
    g.names.steps.forEach(([fn, args, at], i) => {
      const want = g.names.log[i];
      const resolved = args.map(a => (typeof a === 'string' && a.startsWith('$actor:') ? actorOf(a.slice(7)) : a === '$now' ? new Date(at) : a)) as unknown[];
      let got: unknown;
      try {
        if (fn === 'myReservations') got = atFixed(() => M.myReservations(state, resolved[0] as never));
        else if (fn === 'daysLeft') got = M.daysLeft(state.reservations!.find(r => r.id === resolved[0])!, resolved[1] as Date);
        else if (fn === 'nameAvailability') got = M.nameAvailability(state, resolved[0] as string, resolved[1] as Date, (resolved[2] ?? null) as never);
        else if (fn === 'reserveName') got = M.reserveName(state, resolved[0] as never, resolved[1] as never, resolved[2] as Date);
        else if (fn === 'useReservation') got = M.useReservation(state, resolved[0] as string, resolved[1] as never, resolved[2] as string, resolved[3] as Date);
        else throw new Error('unknown ' + fn);
        // Snapshot at the moment of the step, as the generator does.
        got = structuredClone(got ?? null);
        expect(want.ok, `${fn} ${i} ok`).toBe(true);
        expect(got, `${fn} ${i} result`).toEqual(want.result);
      } catch (e) {
        if (want.ok) throw e;
        expect((e as Error).message).toBe(want.error);
      }
    });
    expect(state).toEqual(g.names.state);
  });
});
