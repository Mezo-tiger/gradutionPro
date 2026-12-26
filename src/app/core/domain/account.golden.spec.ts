// Golden tests for account registration, one-time codes, password rules, verification decisions and vessel claims:
// replays gen/generate10.mjs and compares every step result, error and the final state with the vanilla source.
import { describe, it, expect } from 'vitest';
import golden from './golden-account.json';
import { SEED } from './seed.data';
import * as A from './account';
import * as C from './claims';

type Step = [string, unknown[]];
type Log = { fn: string; ok: boolean; result?: unknown; error?: string }[];
const g = golden as unknown as {
  acct: { log: Log; state: unknown };
  claims: { log: Log; state: unknown };
  otp: { log: Log };
  pure: { options: unknown; otp: unknown; claimStatus: unknown; claimTransitions: unknown; orgTransitions: unknown; claimPendingSeed: [string, boolean][] };
};

// Same steps as gen/generate10.mjs. Keep them identical.
const acct: Step[] = [
  ['registerAccount', [{ type: 'owner', name: 'Layla Hassan', email: 'layla@example.test', phone: '01012345678', identifier: '29801011234567', twoFactor: true, language: 'Arabic' }, '@date:2026-12-05T09:00:00Z']],
  ['registerAccount', [{ type: 'company', companyName: 'Nile Marine', identifier: 'CR-44821', name: 'Omar', email: 'omar@nilemarine.example.test', phone: '01112345678' }, '@date:2026-12-05T09:00:00Z']],
  ['registerAccount', [{ type: 'professional', name: 'Capt. Reem', identifier: 'LIC-7781', email: 'reem@example.test', phone: '01212345678' }, '@date:2026-12-05T09:00:00Z']],
  ['registerAccount', [{ type: 'owner', name: 'Dup', email: 'layla@example.test', phone: '01012345678', identifier: '29801011234568' }, '@date:2026-12-05T09:00:00Z']],
  ['registerAccount', [{ type: 'owner', name: 'Dup2', email: 'dup2@example.test', phone: '01012345678', identifier: '29801011234567' }, '@date:2026-12-05T09:00:00Z']],
  ['registerAccount', [{ type: 'owner', name: '', email: 'x@example.test', phone: '01012345678', identifier: '29801011234999' }, '@date:2026-12-05T09:00:00Z']],
  ['registerAccount', [{ type: 'owner', name: 'Short ID', email: 'y@example.test', phone: '01012345678', identifier: '123' }, '@date:2026-12-05T09:00:00Z']],
  ['registerAccount', [{ type: 'company', companyName: 'Short Reg', name: 'Z', email: 'z@example.test', phone: '01012345678', identifier: 'AB' }, '@date:2026-12-05T09:00:00Z']],
  ['registerAccount', [{ type: 'professional', name: 'Bad Lic', email: 'w@example.test', phone: '99999999', identifier: 'LIC-1' }, '@date:2026-12-05T09:00:00Z']],
  ['registerAccount', [{ type: 'nope', name: 'x', email: 'v@example.test', phone: '01012345678', identifier: '1' }, '@date:2026-12-05T09:00:00Z']],
  ['pendingVerificationsFor', ['officer']],
  ['pendingVerificationsFor', ['admin']],
  ['decideAccountVerification', ['usr-002', { decision: 'maybe', actorRole: 'officer', actorId: 'usr-officer', now: '@date:2026-12-05T09:00:00Z' }]],
  ['decideAccountVerification', ['usr-003', { decision: 'approve', actorRole: 'officer', actorId: 'usr-officer', now: '@date:2026-12-05T09:00:00Z' }]],
  ['decideAccountVerification', ['usr-001', { decision: 'approve', actorRole: 'officer', actorId: 'usr-officer', now: '@date:2026-12-05T09:00:00Z' }]],
  ['decideAccountVerification', ['nobody', { decision: 'approve', actorRole: 'officer', actorId: 'usr-officer', now: '@date:2026-12-05T09:00:00Z' }]],
  ['decideAccountVerification', ['usr-002', { decision: 'approve', actorRole: 'officer', actorId: 'usr-officer', now: '@date:2026-12-05T09:00:00Z' }]],
  ['decideAccountVerification', ['usr-002', { decision: 'approve', actorRole: 'admin', actorId: 'usr-admin', now: '@date:2026-12-05T09:00:00Z' }]],
  ['decideAccountVerification', ['usr-003', { decision: 'reject', actorRole: 'admin', actorId: 'usr-admin', reason: '', now: '@date:2026-12-05T09:00:00Z' }]],
  ['decideAccountVerification', ['usr-003', { decision: 'approve', actorRole: 'admin', actorId: 'usr-admin', now: '@date:2026-12-05T09:00:00Z' }]],
  ['pendingVerificationsFor', ['officer']],
];
const claimSteps: Step[] = [
  ['submitClaim', [{ identifiers: { imo: 'IMO 0000000' }, basis: 'A basis that is long enough', claimant: { ownerId: 'own-002' } }]],
  ['submitClaim', [{ identifiers: { imo: 'IMO 9384721' }, basis: 'short', claimant: { ownerId: 'own-002' } }]],
  ['submitClaim', [{ identifiers: { imo: 'IMO 9384721' }, basis: 'I am the owner by sale', claimant: { ownerId: 'own-001' } }]],
  ['submitClaim', [{ identifiers: { imo: 'IMO 9384721' }, basis: 'I bought this vessel in 2024', claimant: { ownerId: 'own-002' } }]],
  ['submitClaim', [{ identifiers: { imo: 'IMO 9384721' }, basis: 'A second claim on the same vessel', claimant: { ownerId: 'own-003' } }]],
  ['decideClaim', ['ves-001', { decision: 'reject', reason: '', actorId: 'usr-officer' }]],
  ['decideClaim', ['ves-999', { decision: 'approve', actorId: 'usr-officer' }]],
  ['decideClaim', ['ves-001', { decision: 'approve', actorId: 'usr-officer' }]],
  ['decideClaim', ['ves-001', { decision: 'approve', actorId: 'usr-officer' }]],
];
const otpSteps: Step[] = [
  ['createOtpChallenge', ['@date:2026-12-05T09:00:00Z', 0.5]],
  ['checkOtp', ['$ch', '000000', '@date:2026-12-05T09:01:00Z']],
  ['checkOtp', ['$ch', '000001', '@date:2026-12-05T09:02:00Z']],
  ['checkOtp', ['$ch', '000002', '@date:2026-12-05T09:03:00Z']],
  ['checkOtp', ['$ch', '000003', '@date:2026-12-05T09:04:00Z']],
  ['checkOtp', ['$ch', '000004', '@date:2026-12-05T09:05:00Z']],
  ['checkOtp', ['$ch', '550000', '@date:2026-12-05T09:06:00Z']],
  ['createOtpChallenge', ['@date:2026-12-05T09:00:00Z', 0.5]],
  ['checkOtp', ['$ch', '550000', '@date:2026-12-05T09:11:00Z']],
  ['createOtpChallenge', ['@date:2026-12-05T09:00:00Z', 0.5]],
  ['canResendOtp', ['$ch', '@date:2026-12-05T09:00:44Z']],
  ['canResendOtp', ['$ch', '@date:2026-12-05T09:00:45Z']],
  ['checkOtp', ['$ch', '550000', '@date:2026-12-05T09:00:30Z']],
  ['validatePassword', ['abcdefgh', 'abcdefgh']],
  ['validatePassword', ['short1', 'short1']],
  ['validatePassword', ['letters only', 'letters only']],
  ['validatePassword', ['12345678', '12345678']],
  ['validatePassword', ['abcdefg1', 'abcdefg2']],
  ['accountTypeOption', ['company']],
  ['accountTypeOption', ['nope']],
];

