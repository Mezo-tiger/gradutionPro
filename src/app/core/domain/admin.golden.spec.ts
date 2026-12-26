// Golden scenarios for the administration module: replays gen/generate6.mjs and compares every result, error,
// the final state, the read-only views, and the active catalogue after the catalogue scenario.
import { describe, it, expect } from 'vitest';
import golden from './golden-admin.json';
import { SEED } from './seed.data';
import * as A from './admin';
import { activeServices } from './catalogue.state';
import type { AdminState } from './admin';

type Step = { who: string; fn: string; args: unknown[]; at: string };
type Golden = {
  steps: Record<string, Step[]>;
  results: Record<string, { log: { who: string; fn: string; ok: boolean; result?: unknown; error?: string }[]; state: unknown }>;
  views: Record<string, unknown>;
};
const g = golden as unknown as Golden;
const fns = A as unknown as Record<string, (...a: unknown[]) => unknown>;
const ADMIN = 'usr-admin';
const OFFICER = 'usr-officer';

// The application changes module-level catalogue objects; reset them before every scenario.
const reset = () => A.applyConfiguration({});

function run(steps: Step[]) {
  reset();
  const state = structuredClone(SEED) as unknown as AdminState;
  const actorOf = (key: string) => {
    const id = key === 'admin' ? ADMIN : key === 'officer' ? OFFICER : key;
    return state.users.find(u => u.id === id) as unknown as Parameters<typeof A.changeUserRole>[3];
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

describe('administration matches the vanilla source', () => {
  for (const name of Object.keys(g.steps)) {
    it(`scenario ${name}: every step result, error and the final state are identical`, () => {
      const got = run(g.steps[name]);
      const expected = g.results[name];
      expect(got.log.length).toBe(expected.log.length);
      got.log.forEach((entry, i) => {
        const want = expected.log[i];
        expect(entry.ok, `${name} step ${i} ${entry.fn} ok`).toBe(want.ok);
        if (want.ok) expect(entry.result, `${name} step ${i} ${entry.fn} result`).toEqual(want.result);
        else expect(entry.error, `${name} step ${i} ${entry.fn} error`).toBe(want.error);
      });
      expect(got.state).toEqual(expected.state);
      if (name === 'catalogue') {
        expect(activeServices.map(s => [s.id, s.fee, s.status])).toEqual(g.views['activeCatalogueAfterCatalogue']);
      }
    });
  }
});

describe('administration views match the vanilla source', () => {
  it('views computed from the final states', () => {
    reset();
    const accountsState = run(g.steps['accounts']).state;
    const settingsState = run(g.steps['settings']).state;
    const catalogueState = run(g.steps['catalogue']).state;
    const rulesState = run(g.steps['rules']).state;
    reset();
    const v = g.views as Record<string, unknown>;
    expect(A.activeAdmins(accountsState).map(u => u.id)).toEqual(v['activeAdmins']);
    expect(A.settingsOf(settingsState)).toEqual(v['settings']);
    expect(A.signInBlockedBy(settingsState, { role: 'officer' as never })).toEqual(v['signInBlockedOfficer']);
    expect(A.signInBlockedBy(settingsState, { role: 'admin' as never })).toEqual(v['signInBlockedAdmin']);
    expect(A.auditLog(accountsState, { role: 'admin' as never, id: ADMIN }, { action: 'CHANGE_ROLE' }).map(a => a.id)).toEqual(v['auditByAdmin']);
    let officerAudit: unknown;
    try { officerAudit = A.auditLog(accountsState, { role: 'officer' as never, id: OFFICER }); } catch (e) { officerAudit = (e as Error).message; }
    expect(officerAudit).toEqual(v['auditByOfficer']);
    expect(A.documentRulesView()).toEqual(v['documentRulesView']);
    expect(A.workflowStagesView()).toEqual(v['workflowStagesView']);
    expect([...A.ELIGIBILITY_RULES]).toEqual(v['eligibilityRules']);
    expect([...A.TIMEZONES]).toEqual(v['timezones']);
    expect({ ...A.DEFAULT_SETTINGS }).toEqual(v['defaultSettings']);
    expect(A.MIN_ACTIVE_ADMINS).toBe(v['minActiveAdmins']);
    expect(A.organizationDetail(structuredClone(SEED) as unknown as AdminState, 'org-001')).toEqual(v['organizationDetail']);
    expect(A.analyticsSnapshot(catalogueState)).toEqual(v['analytics']);
    expect(A.ruleConfigOf(rulesState)).toEqual(v['ruleConfigAfterRules']);
    reset();
  });
});
