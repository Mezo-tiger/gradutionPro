// Ported from assets/domain.js: account types, registration validation, password rules, one-time codes,
// account verification (companies by an officer, licences by an administrator).
import { ROLE } from './domain';
import type { RoleId } from './domain';
import { nextSeqId } from './ids';
import { assertMachineTransition } from './domain';
import { ORGANIZATION_TRANSITIONS } from './claims';

export interface AccountTypeOption {
  value: 'owner' | 'company' | 'professional';
  label: string;
  role: RoleId;
  identifierLabel: string;
}

export const ACCOUNT_TYPE_OPTIONS: readonly AccountTypeOption[] = [
  { value: 'owner', label: 'Individual ship owner', role: ROLE.OWNER, identifierLabel: 'National ID (14 digits)' },
  { value: 'company', label: 'Company', role: ROLE.COMPANY, identifierLabel: 'Commercial registration number' },
  { value: 'professional', label: 'Maritime professional (licence verification)', role: ROLE.PROFESSIONAL, identifierLabel: 'Professional licence number' },
];

export const OTP_RULES = Object.freeze({ digits: 6, validMs: 10 * 60 * 1000, resendMs: 45 * 1000, maxAttempts: 5 });

export function accountTypeOption(value: unknown): AccountTypeOption | null {
  return ACCOUNT_TYPE_OPTIONS.find(option => option.value === value) ?? null;
}

const text = (value: unknown) => String(value ?? '').trim();

export interface RegistrationInput {
  type?: string;
  name?: string;
  companyName?: string;
  identifier?: string;
  email?: string;
  phone?: string;
  language?: string;
  twoFactor?: boolean;
}

export interface RegistrationValidation { valid: boolean; errors: Record<string, string> }

export function validateAccountDetails(input: RegistrationInput): RegistrationValidation {
  const errors: Record<string, string> = {};
  const type = accountTypeOption(input.type);
  if (!type) errors['type'] = 'Select an account type.';
  if (!text(input.name)) errors['name'] = 'Enter your full name.';
  if (type?.value === 'company' && !text(input.companyName)) errors['companyName'] = 'Enter the company name.';
  const identifier = text(input.identifier).replace(/\s+/g, '');
  if (type?.value === 'owner' && !/^\d{14}$/.test(identifier)) errors['identifier'] = 'The national ID must be exactly 14 digits.';
  if (type?.value === 'company' && !/^[A-Za-z0-9/-]{5,20}$/.test(identifier)) errors['identifier'] = 'Enter a valid commercial registration number (5 to 20 characters).';
  if (type?.value === 'professional' && !/^[A-Za-z0-9-]{4,20}$/.test(identifier)) errors['identifier'] = 'Enter a valid licence number (4 to 20 characters).';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(input.email))) errors['email'] = 'Enter a valid email address.';
  if (!/^01[0125]\d{8}$/.test(text(input.phone).replace(/[\s-]/g, ''))) errors['phone'] = 'Enter an Egyptian mobile number, for example 01012345678.';
  return { valid: Object.keys(errors).length === 0, errors };
}

export interface AccountUser {
  id: string;
  name: string;
  role: RoleId;
  email?: string;
  identifier?: string;
  ownerId?: string | null;
  organizationId?: string | null;
  status?: string;
  licenceStatus?: string;
  licenceNumber?: string;
  [key: string]: unknown;
}

export interface AccountState {
  users: AccountUser[];
  organizations: { id: string; name: string; registrationNumber: string; legalOwnerId: string; status: string }[];
  vessels: { ownerId?: string | null }[];
  notifications: { id: string; role: string; title: string; body: string; read: boolean }[];
  audit: { id: string; actorId: string; action: string; entity: string; reason: string; at: string }[];
}

export function findAccountConflict(state: AccountState, input: RegistrationInput): { field: string; message: string } | null {
  const email = text(input.email).toLowerCase();
  if (email && state.users.some(user => String(user.email || '').toLowerCase() === email)) {
    return { field: 'email', message: 'An account with this email already exists.' };
  }
  const identifier = text(input.identifier).replace(/\s+/g, '');
  const type = accountTypeOption(input.type);
  if (identifier && type && state.users.some(user => user.role === type.role && String(user.identifier || '') === identifier)) {
    return { field: 'identifier', message: 'An account with this identifier already exists.' };
  }
  return null;
}

export interface PasswordValidation { valid: boolean; errors: Record<string, string> }

export function validatePassword(password: unknown, confirm: unknown): PasswordValidation {
  const errors: Record<string, string> = {};
  const value = String(password || '');
  if (value.length < 8) errors['password'] = 'Use at least 8 characters.';
  else if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) errors['password'] = 'Use at least one letter and one number.';
  if (password !== confirm) errors['confirm'] = 'The passwords do not match.';
  return { valid: Object.keys(errors).length === 0, errors };
}

export interface OtpChallenge { code: string; sentAt: number; attempts: number; locked: boolean }

export function createOtpChallenge(now: Date, random: () => number = Math.random): OtpChallenge {
  const code = String(Math.floor(100000 + random() * 900000));
  return { code, sentAt: now.getTime(), attempts: 0, locked: false };
}

export type OtpResult =
  | { ok: true }
  | { ok: false; reason: 'locked' | 'expired' | 'wrong'; message: string };

