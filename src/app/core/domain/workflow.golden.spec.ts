// Golden scenarios: replays the same steps as gen/generate4.mjs on the seed and compares every result,
// every error message, and the final state with what the vanilla source produced.
import { describe, it, expect } from 'vitest';
import golden from './golden-workflow.json';
import { SEED } from './seed.data';
import * as W from './workflow';

type Step = { who: string; fn: string; args: unknown[]; at: string };
type Golden = { steps: Record<string, Step[]>; results: Record<string, { log: { who: string; fn: string; ok: boolean; result?: unknown; error?: string }[]; state: unknown }> };
const g = golden as unknown as Golden;

const fns = W as unknown as Record<string, (...a: unknown[]) => unknown>;

function run(steps: Step[]) {
  const state = structuredClone(SEED) as unknown as Parameters<typeof W.submitRenewal>[0];
  let lastApp: string | null = null;
  let lastInsp: string | null = null;
  const actorOf = (key: string) => {
    const id = ({ owner: 'usr-owner', company: 'usr-company', officer: 'usr-officer', manager: 'usr-manager', admin: 'usr-admin' } as Record<string, string>)[key];
    return state.users.find(u => u.id === id) as unknown as Parameters<typeof W.submitRenewal>[2];
  };
  const log: { who: string; fn: string; ok: boolean; result?: unknown; error?: string }[] = [];
  for (const step of steps) {
    const resolved = step.args.map(a => (a === '$app' ? lastApp : a === '$insp' ? lastInsp
      : a === '$inv' ? state.applications.find(x => x.id === lastApp)?.invoiceId : a));
    const actor = actorOf(step.who);
    try {
      const result = fns[step.fn](state, ...resolved, actor, new Date(step.at)) as { id?: string; serviceId?: string } | null;
      if (step.fn === 'requestInspection' && result?.id) lastInsp = result.id;
      if (result && result.serviceId && result.id) lastApp = result.id;
      if (result && result.id && String(result.id).startsWith('ins-')) lastInsp = result.id;
      log.push({ who: step.who, fn: step.fn, ok: true, result: result ?? null });
    } catch (e) {
      log.push({ who: step.who, fn: step.fn, ok: false, error: (e as Error).message });
    }
  }
  return { log, state };
}

describe('workflow matches the vanilla source', () => {
  for (const name of Object.keys(g.steps)) {
    it(`scenario ${name}: every step result and the final state are identical`, () => {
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
    });
  }
});