function prep(v: unknown, ctx: { challenge: A.OtpChallenge | null }): unknown {
  if (typeof v === 'string' && v.startsWith('@date:')) return new Date(v.slice(6));
  if (v === '$ch') return ctx.challenge;
  if (v && typeof v === 'object' && !Array.isArray(v) && typeof (v as { now?: unknown }).now === 'string' && ((v as { now: string }).now).startsWith('@date:')) {
    return { ...(v as object), now: new Date((v as { now: string }).now.slice(6)) };
  }
  return v;
}

function run(steps: Step[], state: unknown) {
  const ctx: { challenge: A.OtpChallenge | null } = { challenge: null };
  const log: Log = [];
  for (const [fn, args] of steps) {
    const r = args.map(a => prep(a, ctx));
    try {
      let result: unknown;
      switch (fn) {
        case 'createOtpChallenge': result = A.createOtpChallenge(r[0] as Date, () => r[1] as number); ctx.challenge = result as A.OtpChallenge; break;
        case 'registerAccount': result = A.registerAccount(state as never, r[0] as never, r[1] as Date); break;
        case 'pendingVerificationsFor': result = A.pendingVerificationsFor(state as never, r[0] as string); break;
        case 'decideAccountVerification': result = A.decideAccountVerification(state as never, r[0] as string, r[1] as never); break;
        case 'submitClaim': result = C.submitClaim(state as never, r[0] as never); break;
        case 'decideClaim': result = C.decideClaim(state as never, r[0] as string, r[1] as never); break;
        case 'checkOtp': result = A.checkOtp(r[0] as A.OtpChallenge, r[1], r[2] as Date); break;
        case 'canResendOtp': result = A.canResendOtp(r[0] as A.OtpChallenge, r[1] as Date); break;
        case 'validatePassword': result = A.validatePassword(r[0], r[1]); break;
        case 'accountTypeOption': result = A.accountTypeOption(r[0]); break;
        default: throw new Error('unknown ' + fn);
      }
      log.push({ fn, ok: true, result: structuredClone(result ?? null) });
    } catch (e) {
      log.push({ fn, ok: false, error: (e as Error).message });
    }
  }
  return log;
}

