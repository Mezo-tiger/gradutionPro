// Ported from assets/admin.js: administrator governance (spec 9, 16).
// The administrator configures the platform and manages accounts. Never decides applications or issues certificates.
import { ROLE, PERMISSION, ACCOUNT_ROLES, assertPermission } from './domain';
import type { RoleId } from './domain';
import { nextSeqId } from './ids';
import { activeServices, BASE_SERVICES, findActiveService } from './catalogue.state';
import { DOCUMENT_RULES, TONNAGE_CERTIFICATE_THRESHOLD_GT } from './documents';
import { RULE_CHECKS, DOCUMENT_CONDITIONS, RULE_CONFIG_DEFAULTS, HEAVY_VESSEL_TYPES, setActiveRuleConfig } from './rules';
import type { RuleConfig, ExtraEligibilityRule, ExtraDocumentRule } from './rules';
import type { WorkflowState, WorkflowApplication, WorkflowActor } from './workflow.model';
import type { Service } from './catalogue.model';

export interface AdminUser {
  id: string;
  name: string;
  role: RoleId;
  email: string;
  status?: string;
  organizationId?: string | null;
  mustSetPassword?: boolean;
  createdBy?: string;
  createdAt?: string;
}

export interface Organization {
  id: string;
  status: string;
}

export interface FeeVersion {
  version: number;
  serviceId: string;
  previousFee: number;
  fee: number;
  effectiveFrom: string;
  reason: string;
  createdBy: string;
  createdAt: string;
}

export interface ServiceStatusRecord {
  status: string;
  reason: string;
  changedBy: string;
  changedAt: string;
}

export interface Configuration {
  feeVersions: FeeVersion[];
  serviceStatus: Record<string, ServiceStatusRecord>;
}

export interface Settings {
  platformName: string;
  locale: string;
  timezone: string;
  sessionMinutes: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  updatedAt?: string;
}

// Everything the administration module reads or writes.
export interface AdminState extends Omit<WorkflowState, 'users'> {
  users: AdminUser[];
  organizations: Organization[];
  configuration?: Configuration;
  settings?: Partial<Settings>;
  ruleConfig?: Partial<RuleConfig>;
}

const DOCUMENT_RULES_VIEW = DOCUMENT_RULES.map(rule => ({
  id: rule.id,
  document: rule.document,
  rule: rule.id === 'rule-tonnage-cert' ? `Gross tonnage of ${TONNAGE_CERTIFICATE_THRESHOLD_GT} GT or more (threshold is a placeholder)`
    : rule.id === 'rule-pollution-cert' ? `Vessel type: ${HEAVY_VESSEL_TYPES.join(', ')}`
    : rule.id === 'rule-agent-letter' ? 'Applicant is an authorised agent'
    : 'Renewal',
}));

const CONSUMER_DOMAINS = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'live.com', 'icloud.com'];
export const MIN_ACTIVE_ADMINS = 2;
const KNOWN_VESSEL_TYPES = ['Cargo Vessel', 'Bulk Carrier', 'Tanker', 'Container Vessel', 'Passenger Vessel', 'Fishing Vessel'];

function audit(state: AdminState, actor: { id: string }, action: string, entity: string, reason = '', at: Date = new Date()) {
  state.audit.push({ id: nextSeqId('aud', state.audit.map(item => item.id)), actorId: actor.id, action, entity, reason, at: at.toISOString() });
}

function requireAdmin(actor: { role: RoleId } | null | undefined): void {
  assertPermission(actor!.role, PERMISSION.CONFIGURE);
  if (actor!.role !== ROLE.ADMIN) throw new Error('Only the administrator configures the platform.');
}

function configuration(state: AdminState): Configuration {
  state.configuration = state.configuration ?? { feeVersions: [], serviceStatus: {} };
  return state.configuration;
}

export function activeAdmins(state: AdminState): AdminUser[] {
  return state.users.filter(user => user.role === ROLE.ADMIN && user.status !== 'Inactive');
}

