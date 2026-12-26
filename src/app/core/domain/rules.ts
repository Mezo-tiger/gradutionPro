// Ported from assets/domain.js (configurable rules, spec 9.6 to 9.8).
// Mandatory rules stay in code. The administrator changes the parameters below.
import type { EngineState, VesselRecord } from './engine.model';
import { STATUS } from './domain';
import type { RoleId } from './domain';
import type { Service } from './catalogue.model';

export const HEAVY_VESSEL_TYPES: readonly string[] = ['Tanker', 'Container Vessel', 'Bulk Carrier'];
export const TONNAGE_CERTIFICATE_THRESHOLD_GT = 500; // PLACEHOLDER — confirm with the regulator

export type CheckId = 'vessel-active' | 'certificate-on-record' | 'no-open-request' | 'not-pending-claim';

export interface RuleCheck {
  label: string;
  nextAction: string;
  test: (state: EngineState, vessel: VesselRecord | null, service: Service) => boolean;
}

export const RULE_CHECKS: Record<CheckId, RuleCheck> = {
  'vessel-active': {
    label: 'Vessel status is Active',
    nextAction: 'Only an active vessel can use this service.',
    test: (_s, vessel) => vessel?.status === 'Active',
  },
  'certificate-on-record': {
    label: 'A certificate is on record for the vessel',
    nextAction: 'Request a certificate first.',
    test: (state, vessel) => Boolean(vessel) && state.certificates.some(item => item.vesselId === vessel!.id),
  },
  'no-open-request': {
    label: 'No request is open for this vessel and service',
    nextAction: 'Wait for the open request to finish, or track it.',
    test: (state, vessel, service) => !vessel || !state.applications.some(item =>
      item.vesselId === vessel.id && item.serviceId === service.id &&
      !['Rejected', 'Cancelled', 'Expired', STATUS.ISSUED].includes(item.status)),
  },
  'not-pending-claim': {
    label: 'The vessel has no ownership claim pending',
    nextAction: 'Wait for the ownership claim to be decided.',
    test: (_s, vessel) => !vessel?.pendingClaim || vessel.pendingClaim.status !== 'Pending verification',
  },
};

export interface DocumentCondition {
  label: string;
  test: (vessel: VesselRecord | null, role: RoleId, service: Service, value: unknown) => boolean;
}

export const DOCUMENT_CONDITIONS: Record<'gross-tonnage-at-least' | 'vessel-type-is' | 'applicant-is' | 'renewal', DocumentCondition> = {
  'gross-tonnage-at-least': {
    label: 'Gross tonnage is at least the value',
    test: (vessel, _r, _s, value) => Boolean(vessel) && (Number(vessel!.grossTonnage) || 0) >= Number(value),
  },
  'vessel-type-is': {
    label: 'Vessel type is one of the values',
    test: (vessel, _r, _s, value) => Boolean(vessel) && (value as string[]).includes(vessel!.type ?? ''),
  },
  'applicant-is': {
    label: 'Applicant is the role',
    test: (_v, role, _s, value) => role === value,
  },
  renewal: {
    label: 'The service is a renewal',
    test: (_v, _r, service) => Boolean(service.renewal),
  },
};

export interface ExtraEligibilityRule {
  id: string;
  serviceId: string;
  check: CheckId;
  label?: string;
  nextAction?: string;
  enabled: boolean;
}

export interface ExtraDocumentRule {
  id: string;
  serviceId: string;
  document: string;
  condition: keyof typeof DOCUMENT_CONDITIONS;
  value: unknown;
  enabled: boolean;
}

export interface RuleConfig {
  tonnageThresholdGT: number;
  heavyVesselTypes: readonly string[];
  reviewTargetDays: number;
  stageTargets: Readonly<Record<string, number>>;
  extraEligibility: readonly ExtraEligibilityRule[];
  extraDocuments: readonly ExtraDocumentRule[];
  weekend: readonly string[];
  holidays: readonly string[];
}

export const RULE_CONFIG_DEFAULTS: RuleConfig = {
  tonnageThresholdGT: 500, // PLACEHOLDER
  heavyVesselTypes: ['Tanker', 'Container Vessel', 'Bulk Carrier'],
  reviewTargetDays: 2, // PLACEHOLDER
  stageTargets: { documentReview: 2, inspectionScheduling: 3, officerRecommendation: 2, managerDecision: 1 },
  extraEligibility: [],
  extraDocuments: [],
  weekend: ['Friday', 'Saturday'], // PLACEHOLDER
  holidays: [],
};

// The active configuration. Set when the administrator's stored configuration is applied.
let active: RuleConfig = { ...RULE_CONFIG_DEFAULTS };

export function setActiveRuleConfig(config: Partial<RuleConfig> = {}): void {
  active = {
    ...RULE_CONFIG_DEFAULTS,
    ...config,
    stageTargets: { ...RULE_CONFIG_DEFAULTS.stageTargets, ...(config.stageTargets ?? {}) },
    heavyVesselTypes: config.heavyVesselTypes ?? RULE_CONFIG_DEFAULTS.heavyVesselTypes,
    extraEligibility: config.extraEligibility ?? [],
    extraDocuments: config.extraDocuments ?? [],
    weekend: config.weekend ?? RULE_CONFIG_DEFAULTS.weekend,
    holidays: config.holidays ?? [],
  };
}

export function currentRuleConfig(): RuleConfig {
  return active;
}

export function activeConfig(): RuleConfig {
  return active;
}

// Shared with documents.ts: the active threshold and vessel types apply to built-in rules.
export function effectiveThreshold(): number {
  return active.tonnageThresholdGT;
}

export function effectiveHeavyTypes(): readonly string[] {
  return active.heavyVesselTypes;
}

export function eligibilityRulesFor(serviceId: string): ExtraEligibilityRule[] {
  return active.extraEligibility.filter(rule => rule.serviceId === '*' || rule.serviceId === serviceId);
}

