// Ported from assets/invitations.js: invitations for authorised agents and company team members (spec 3, 5, 6.12).
// Prototype: no email is sent. Expired invitations are closed by a sweep, so a stale link cannot be accepted.
import { ROLE, PERMISSION, actorCan } from './domain';
import type { RoleId, TeamAccess } from './domain';
import { nextSeqId } from './ids';

export const INVITE_DAYS = 7;
export const TEAM_ACCESS: readonly TeamAccess[] = ['Fleet manager', 'Viewer'];
const CONSUMER_OR_PERSONAL = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com'];

export interface InvitationUser {
  id: string;
  name: string;
  role: RoleId;
  email: string;
  status?: string;
  ownerId?: string | null;
  organizationId?: string | null;
  teamAccess?: TeamAccess | null;
  invitedBy?: string;
  createdAt?: string;
  revoked?: boolean;
}

export interface InvitationVessel {
  id: string;
  ownerId: string | null;
  organizationId: string | null;
  agentIds?: string[];
}

export interface Invitation {
  id: string;
  kind: 'agent' | 'team';
  email: string;
  name: string;
  status: 'Pending' | 'Accepted' | 'Revoked' | 'Expired';
  vesselIds?: string[];
  access?: TeamAccess;
  organizationId: string | null;
  ownerId?: string | null;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  acceptedBy?: string;
  acceptedAt?: string;
  revokedAt?: string;
}

export interface TeamRecord {
  id: string;
  organizationId: string | null;
  userId: string;
  name: string;
  email: string;
  access: TeamAccess;
  status: string;
}

export interface InvitationState {
  users: InvitationUser[];
  vessels: InvitationVessel[];
  audit: { id: string; actorId: string; action: string; entity: string; reason: string; at: string }[];
  invitations?: Invitation[];
  team?: TeamRecord[];
}

export interface InvitationActor {
  id: string;
  role: RoleId;
  ownerId?: string | null;
  organizationId?: string | null;
  teamAccess?: TeamAccess | null;
}

function audit(state: InvitationState, actorId: string, action: string, entity: string, reason = '', at: Date = new Date()) {
  state.audit.push({ id: nextSeqId('aud', state.audit.map(item => item.id)), actorId, action, entity, reason, at: at.toISOString() });
}

function invitationsOf(state: InvitationState): Invitation[] {
  state.invitations = state.invitations ?? [];
  return state.invitations;
}

// Expired invitations are closed by a sweep, so a stale link cannot be accepted.
export function sweepInvitations(state: InvitationState, now: Date = new Date()): void {
  invitationsOf(state).forEach(item => {
    if (item.status === 'Pending' && new Date(item.expiresAt).getTime() <= now.getTime()) item.status = 'Expired';
  });
}

function validEmail(email: unknown): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email ?? '').trim());
}

// Agent: the owner or company links the agent to vessels it actually owns or represents.
export function inviteAgent(
  state: InvitationState,
  { email, name, vesselIds }: { email?: string; name?: string; vesselIds?: string[] },
  actor: InvitationActor,
  now: Date = new Date(),
): Invitation {
  if (!actorCan(actor as never, PERMISSION.INVITE_AGENT)) throw new Error('Your role cannot invite authorised agents.');
  const cleanEmail = String(email ?? '').trim();
  if (!validEmail(cleanEmail)) throw new Error('Enter a valid email address.');
  if (!String(name ?? '').trim()) throw new Error("Enter the agent's name.");
  const chosen = [...new Set(vesselIds ?? [])];
  if (!chosen.length) throw new Error('Link the agent to at least one vessel.');
  const mine = state.vessels.filter(vessel => actor.role === ROLE.COMPANY
    ? vessel.organizationId === actor.organizationId
    : vessel.ownerId === actor.ownerId);
  const notMine = chosen.filter(id => !mine.some(vessel => vessel.id === id));
  if (notMine.length) throw new Error('You can only link vessels you own or represent.');
  const existing = state.users.find(user => user.email.toLowerCase() === cleanEmail.toLowerCase());
  if (existing && existing.role !== ROLE.AGENT) throw new Error('This email already belongs to another account type.');
  if (invitationsOf(state).some(item => item.kind === 'agent' && item.status === 'Pending' && item.email.toLowerCase() === cleanEmail.toLowerCase())) {
    throw new Error('An invitation is already pending for this email.');
  }
  const invitation: Invitation = {
    id: nextSeqId('INV', invitationsOf(state).map(item => item.id)), kind: 'agent', email: cleanEmail, name: String(name).trim(),
    vesselIds: chosen, organizationId: actor.organizationId || null, ownerId: actor.ownerId || null,
    createdBy: actor.id, createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + INVITE_DAYS * 86400000).toISOString(), status: 'Pending',
  };
  invitationsOf(state).push(invitation);
  audit(state, actor.id, 'INVITE_AGENT', invitation.id, `${cleanEmail} → ${chosen.join(', ')}`, now);
  return invitation;
}