// Applies stored fee versions and service statuses to the active catalogue in place.
// Applications keep their own fee snapshot, so changing a fee never alters them (spec 9.5, 16.5).
export function applyConfiguration(state: Partial<AdminState> | null | undefined): void {
  setActiveRuleConfig((state?.ruleConfig ?? {}) as Partial<RuleConfig>);
  const config: Configuration = state?.configuration ?? { feeVersions: [], serviceStatus: {} };
  activeServices.forEach((service, index) => {
    const base = BASE_SERVICES[index];
    const versions = config.feeVersions.filter(item => item.serviceId === service.id);
    const latest = versions[versions.length - 1];
    service.fee = latest ? latest.fee : base.fee;
    service.status = (config.serviceStatus[service.id]?.status || base.status) as Service['status'];
  });
}

export function changeUserRole(state: AdminState, userId: string, { role, reason }: { role: string; reason?: string }, actor: WorkflowActor, at: Date = new Date()): AdminUser {
  requireAdmin(actor);
  const user = state.users.find(item => item.id === userId);
  if (!user) throw new Error('User not found.');
  if (!(ACCOUNT_ROLES as readonly string[]).includes(role)) throw new Error('Choose a valid role.');
  if (!String(reason || '').trim()) throw new Error('Every role change needs a reason.');
  if (role === user.role) throw new Error('The user already has this role.');
  if (user.id === actor.id && user.role === ROLE.ADMIN && role !== ROLE.ADMIN) {
    throw new Error('An administrator cannot remove their own administrative role.');
  }
  if (user.role === ROLE.ADMIN && role !== ROLE.ADMIN && activeAdmins(state).length <= MIN_ACTIVE_ADMINS) {
    throw new Error(`At least ${MIN_ACTIVE_ADMINS} active administrators must remain.`);
  }
  const previous = user.role;
  user.role = role as RoleId;
  audit(state, actor, 'CHANGE_ROLE', userId, `${previous} → ${role}: ${String(reason).trim()}`, at);
  return user;
}

export function setUserActive(state: AdminState, userId: string, { active, reason }: { active: boolean; reason?: string }, actor: WorkflowActor, at: Date = new Date()): AdminUser {
  requireAdmin(actor);
  const user = state.users.find(item => item.id === userId);
  if (!user) throw new Error('User not found.');
  if (!String(reason || '').trim()) throw new Error('Every deactivation or reactivation needs a reason.');
  if (!active && user.id === actor.id) throw new Error('An administrator cannot deactivate their own account.');
  if (!active && user.role === ROLE.ADMIN && activeAdmins(state).length <= MIN_ACTIVE_ADMINS) {
    throw new Error(`At least ${MIN_ACTIVE_ADMINS} active administrators must remain.`);
  }
  user.status = active ? 'Active' : 'Inactive';
  audit(state, actor, active ? 'REACTIVATE_USER' : 'DEACTIVATE_USER', userId, String(reason).trim(), at);
  return user;
}

