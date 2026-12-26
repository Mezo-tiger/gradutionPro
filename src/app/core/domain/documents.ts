// Ported from assets/domain.js: document policy, built-in and administrator rules, requirements, warnings.
import type { VesselRecord } from './engine.model';
import { ROLE } from './domain';
import type { RoleId } from './domain';
import type { Service } from './catalogue.model';
import { DOCUMENT_CONDITIONS, activeConfig, effectiveHeavyTypes, effectiveThreshold } from './rules';

export const DOCUMENT_POLICY = {
  formats: ['PDF', 'JPG', 'PNG'],
  maxSizeMb: 10,
  expiryWarningDays: 30,
} as const;

export interface DocumentRuleDef {
  id: string;
  document: string;
  appliesTo: {
    serviceIds?: readonly string[];
    applicantRoles?: readonly RoleId[];
    vesselTypes?: readonly string[];
    minGT?: number;
  };
}

export const TONNAGE_CERTIFICATE_THRESHOLD_GT = 500; // PLACEHOLDER — confirm with the regulator

export const DOCUMENT_RULES: readonly DocumentRuleDef[] = [
  { id: 'rule-tonnage-cert', document: 'Tonnage certificate', appliesTo: { serviceIds: ['svc-register', 'svc-renew'], minGT: TONNAGE_CERTIFICATE_THRESHOLD_GT } },
  { id: 'rule-pollution-cert', document: 'Pollution prevention certificate', appliesTo: { serviceIds: ['svc-register'], vesselTypes: ['Tanker', 'Container Vessel', 'Bulk Carrier'] } },
  { id: 'rule-agent-letter', document: 'Owner authorisation letter', appliesTo: { applicantRoles: [ROLE.AGENT] } },
];

function effectiveDocumentRules(): DocumentRuleDef[] {
  return DOCUMENT_RULES.map(rule => {
    if (rule.id === 'rule-tonnage-cert') return { ...rule, appliesTo: { ...rule.appliesTo, minGT: effectiveThreshold() } };
    if (rule.id === 'rule-pollution-cert') return { ...rule, appliesTo: { ...rule.appliesTo, vesselTypes: effectiveHeavyTypes() } };
    return rule;
  });
}

function ruleMatches(rule: DocumentRuleDef, service: Service, vessel: VesselRecord | null, role: RoleId, publicView: boolean): boolean {
  const a = rule.appliesTo;
  if (a.serviceIds && !a.serviceIds.includes(service.id)) return false;
  if (a.applicantRoles && !a.applicantRoles.includes(role)) return false;
  if (a.vesselTypes && !(vessel && a.vesselTypes.includes(vessel.type ?? ''))) return false;
  if (a.minGT !== undefined) {
    // Public view has no vessel: show the rule as conditional instead of hiding it.
    if (!vessel) return publicView;
    if ((Number(vessel.grossTonnage) || 0) < a.minGT) return false;
  }
  return true;
}

export interface RequiredDocument {
  name: string;
  required: boolean;
  ruleId?: string;
  formats: readonly string[];
  maxSizeMb: number;
}

export function requiredDocuments(service: Service, vessel: VesselRecord | null, applicantRole: RoleId): RequiredDocument[] {
  const publicView = !vessel;
  const items: { name: string; required: boolean; ruleId?: string }[] = [];
  const add = (name: string, required: boolean, extra: { ruleId?: string } = {}) => {
    if (!items.some(item => item.name === name)) items.push({ name, required, ...extra });
  };

  service.documents.forEach(name => add(name, true));

  const rules = effectiveDocumentRules();
  const threshold = activeConfig().tonnageThresholdGT;
  const conditional = service.conditionalDocuments ?? [];

  conditional.forEach(name => {
    const rule = rules.find(item => item.document === name);
    if (!rule) return;
    if (ruleMatches(rule, service, vessel, applicantRole, publicView)) {
      add(publicView ? `${name} (if ${threshold} GT or more)` : name, true, { ruleId: rule.id });
    }
  });

  rules.forEach(rule => {
    if (conditional.includes(rule.document)) return;
    if (ruleMatches(rule, service, vessel, applicantRole, publicView)) {
      add(rule.document, true, { ruleId: rule.id });
    }
  });

  // Administrator-defined conditional documents (AND of one condition each).
  activeConfig().extraDocuments.forEach(item => {
    if (!item.enabled) return;
    if (item.serviceId !== '*' && item.serviceId !== service.id) return;
    const condition = DOCUMENT_CONDITIONS[item.condition];
    if (!condition) return;
    const applies = condition.test(vessel, applicantRole, service, item.value);
    if (applies || (publicView && item.condition !== 'applicant-is')) {
      add(applies ? item.document : `${item.document} (if ${condition.label.toLowerCase()})`, true, { ruleId: item.id });
    }
  });

  return items.map(item => ({ ...item, formats: DOCUMENT_POLICY.formats, maxSizeMb: DOCUMENT_POLICY.maxSizeMb }));
}

export interface DocumentWithExpiry {
  expiresAt?: string | null;
}

export function documentWarnings(document: DocumentWithExpiry | null | undefined, today: Date = new Date()): string[] {
  if (!document?.expiresAt) return [];
  const days = (new Date(document.expiresAt).getTime() - today.getTime()) / 86400000;
  if (days < 0) return ['expired'];
  if (days <= DOCUMENT_POLICY.expiryWarningDays) return ['expiring'];
  return [];
}

