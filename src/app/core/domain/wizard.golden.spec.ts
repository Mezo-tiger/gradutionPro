// Golden tests for the vessel registration wizard: replays gen/generate11.mjs and compares every file check,
// every step validation and every summary card with the vanilla source.
import { describe, it, expect } from 'vitest';
import golden from './golden-wizard.json';
import { SERVICES } from './catalogue.data';
import * as W from './wizard';

type G = {
  files: { input: W.UploadedFile | null; result: string | null }[];
  steps: { step: number; draft: W.WizardDraft; req?: W.RequiredDocument[]; result: W.StepValidation }[];
  summaries: { service?: never; draft?: never }[] & unknown[];
  fileRules: unknown;
  steps_names: string[];
};
const g = golden as unknown as G;

describe('wizard file checks match the vanilla source', () => {
  it('every file gives the same result', () => {
    for (const f of g.files) expect(W.validateFile(f.input), JSON.stringify(f.input)).toBe(f.result);
  });
  it('the file rules and step names are the same', () => {
    expect({ ...W.FILE_RULES, extensions: [...W.FILE_RULES.extensions] }).toEqual(g.fileRules);
    expect([...W.WIZARD_STEPS]).toEqual(g.steps_names);
  });
});

describe('wizard step validation matches the vanilla source', () => {
  it('every step, draft and required-document combination gives the same validation', () => {
    for (const c of g.steps) {
      const got = W.validateWizardStep(c.step, c.draft, c.req ?? []);
      expect(got, `step ${c.step} ${JSON.stringify(c.draft)}`).toEqual(c.result);
    }
  });
});

describe('wizard summary matches the vanilla source', () => {
  it('the summary card gives the same service, step, fee and time', () => {
    const svc = SERVICES.find(s => s.id === 'svc-register')!;
    const cases: [W.WizardDraft, number][] = [
      [{ name: 'MV Test', grossTonnage: 1200, type: 'Cargo Vessel' }, 2],
      [{ grossTonnage: 'abc', type: 'Tanker' }, 0],
      [{}, 7],
    ];
    cases.forEach(([draft, step], i) => {
      expect(W.wizardSummary(svc, draft, step), `summary ${i}`).toEqual((g.summaries as unknown[])[i]);
    });
  });
});