// Staff accounts are created here only (spec 2, 9.2). Consumer addresses are refused for staff.
export function createStaffAccount(state: AdminState, { name, email, role }: { name?: string; email?: string; role: string }, actor: WorkflowActor, at: Date = new Date()): AdminUser {
  requireAdmin(actor);
  if (![ROLE.OFFICER, ROLE.MANAGER, ROLE.ADMIN].includes(role as never)) throw new Error('Only officer, manager or administrator accounts are created here.');
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim();
  if (!cleanName) throw new Error("Enter the staff member's name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new Error('Enter a valid work email address.');
  if (CONSUMER_DOMAINS.includes(cleanEmail.split('@')[1].toLowerCase())) throw new Error('Staff accounts need a work email, not a personal one.');
  if (state.users.some(user => user.email.toLowerCase() === cleanEmail.toLowerCase())) throw new Error('An account with this email already exists.');
  const user: AdminUser = {
    id: nextSeqId('usr', state.users.map(item => item.id)), name: cleanName, role: role as RoleId, email: cleanEmail,
    status: 'Invited', mustSetPassword: true, createdBy: actor.id, createdAt: at.toISOString(),
  };
  state.users.push(user);
  audit(state, actor, 'CREATE_STAFF_ACCOUNT', user.id, `${role}: ${cleanEmail}`, at);
  return user;
}

// A new fee version. Only the administrator sets fees; the manager waives, the administrator does not (spec 12.2).
export function setServiceFee(state: AdminState, { serviceId, fee, effectiveFrom, reason }: { serviceId: string; fee: unknown; effectiveFrom?: string; reason?: string }, actor: WorkflowActor, at: Date = new Date()): FeeVersion {
  requireAdmin(actor);
  const service = findActiveService(serviceId);
  if (!service) throw new Error('Service not found.');
  const amount = Number(fee);
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Enter a fee of zero or more.');
  if (!String(reason || '').trim()) throw new Error('A fee change needs a reason.');
  const config = configuration(state);
  const versions = config.feeVersions.filter(item => item.serviceId === serviceId);
  const previous = versions.length ? versions[versions.length - 1].fee : BASE_SERVICES.find(item => item.id === serviceId)!.fee;
  const version: FeeVersion = {
    version: versions.length + 2, serviceId, previousFee: previous, fee: amount,
    effectiveFrom: effectiveFrom || at.toISOString().slice(0, 10), reason: String(reason).trim(),
    createdBy: actor.id, createdAt: at.toISOString(),
  };
  config.feeVersions.push(version);
  audit(state, actor, 'CHANGE_FEE', serviceId, `${previous} → ${amount} EGP (version ${version.version}): ${version.reason}`, at);
  applyConfiguration(state);
  return version;
}

export function setServiceStatus(state: AdminState, serviceId: string, { status, reason }: { status: string; reason?: string }, actor: WorkflowActor, at: Date = new Date()): ServiceStatusRecord {
  requireAdmin(actor);
  if (!findActiveService(serviceId)) throw new Error('Service not found.');
  if (!['Active', 'Under Review', 'Disabled'].includes(status)) throw new Error('Choose Active, Under Review or Disabled.');
  if (!String(reason || '').trim()) throw new Error('A status change needs a reason.');
  const config = configuration(state);
  config.serviceStatus[serviceId] = { status, reason: String(reason).trim(), changedBy: actor.id, changedAt: at.toISOString() };
  audit(state, actor, 'CHANGE_SERVICE_STATUS', serviceId, `${status}: ${String(reason).trim()}`, at);
  applyConfiguration(state);
  return config.serviceStatus[serviceId];
}

// Read-only audit log, administrators only (spec 9.11).
export function auditLog(state: AdminState, actor: { role: RoleId; id?: string } | null | undefined, filters: { action?: string; actorId?: string; text?: string } = {}) {
  if (!actor || !(actor.role === ROLE.ADMIN)) throw new Error('The audit log is available to administrators only.');
  return state.audit.filter(entry => {
    if (filters.action && entry.action !== filters.action) return false;
    if (filters.actorId && entry.actorId !== filters.actorId) return false;
    if (filters.text && !JSON.stringify(entry).toLowerCase().includes(filters.text.toLowerCase())) return false;
    return true;
  });
}

// ---------------------------------------------------------------------------
// Platform settings (spec 9.11). Maintenance mode blocks everyone except administrators.
// ---------------------------------------------------------------------------
export const TIMEZONES: readonly string[] = ['Africa/Cairo', 'Asia/Riyadh', 'Europe/Athens', 'UTC'];
export const DEFAULT_SETTINGS: Readonly<Settings> = {
  platformName: 'Maritime Digital Services',
  locale: 'en',
  timezone: 'Africa/Cairo',
  sessionMinutes: 30,
  maintenanceMode: false,
  maintenanceMessage: 'The platform is under maintenance. Please try again later.',
};

export function settingsOf(state: AdminState): Settings {
  return { ...DEFAULT_SETTINGS, ...(state.settings ?? {}) } as Settings;
}

export function updateSettings(state: AdminState, patch: Partial<Settings> & { reason?: string }, actor: WorkflowActor, at: Date = new Date()): Partial<Settings> {
  requireAdmin(actor);
  const current = settingsOf(state);
  const next: Settings = { ...current, ...patch } as Settings;
  if (!String(next.platformName || '').trim()) throw new Error('Enter the platform name.');
  if (!TIMEZONES.includes(next.timezone)) throw new Error('Choose a supported time zone.');
  const minutes = Number(next.sessionMinutes);
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) throw new Error('Session length must be between 5 and 120 minutes.');
  next.sessionMinutes = minutes;
  const maintenanceChanged = next.maintenanceMode !== current.maintenanceMode;
  if (maintenanceChanged && !String(patch.reason || '').trim()) throw new Error('Give a reason for turning maintenance mode on or off.');
  const changed = Object.keys(DEFAULT_SETTINGS).filter(key => String((current as unknown as Record<string, unknown>)[key]) !== String((next as unknown as Record<string, unknown>)[key]));
  state.settings = { ...next, updatedAt: at.toISOString() };
  if (changed.length) {
    audit(state, actor, 'UPDATE_SYSTEM_SETTINGS', 'platform', `${changed.join(', ')}${maintenanceChanged ? ` — ${String(patch.reason).trim()}` : ''}`, at);
  }
  return state.settings;
}