// Team: only the company's legal owner manages the team (spec 6.12). Access is Fleet manager or Viewer.
export function inviteTeamMember(
  state: InvitationState,
  { email, name, access }: { email?: string; name?: string; access?: string },
  actor: InvitationActor,
  now: Date = new Date(),
): Invitation {
  if (!actorCan(actor as never, PERMISSION.TEAM_MANAGE)) throw new Error('Only the company account manages the team.');
  const cleanEmail = String(email ?? '').trim();
  if (!validEmail(cleanEmail)) throw new Error('Enter a valid email address.');
  if (CONSUMER_OR_PERSONAL.includes(cleanEmail.split('@')[1].toLowerCase())) throw new Error('Team members need a company email address.');
  if (!String(name ?? '').trim()) throw new Error("Enter the team member's name.");
  if (!(TEAM_ACCESS as readonly string[]).includes(access ?? '')) throw new Error('Choose Fleet manager or Viewer.');
  if (state.users.some(user => user.email.toLowerCase() === cleanEmail.toLowerCase())) throw new Error('This email already has an account.');
  if (invitationsOf(state).some(item => item.kind === 'team' && item.status === 'Pending' && item.email.toLowerCase() === cleanEmail.toLowerCase())) {
    throw new Error('An invitation is already pending for this email.');
  }
  const invitation: Invitation = {
    id: nextSeqId('INV', invitationsOf(state).map(item => item.id)), kind: 'team', email: cleanEmail, name: String(name).trim(),
    access: access as TeamAccess, organizationId: actor.organizationId ?? null, createdBy: actor.id, createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + INVITE_DAYS * 86400000).toISOString(), status: 'Pending',
  };
  invitationsOf(state).push(invitation);
  audit(state, actor.id, 'INVITE_TEAM_MEMBER', invitation.id, `${cleanEmail} as ${access}`, now);
  return invitation;
}

// Accepting: the invitation must be pending and inside its 7 days.
export function acceptInvitation(state: InvitationState, invitationId: string, { name }: { name?: string }, now: Date = new Date()): Invitation {
  sweepInvitations(state, now);
  const invitation = invitationsOf(state).find(item => item.id === invitationId);
  if (!invitation) throw new Error('This invitation does not exist.');
  if (invitation.status === 'Expired') throw new Error('This invitation has expired. Ask for a new one.');
  if (invitation.status !== 'Pending') throw new Error(`This invitation is ${invitation.status.toLowerCase()}.`);
  const displayName = String(name || invitation.name).trim();
  if (invitation.kind === 'agent') {
    let agent = state.users.find(user => user.email.toLowerCase() === invitation.email.toLowerCase());
    if (!agent) {
      agent = { id: nextSeqId('usr', state.users.map(item => item.id)), name: displayName, role: ROLE.AGENT, email: invitation.email, status: 'Active', invitedBy: invitation.createdBy, createdAt: now.toISOString() };
      state.users.push(agent);
    }
    agent.revoked = false;
    state.vessels.forEach(vessel => {
      if ((invitation.vesselIds ?? []).includes(vessel.id)) vessel.agentIds = [...new Set([...(vessel.agentIds ?? []), agent!.id])];
    });
    invitation.acceptedBy = agent.id;
  } else {
    // A team member gets a sign-in account that acts as a company account with their own access level.
    let member = state.users.find(user => user.email.toLowerCase() === invitation.email.toLowerCase());
    if (!member) {
      member = { id: nextSeqId('usr', state.users.map(item => item.id)), name: displayName, role: ROLE.COMPANY, email: invitation.email, organizationId: invitation.organizationId, teamAccess: invitation.access, status: 'Active', invitedBy: invitation.createdBy, createdAt: now.toISOString() };
      state.users.push(member);
    }
    member.teamAccess = invitation.access;
    member.organizationId = invitation.organizationId;
    state.team = state.team ?? [];
    state.team.push({ id: nextSeqId('team', state.team.map(item => item.id)), organizationId: invitation.organizationId, userId: member.id, name: displayName, email: invitation.email, access: invitation.access!, status: 'Active' });
    invitation.acceptedBy = member.id;
  }
  invitation.status = 'Accepted';
  invitation.acceptedAt = now.toISOString();
  audit(state, invitation.acceptedBy ?? invitation.createdBy, 'ACCEPT_INVITATION', invitation.id, invitation.kind, now);
  return invitation;
}

// Revoking a pending invitation, or removing an accepted agent. Access ends at once.
export function revokeInvitation(state: InvitationState, invitationId: string, { reason }: { reason?: string }, actor: InvitationActor, now: Date = new Date()): Invitation {
  if (!String(reason ?? '').trim()) throw new Error('Give a reason for revoking.');
  const invitation = invitationsOf(state).find(item => item.id === invitationId);
  if (!invitation) throw new Error('This invitation does not exist.');
  const isMine = invitation.createdBy === actor.id || (actor.role === ROLE.COMPANY && invitation.organizationId === actor.organizationId);
  if (!isMine) throw new Error("Only the inviter or the company's legal owner can revoke this.");
  if (invitation.status === 'Pending') {
    invitation.status = 'Revoked';
  } else if (invitation.status === 'Accepted' && invitation.kind === 'agent') {
    state.vessels.forEach(vessel => { vessel.agentIds = (vessel.agentIds ?? []).filter(id => id !== invitation.acceptedBy); });
    const agent = state.users.find(user => user.id === invitation.acceptedBy);
    if (agent) agent.revoked = true;
    invitation.status = 'Revoked';
  } else {
    throw new Error(`An invitation that is ${invitation.status.toLowerCase()} cannot be revoked.`);
  }
  invitation.revokedAt = now.toISOString();
  audit(state, actor.id, 'REVOKE_INVITATION', invitation.id, String(reason).trim(), now);
  return invitation;
}

// Lists the invitations the actor created, or those of the actor's company. Sweeps with the current clock.
export function listInvitations(state: InvitationState, actor: InvitationActor): Invitation[] {
  sweepInvitations(state);
  return invitationsOf(state).filter(item => item.createdBy === actor.id || (actor.role === ROLE.COMPANY && item.organizationId === actor.organizationId));
}
