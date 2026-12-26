// Golden scenarios for the review module: replays the steps of gen/generate5.mjs and compares every result,
// error message and the final state, plus the queues, the checklist and the constants, with the vanilla source.
import { describe, it, expect } from 'vitest';
import golden from './golden-review.json';
import { SEED } from './seed.data';
import * as R from './review';
import type { ReviewState } from './review';

type Step = { who: string; fn: string; args: unknown[]; at: string };
type Golden = {
  setups: string[];
  steps: Record<string, Step[]>;
  results: Record<string, { log: { who: string; fn: string; ok: boolean; result?: unknown; error?: string }[]; state: unknown }>;
  pure: {
    seedQueues: { officer: string[]; manager: string[] };
    finalQueues: { officer: string[]; manager: string[] };
    seedChecklist: unknown;
    seedDocuments: unknown;
    constants: { categories: string[]; responseDays: number };
  };
};
const g = golden as unknown as Golden;
const fns = R as unknown as Record<string, (...a: unknown[]) => unknown>;

// Same setups as gen/generate5.mjs. Keep them identical.
const setups: Record<string, (s: ReviewState) => void> = {
  reviewFlow: s => { s.applications.find(a => a.id === 'APP-2026-1284')!.status = 'Under Review'; },
  reviewApprove: s => {
    s.applications.find(a => a.id === 'APP-2026-1284')!.status = 'Under Review';
    for (const i of s.inspections.filter(x => x.applicationId === 'APP-2026-1284')) i.status = 'Passed';
  },
};

function freshState(): ReviewState {
  return structuredClone(SEED) as unknown as ReviewState;
}

function run(name: string, steps: Step[]) {
  const state = freshState();
  setups[name]?.(state);
  const actorOf = (key: string) => {
    const id = ({ owner: 'usr-owner', company: 'usr-company', officer: 'usr-officer', manager: 'usr-manager', admin: 'usr-admin', agent: 'usr-agent' } as Record<string, string>)[key];
    return state.users.find(u => u.id === id) as unknown as Parameters<typeof R.reviewDocument>[3];
  };
  const log: { who: string; fn: string; ok: boolean; result?: unknown; error?: string }[] = [];
  for (const step of steps) {
    try {
      const result = fns[step.fn](state, ...step.args, actorOf(step.who), new Date(step.at));
      log.push({ who: step.who, fn: step.fn, ok: true, result: result ?? null });
    } catch (e) {
      log.push({ who: step.who, fn: step.fn, ok: false, error: (e as Error).message });
    }
  }
  return { log, state };
}

describe('review matches the vanilla source', () => {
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
});

describe('review queues, checklist and constants match the vanilla source', () => {
  it('officer and manager queues on the seed', () => {
    expect({
      officer: R.queueFor(freshState(), 'officer').map(a => a.id),
      manager: R.queueFor(freshState(), 'manager').map(a => a.id),
    }).toEqual(g.pure.seedQueues);
  });

  it('officer and manager queues after the review scenario', () => {
    const final = run('reviewFlow', g.steps['reviewFlow']).state;
    expect({
      officer: R.queueFor(final, 'officer').map(a => a.id),
      manager: R.queueFor(final, 'manager').map(a => a.id),
    }).toEqual(g.pure.finalQueues);
  });

  it('checklist and documents for the seeded application', () => {
    const s = freshState();
    const app = s.applications.find(a => a.id === 'APP-2026-1284')!;
    expect(R.checklistFor(s, app)).toEqual(g.pure.seedChecklist);
    expect(R.documentsFor(s, 'APP-2026-1284')).toEqual(g.pure.seedDocuments);
  });

  it('rejection categories and the response window', () => {
    expect([...R.REJECTION_CATEGORIES]).toEqual(g.pure.constants.categories);
    expect(R.RESPONSE_DAYS).toBe(g.pure.constants.responseDays);
  });
});