// Maintenance mode: only administrators can sign in while it is on.
export function signInBlockedBy(state: AdminState, user: { role: RoleId }): string | null {
  const settings = settingsOf(state);
  if (settings.maintenanceMode && user.role !== ROLE.ADMIN) return settings.maintenanceMessage;
  return null;
}

// ---------------------------------------------------------------------------
// Read-only views generated from the code (spec 9.4, 9.6 to 9.10, 9.3)
// ---------------------------------------------------------------------------
export const ELIGIBILITY_RULES = [
  { id: 'service-active', applies: 'Every service', rule: 'The service is Active (not Under Review or Disabled).' },
  { id: 'audience', applies: 'Every service', rule: 'The account type is listed as allowed for the service.' },
  { id: 'agent-register', applies: 'Register New Vessel', rule: 'Authorised agents cannot register new vessels.' },
  { id: 'no-active-registration', applies: 'Register New Vessel', rule: 'The vessel does not already have an active registration.' },
  { id: 'company-verified', applies: 'Company accounts', rule: 'The company is verified by an officer.' },
  { id: 'authorised-representative', applies: 'Services on an existing vessel', rule: 'The applicant is the owner, a linked company, or a linked agent.' },
  { id: 'ownership-pending', applies: 'Services on a vessel with a pending claim', rule: 'Change requests are blocked until the claim is verified.' },
  { id: 'certificate-exists', applies: 'Renewal', rule: 'A certificate is on record for the vessel.' },
  { id: 'no-pending-request', applies: 'Every service with a vessel', rule: 'No open request exists for the same vessel and service.' },
] as const;

export function documentRulesView() {
  return DOCUMENT_RULES_VIEW;
}

export function workflowStagesView(): [string, string, string][] {
  return [
    ['Submitted', 'Officer (review queue)', 'Yes'],
    ['Under Review', 'Officer', 'Yes'],
    ['Recommended', 'Manager (approval queue)', 'Yes'],
    ['Awaiting Invoice Payment', 'Owner or company pays', 'When a fee applies'],
    ['Approved', 'Manager', 'Yes'],
    ['Certificate Issued', 'Manager', 'Yes'],
  ];
}

// Account and organisation views for administrators.
export function organizationDetail(state: AdminState, organizationId: string) {
  const organization = state.organizations.find(item => item.id === organizationId);
  if (!organization) return null;
  const users = state.users.filter(user => user.organizationId === organizationId);
  const vessels = state.vessels.filter(vessel => vessel.organizationId === organizationId);
  const vesselIds = new Set(vessels.map(vessel => vessel.id));
  const applications = state.applications.filter(item => item.vesselId !== null && vesselIds.has(item.vesselId));
  const documents = state.documents.filter(item => applications.some(app => app.id === item.applicationId));
  return { organization, users, vessels, applications, documents };
}

// Counts for the analytics screen. Computed from stored records, never edited here.
export function analyticsSnapshot(state: AdminState) {
  const count = (list: readonly Record<string, unknown>[], key: string) => list.reduce<Record<string, number>>((acc, item) => {
    const k = String(item[key] || 'Unknown');
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});
  const apps: WorkflowApplication[] = state.applications;
  const approved = apps.filter(item => item.managerDecision === 'approve').length;
  const rejected = apps.filter(item => item.managerDecision === 'reject').length;
  const decided = approved + rejected;
  const byService = apps.reduce<Record<string, number>>((acc, item) => {
    const k = findActiveService(item.serviceId)?.title ?? item.serviceId;
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});
  return {
    totals: { users: state.users.length, organizations: state.organizations.length, vessels: state.vessels.length, applications: apps.length, certificates: state.certificates.length },
    applicationsByStatus: count(apps as never, 'status'),
    applicationsByService: byService,
    decisions: { approved, rejected, approvalRate: decided ? Math.round((approved / decided) * 100) : null },
    inspectionsByStatus: count(state.inspections as never, 'status'),
    certificatesByStatus: count(state.certificates as never, 'status'),
    invoices: {
      outstanding: state.invoices.filter(item => item.status === 'Outstanding').reduce((s, i) => s + i.amount, 0),
      paid: state.invoices.filter(item => item.status === 'Paid').reduce((s, i) => s + i.amount, 0),
    },
  };
}

