// Ported from tests/domain.test.mjs (permissions, state machines, inspection cancellation).
import { describe, it, expect } from 'vitest';
import {
  ROLE, PERMISSION, ACCOUNT_ROLES, SELF_REGISTRATION_ROLES, hasPermission, assertPermission,
  actorCan, assertActorPermission, canTransition, INSPECTION_TRANSITIONS, INSPECTION_STATES,
  CERTIFICATE_TRANSITIONS, VESSEL_TRANSITIONS, canCancelInspection,
} from './domain';

describe('accounts and permissions', () => {
  it('seven account types exist and only three self-register', () => {
    expect(ACCOUNT_ROLES.length).toBe(7);
    expect([...SELF_REGISTRATION_ROLES].sort()).toEqual(['company', 'owner', 'professional']);
    for (const staff of [ROLE.OFFICER, ROLE.MANAGER, ROLE.ADMIN]) expect(SELF_REGISTRATION_ROLES).not.toContain(staff);
  });

  it('officer cannot decide, issue, waive, invoice, pay or configure; can recommend', () => {
    for (const p of [PERMISSION.FINAL_DECISION, PERMISSION.ISSUE_CERTIFICATE, PERMISSION.WAIVE_FEE, PERMISSION.CREATE_INVOICE, PERMISSION.PAY, PERMISSION.CONFIGURE])
      expect(hasPermission('officer', p), p).toBe(false);
    expect(hasPermission('officer', PERMISSION.RECOMMEND)).toBe(true);
  });

  it('manager decides and issues but cannot configure or read audit', () => {
    expect(hasPermission('manager', PERMISSION.FINAL_DECISION)).toBe(true);
    expect(hasPermission('manager', PERMISSION.ISSUE_CERTIFICATE)).toBe(true);
    expect(hasPermission('manager', PERMISSION.CONFIGURE)).toBe(false);
    expect(hasPermission('manager', PERMISSION.AUDIT)).toBe(false);
  });

  it('admin configures and reads audit but never decides or issues', () => {
    expect(hasPermission('admin', PERMISSION.CONFIGURE)).toBe(true);
    expect(hasPermission('admin', PERMISSION.AUDIT)).toBe(true);
    for (const p of [PERMISSION.FINAL_DECISION, PERMISSION.ISSUE_CERTIFICATE, PERMISSION.WAIVE_FEE, PERMISSION.REVIEW])
      expect(hasPermission('admin', p), p).toBe(false);
  });

  it('agent can submit but cannot pay, invite or manage team', () => {
    expect(hasPermission('agent', PERMISSION.SUBMIT)).toBe(true);
    for (const p of [PERMISSION.PAY, PERMISSION.INVITE_AGENT, PERMISSION.TEAM_MANAGE])
      expect(hasPermission('agent', p), p).toBe(false);
  });

  it('owner and company can invite agents; only company manages team', () => {
    expect(hasPermission('owner', PERMISSION.INVITE_AGENT)).toBe(true);
    expect(hasPermission('company', PERMISSION.TEAM_MANAGE)).toBe(true);
    expect(hasPermission('owner', PERMISSION.TEAM_MANAGE)).toBe(false);
  });

  it('assertPermission throws for a denied action', () => {
    expect(() => assertPermission('officer', PERMISSION.WAIVE_FEE)).toThrow(/cannot perform/);
    expect(() => assertPermission('manager', PERMISSION.WAIVE_FEE)).not.toThrow();
  });

  it('a Fleet manager submits and views but cannot pay, invite or manage the team', () => {
    const fleet = { role: ROLE.COMPANY, teamAccess: 'Fleet manager' as const };
    expect(actorCan(fleet, PERMISSION.SUBMIT)).toBe(true);
    expect(actorCan(fleet, PERMISSION.PAY)).toBe(false);
    expect(actorCan(fleet, PERMISSION.INVITE_AGENT)).toBe(false);
    expect(actorCan(fleet, PERMISSION.TEAM_MANAGE)).toBe(false);
  });

  it('a Viewer can only view', () => {
    const viewer = { role: ROLE.COMPANY, teamAccess: 'Viewer' as const };
    expect(actorCan(viewer, PERMISSION.ORG_RECORDS)).toBe(true);
    for (const p of [PERMISSION.SUBMIT, PERMISSION.PAY, PERMISSION.INVITE_AGENT, PERMISSION.TEAM_MANAGE])
      expect(actorCan(viewer, p), p).toBe(false);
  });

  it('a refused team action names the access level', () => {
    expect(() => assertActorPermission({ role: ROLE.COMPANY, teamAccess: 'Viewer' }, PERMISSION.SUBMIT))
      .toThrow('Team access "Viewer" cannot perform this action.');
  });
});

describe('state machines', () => {
  it('inspection: conditional must be corrected before it can pass; failed is final', () => {
    expect(canTransition('Conditional', 'Passed', INSPECTION_TRANSITIONS)).toBe(false);
    expect(canTransition('Conditional', 'Corrected', INSPECTION_TRANSITIONS)).toBe(true);
    expect(canTransition('Corrected', 'Passed', INSPECTION_TRANSITIONS)).toBe(true);
    expect(INSPECTION_TRANSITIONS['Failed']).toEqual([]);
  });

  it('inspection cancellation needs 24 hours notice', () => {
    const scheduled = { status: INSPECTION_STATES.SCHEDULED, scheduledAt: '2026-12-08T09:00:00.000Z' };
    expect(canCancelInspection(scheduled, new Date('2026-12-07T10:00:00Z'))).toBe(false); // 23 hours before
    expect(canCancelInspection(scheduled, new Date('2026-12-06T08:00:00Z'))).toBe(true); // 48 hours before
    expect(canCancelInspection({ status: 'Passed', scheduledAt: scheduled.scheduledAt }, new Date('2026-11-01T00:00:00Z'))).toBe(false);
  });

  it('certificate: expired is final; suspended can be reinstated; revoked is final', () => {
    expect(canTransition('Expired', 'Valid', CERTIFICATE_TRANSITIONS)).toBe(false);
    expect(canTransition('Suspended', 'Valid', CERTIFICATE_TRANSITIONS)).toBe(true);
    expect(CERTIFICATE_TRANSITIONS['Revoked']).toEqual([]);
  });

  it('vessel: cannot go back to pending; can renew from expired', () => {
    expect(canTransition('Active', 'Pending registration', VESSEL_TRANSITIONS)).toBe(false);
    expect(canTransition('Pending registration', 'Active', VESSEL_TRANSITIONS)).toBe(true);
    expect(canTransition('Expired', 'Active', VESSEL_TRANSITIONS)).toBe(true);
  });
});
