// Ported from assets/domain.js: vessel registration wizard rules (file checks, step validation, summary card).
import { snapshotFee } from './fees';
import type { Service } from './catalogue.model';

export const WIZARD_STEPS: readonly string[] = [
  'Eligibility', 'Vessel identity', 'Technical information', 'Ownership',
  'Documents', 'Review and declaration', 'Payment', 'Submission confirmation',
];

export const FILE_RULES = Object.freeze({ extensions: ['pdf', 'jpg', 'jpeg', 'png'], maxBytes: 10 * 1024 * 1024 });

export interface UploadedFile { name: string; size: number }

export function validateFile(file: UploadedFile | null | undefined): string | null {
  if (!file || !file.name) return 'A file is required.';
  const ext = (file.name.split('.').pop() ?? '').toLowerCase();
  if (!FILE_RULES.extensions.includes(ext)) return 'Unsupported format. Use PDF, JPG or PNG.';
  if (file.size > FILE_RULES.maxBytes) return 'The file is larger than 10 MB.';
  if (file.size === 0) return 'The file is empty.';
  return null;
}

// The draft the wizard collects. Fields are optional until their step is validated.
export interface WizardDraft {
  name?: string;
  imo?: string;
  flag?: string;
  callSign?: string;
  type?: string;
  grossTonnage?: number | string;
  netTonnage?: number | string;
  length?: number | string;
  breadth?: number | string;
  draft?: number | string;
  engine?: string;
  builder?: string;
  yearBuilt?: number | string;
  ownerType?: string;
  proofOfOwnership?: UploadedFile | null;
  files?: Record<string, UploadedFile | undefined>;
  declaration?: boolean;
}

export interface RequiredDocument { name: string }
export interface StepValidation { valid: boolean; errors: Record<string, string> }

export function validateWizardStep(stepIndex: number, draft: WizardDraft, requiredDocs: readonly RequiredDocument[] = []): StepValidation {
  const errors: Record<string, string> = {};
  const text = (v: unknown) => String(v ?? '').trim();
  if (stepIndex === 1) {
    if (!text(draft.name)) errors['name'] = 'Enter the vessel name.';
    if (!/^IMO \d{7}$/.test(text(draft.imo))) errors['imo'] = 'Use the format IMO 1234567.';
    if (!text(draft.flag)) errors['flag'] = 'Enter the flag state.';
    if (draft.callSign !== undefined && text(draft.callSign).length > 10) errors['callSign'] = 'Call sign is at most 10 characters.';
  }
  if (stepIndex === 2) {
    if (!text(draft.type)) errors['type'] = 'Select the vessel type.';
    const gt = Number(draft.grossTonnage), nt = Number(draft.netTonnage);
    if (!(gt > 0)) errors['grossTonnage'] = 'Enter the gross tonnage.';
    if (!(nt > 0)) errors['netTonnage'] = 'Enter the net tonnage.';
    if (gt > 0 && nt > 0 && nt > gt) errors['netTonnage'] = 'Net tonnage cannot exceed gross tonnage.';
    if (!(Number(draft.length) > 0)) errors['length'] = 'Enter the length.';
    if (!(Number(draft.breadth) > 0)) errors['breadth'] = 'Enter the breadth.';
    if (!(Number(draft.draft) > 0)) errors['draft'] = 'Enter the draft.';
    if (!text(draft.engine)) errors['engine'] = 'Enter the engine details.';
    if (!text(draft.builder)) errors['builder'] = 'Enter the builder.';
    const year = Number(draft.yearBuilt);
    if (!(year >= 1900 && year <= 2026)) errors['yearBuilt'] = 'Enter a year between 1900 and 2026.';
  }
  if (stepIndex === 3) {
    if (!['owner', 'company'].includes(draft.ownerType ?? '')) errors['ownerType'] = 'Select the owner: individual or company.';
    if (!draft.proofOfOwnership) {
      errors['proofOfOwnership'] = 'Attach proof of ownership.';
    } else {
      const problem = validateFile(draft.proofOfOwnership);
      if (problem) errors['proofOfOwnership'] = problem;
    }
  }
  if (stepIndex === 4) {
    requiredDocs.forEach(doc => {
      const file = draft.files?.[doc.name];
      if (!file) { errors[doc.name] = `${doc.name} is required.`; return; }
      const problem = validateFile(file);
      if (problem) errors[doc.name] = problem;
    });
  }
  if (stepIndex === 5 && draft.declaration !== true) {
    errors['declaration'] = 'You must confirm the declaration before continuing.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export interface WizardSummary {
  service: string;
  vessel: string;
  currentStep: string;
  estimatedFee: number;
  currency: string;
  estimatedTime: string;
}

// Persistent summary card (spec 6.5).
export function wizardSummary(service: Service, draft: WizardDraft, stepIndex: number): WizardSummary {
  const fee = snapshotFee(service, { grossTonnage: Number(draft.grossTonnage) || 0, type: draft.type } as never);
  return {
    service: service.title,
    vessel: draft.name || 'Not entered yet',
    currentStep: WIZARD_STEPS[stepIndex],
    estimatedFee: fee.total,
    currency: fee.currency,
    estimatedTime: service.duration,
  };
}