// ---------------------------------------------------------------------------
// Configurable rules (spec 9.6 to 9.8). Stored in state.ruleConfig and applied to the engine at once.
// ---------------------------------------------------------------------------
// Same keys as the source. Working week and holidays are only present once the administrator sets them.
export function ruleConfigOf(state: AdminState): RuleConfig {
  return (state.ruleConfig as RuleConfig | undefined) ?? ({
    tonnageThresholdGT: RULE_CONFIG_DEFAULTS.tonnageThresholdGT,
    heavyVesselTypes: [...RULE_CONFIG_DEFAULTS.heavyVesselTypes],
    reviewTargetDays: RULE_CONFIG_DEFAULTS.reviewTargetDays,
    stageTargets: { ...RULE_CONFIG_DEFAULTS.stageTargets },
    extraEligibility: [], extraDocuments: [],
  } as unknown as RuleConfig);
}

export function updateRuleParameters(state: AdminState, patch: Partial<RuleConfig> & { reason?: string }, actor: WorkflowActor, at: Date = new Date()): RuleConfig {
  requireAdmin(actor);
  if (!String(patch.reason || '').trim()) throw new Error('Every change to a rule needs a written reason.');
  const current = ruleConfigOf(state);
  const next: RuleConfig = { ...current };
  if (patch.tonnageThresholdGT !== undefined) {
    const gt = Number(patch.tonnageThresholdGT);
    if (!Number.isFinite(gt) || gt < 0 || gt > 100000) throw new Error('The tonnage threshold must be between 0 and 100,000 GT.');
    next.tonnageThresholdGT = gt;
  }
  if (patch.heavyVesselTypes !== undefined) {
    const types = [...new Set(patch.heavyVesselTypes)];
    if (!types.length) throw new Error('Choose at least one vessel type.');
    if (types.some(type => !KNOWN_VESSEL_TYPES.includes(type))) throw new Error('Choose only known vessel types.');
    next.heavyVesselTypes = types;
  }
  if (patch.reviewTargetDays !== undefined) {
    const days = Number(patch.reviewTargetDays);
    if (!Number.isInteger(days) || days < 1 || days > 30) throw new Error('The review target must be between 1 and 30 days.');
    next.reviewTargetDays = days;
  }
  if (patch.stageTargets !== undefined) {
    const targets: Record<string, number> = { ...current.stageTargets };
    for (const [key, value] of Object.entries(patch.stageTargets)) {
      if (!(key in RULE_CONFIG_DEFAULTS.stageTargets)) throw new Error('Unknown stage.');
      const days = Number(value);
      if (!Number.isInteger(days) || days < 1 || days > 30) throw new Error('Each stage target must be between 1 and 30 days.');
      targets[key] = days;
    }
    next.stageTargets = targets;
  }
  if (patch.holidays !== undefined) {
    const days = [...new Set(patch.holidays.map(day => String(day).trim()).filter(Boolean))];
    if (days.some(day => !/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day + 'T00:00:00Z')))) {
      throw new Error('Write each holiday as YYYY-MM-DD.');
    }
    next.holidays = days.sort();
  }
  if (patch.weekend !== undefined) {
    const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const weekend = [...new Set(patch.weekend)];
    if (weekend.some(day => !names.includes(day))) throw new Error('Choose valid weekdays.');
    if (weekend.length > 3) throw new Error('A working week needs at least four working days.');
    next.weekend = weekend;
  }
  const changed = Object.keys(next).filter(key => JSON.stringify((next as unknown as Record<string, unknown>)[key]) !== JSON.stringify((current as unknown as Record<string, unknown>)[key]));
  state.ruleConfig = next;
  setActiveRuleConfig(next);
  if (changed.length) audit(state, actor, 'UPDATE_RULE_PARAMETERS', 'rules', `${changed.join(', ')} — ${String(patch.reason).trim()}`, at);
  return next;
}

const SERVICE_IDS = () => ['*', ...activeServices.map(service => service.id)];