// Checks the code. Five wrong codes lock the challenge; a code is valid for ten minutes.
export function checkOtp(challenge: OtpChallenge, entered: unknown, now: Date): OtpResult {
  if (challenge.locked) return { ok: false, reason: 'locked', message: 'Too many wrong attempts. Request a new code.' };
  if (now.getTime() - challenge.sentAt > OTP_RULES.validMs) return { ok: false, reason: 'expired', message: 'This code has expired. Request a new one.' };
  if (String(entered || '').trim() === challenge.code) return { ok: true };
  challenge.attempts += 1;
  if (challenge.attempts >= OTP_RULES.maxAttempts) {
    challenge.locked = true;
    return { ok: false, reason: 'locked', message: 'Too many wrong attempts. Request a new code.' };
  }
  const left = OTP_RULES.maxAttempts - challenge.attempts;
  return { ok: false, reason: 'wrong', message: `The code is wrong. ${left} attempt${left === 1 ? '' : 's'} left.` };
}

export function canResendOtp(challenge: OtpChallenge, now: Date): boolean {
  return now.getTime() - challenge.sentAt >= OTP_RULES.resendMs;
}

// Registration creates an account in the state it must be in: companies and licences wait for verification.
export function registerAccount(state: AccountState, input: RegistrationInput, now: Date = new Date()): AccountUser {
  const check = validateAccountDetails(input);
  if (!check.valid) throw new Error(Object.values(check.errors)[0]);
  const conflict = findAccountConflict(state, input);
  if (conflict) throw new Error(conflict.message);
  const type = accountTypeOption(input.type)!;
  const identifier = text(input.identifier).replace(/\s+/g, '');
  const userId = nextSeqId('usr', state.users.map(user => user.id));
  const user: AccountUser = {
    id: userId,
    name: text(input.name),
    role: type.role,
    email: text(input.email),
    phone: text(input.phone).replace(/[\s-]/g, ''),
    language: input.language || 'English',
    identifier,
    emailVerified: true,
    twoFactorEnabled: type.value === 'owner' ? Boolean(input.twoFactor) : true,
    status: 'Active',
    createdAt: now.toISOString(),
  };
  if (type.value === 'owner') {
    const ownerIds = [...state.users.map(item => item.ownerId), ...state.vessels.map(item => item.ownerId)].filter(Boolean) as string[];
    user.ownerId = nextSeqId('own', ownerIds);
  }
  if (type.value === 'company') {
    const organization = {
      id: nextSeqId('org', state.organizations.map(item => item.id)),
      name: text(input.companyName),
      registrationNumber: identifier,
      legalOwnerId: userId,
      status: 'Pending verification',
    };
    state.organizations.push(organization);
    user.organizationId = organization.id;
    user.status = 'Pending verification';
  }
  if (type.value === 'professional') {
    user.licenceNumber = identifier;
    user.licenceStatus = 'Pending verification';
    state.notifications.push({ id: nextSeqId('not', state.notifications.map(item => item.id)), role: ROLE.ADMIN, title: 'Licence verification requested', body: `${user.name} submitted licence ${identifier}.`, read: false });
  }
  state.users.push(user);
  state.audit.push({ id: nextSeqId('aud', state.audit.map(item => item.id)), actorId: userId, action: 'REGISTER_ACCOUNT', entity: userId, reason: type.value, at: now.toISOString() });
  return user;
}

// Companies are verified by an officer; professional licences by an administrator (spec 2, 5.4).
export function pendingVerificationsFor(state: AccountState, role: string): AccountUser[] {
  if (role === ROLE.OFFICER) return state.users.filter(user => user.role === ROLE.COMPANY && user.status === 'Pending verification');
  if (role === ROLE.ADMIN) return state.users.filter(user => user.role === ROLE.PROFESSIONAL && user.licenceStatus === 'Pending verification');
  return [];
}

export interface VerificationDecision {
  decision: string;
  actorRole: string;
  actorId: string;
  reason?: string;
  now?: Date;
}

export function decideAccountVerification(state: AccountState, userId: string, { decision, actorRole, actorId, reason = '', now = new Date() }: VerificationDecision): AccountUser {
  const user = state.users.find(item => item.id === userId);
  if (!user) throw new Error('Account not found.');
  if (!['approve', 'reject'].includes(decision)) throw new Error('Choose approve or reject.');
  if (decision === 'reject' && !String(reason).trim()) throw new Error('A written reason is required to reject a verification.');
  if (user.role === ROLE.COMPANY) {
    if (actorRole !== ROLE.OFFICER) throw new Error('Only an officer verifies company registrations.');
    const organization = state.organizations.find(item => item.id === user.organizationId);
    if (!organization) throw new Error('This company has no organization record.');
    const target = decision === 'approve' ? 'Active' : 'Rejected';
    assertMachineTransition(organization.status, target, ORGANIZATION_TRANSITIONS, 'company verification');
    organization.status = target;
    user.status = target;
  } else if (user.role === ROLE.PROFESSIONAL) {
    if (actorRole !== ROLE.ADMIN) throw new Error('Only an administrator verifies maritime licences.');
    if (user.licenceStatus !== 'Pending verification') throw new Error('This licence is not waiting for verification.');
    user.licenceStatus = decision === 'approve' ? 'Verified' : 'Rejected';
  } else {
    throw new Error('Only company and professional accounts need verification.');
  }
  state.audit.push({ id: nextSeqId('aud', state.audit.map(item => item.id)), actorId, action: 'VERIFY_ACCOUNT', entity: userId, reason: decision === 'reject' ? String(reason).trim() : decision, at: now.toISOString() });
  return user;
}