function expectLog(got: Log, want: Log, name: string) {
  expect(got.length, name).toBe(want.length);
  got.forEach((entry, i) => {
    const w = want[i];
    expect(entry.ok, `${name} ${i} ${entry.fn} ok`).toBe(w.ok);
    if (w.ok) expect(entry.result, `${name} ${i} ${entry.fn} result`).toEqual(w.result);
    else expect(entry.error, `${name} ${i} ${entry.fn} error`).toBe(w.error);
  });
}

describe('account registration and verification match the vanilla source', () => {
  it('every registration, conflict, verification decision and pending list gives the same result', () => {
    const state = structuredClone(SEED);
    const log = run(acct, state);
    expectLog(log, g.acct.log, 'accounts');
    expect(state).toEqual(g.acct.state);
  });
});

describe('ownership claims match the vanilla source', () => {
  it('every submission and decision gives the same result, and the vessel ownership changes the same way', () => {
    const state = structuredClone(SEED);
    const log = run(claimSteps, state);
    expectLog(log, g.claims.log, 'claims');
    expect(state).toEqual(g.claims.state);
  });
});

describe('one-time codes and password rules match the vanilla source', () => {
  it('lock after five wrong codes, expiry after ten minutes, resend after 45 seconds, and the password rules', () => {
    const log = run(otpSteps, structuredClone(SEED));
    expectLog(log, g.otp.log, 'otp');
  });
});

describe('constants match the vanilla source', () => {
  it('account types, code rules, claim and organisation transitions, and claim state of the seed vessels', () => {
    expect([...A.ACCOUNT_TYPE_OPTIONS]).toEqual(g.pure.options);
    expect({ ...A.OTP_RULES }).toEqual(g.pure.otp);
    expect({ ...C.CLAIM_STATUS }).toEqual(g.pure.claimStatus);
    expect({ ...C.CLAIM_TRANSITIONS }).toEqual(g.pure.claimTransitions);
    expect({ ...C.ORGANIZATION_TRANSITIONS }).toEqual(g.pure.orgTransitions);
    expect(SEED.vessels.map(v => [v.id, C.isClaimPendingVessel(v as never)])).toEqual(g.pure.claimPendingSeed);
  });
});