// Adds a conditional eligibility rule (one check, combined with AND) or a conditional document.
export function addConditionalRule(
  state: AdminState,
  input: { kind: string; serviceId: string; check?: string; label?: string; nextAction?: string; document?: string; condition?: string; value?: unknown; reason?: string },
  actor: WorkflowActor,
  at: Date = new Date(),
): ExtraEligibilityRule | ExtraDocumentRule {
  requireAdmin(actor);
  if (!String(input.reason || '').trim()) throw new Error('Give a reason for adding the rule.');
  if (!SERVICE_IDS().includes(input.serviceId)) throw new Error('Choose a service or all services.');
  const config = ruleConfigOf(state);
  if (input.kind === 'eligibility') {
    const check = RULE_CHECKS[input.check as keyof typeof RULE_CHECKS];
    if (!check) throw new Error('Choose one of the fixed eligibility checks.');
    const rule: ExtraEligibilityRule = {
      id: nextSeqId('ER', (config.extraEligibility ?? []).map(item => item.id)),
      serviceId: input.serviceId, check: input.check as ExtraEligibilityRule['check'],
      label: String(input.label || '').trim() || check.label,
      nextAction: String(input.nextAction || '').trim() || check.nextAction,
      enabled: true,
    };
    state.ruleConfig = { ...config, extraEligibility: [...(config.extraEligibility ?? []), rule] };
    setActiveRuleConfig(state.ruleConfig);
    audit(state, actor, 'ADD_ELIGIBILITY_RULE', rule.id, `${rule.label}: ${String(input.reason).trim()}`, at);
    return rule;
  }
  if (input.kind === 'document') {
    const condition = DOCUMENT_CONDITIONS[input.condition as keyof typeof DOCUMENT_CONDITIONS];
    if (!condition) throw new Error('Choose one of the fixed document conditions.');
    if (!String(input.document || '').trim()) throw new Error('Name the document.');
    let value: unknown = input.value;
    if (input.condition === 'gross-tonnage-at-least') {
      value = Number(value);
      if (!Number.isFinite(value as number) || (value as number) <= 0) throw new Error('Enter a tonnage above zero.');
    }
    if (input.condition === 'vessel-type-is') {
      value = (Array.isArray(value) ? value : [value]).filter(Boolean);
      if (!(value as unknown[]).length || (value as string[]).some(type => !KNOWN_VESSEL_TYPES.includes(type))) throw new Error('Choose known vessel types.');
    }
    if (input.condition === 'applicant-is' && !(ACCOUNT_ROLES as readonly unknown[]).includes(value)) throw new Error('Choose a known account type.');
    const rule: ExtraDocumentRule = {
      id: nextSeqId('ED', (config.extraDocuments ?? []).map(item => item.id)),
      serviceId: input.serviceId, document: String(input.document).trim(), condition: input.condition as ExtraDocumentRule['condition'],
      value: value ?? null, enabled: true,
    };
    state.ruleConfig = { ...config, extraDocuments: [...(config.extraDocuments ?? []), rule] };
    setActiveRuleConfig(state.ruleConfig);
    audit(state, actor, 'ADD_DOCUMENT_RULE', rule.id, `${rule.document}: ${String(input.reason).trim()}`, at);
    return rule;
  }
  throw new Error('Choose eligibility or document.');
}

export function setConditionalRuleEnabled(
  state: AdminState,
  kind: string,
  id: string,
  enabled: boolean,
  reason: string | undefined,
  actor: WorkflowActor,
  at: Date = new Date(),
): ExtraEligibilityRule | ExtraDocumentRule {
  requireAdmin(actor);
  if (!String(reason || '').trim()) throw new Error('Give a reason for turning the rule on or off.');
  const config = ruleConfigOf(state);
  const key = kind === 'eligibility' ? 'extraEligibility' : 'extraDocuments';
  const list = (config[key] ?? []) as (ExtraEligibilityRule | ExtraDocumentRule)[];
  const rule = list.find(item => item.id === id);
  if (!rule) throw new Error('Rule not found.');
  state.ruleConfig = { ...config, [key]: list.map(item => (item.id === id ? { ...item, enabled: Boolean(enabled) } : item)) } as RuleConfig;
  setActiveRuleConfig(state.ruleConfig);
  audit(state, actor, enabled ? 'ENABLE_RULE' : 'DISABLE_RULE', id, String(reason).trim(), at);
  return (state.ruleConfig[key] as (ExtraEligibilityRule | ExtraDocumentRule)[]).find(item => item.id === id)!;
}
