import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { DialogService } from '../../core/ui/dialog.service';
import { Role } from '../../core/auth/role';
import { PERMISSION, RoleId } from '../../core/domain/domain';
import { visibleVessels, userFor } from '../../core/domain/visibility';
import { listInvitations, revokeInvitation, inviteAgent } from '../../core/domain/invitations';
import { updateAgentAccess } from '../../core/domain/dialog-actions';
import { ToastService } from '../../core/ui/toast.service';
import { canAct, actorOf } from '../../core/domain/session';
import { badgeType, formatDate, linkTo } from '../../core/format';
import { escapeHtml } from '../../core/markup';

// Ported from agentsPage() and invitationsCard() in assets/app.js: the authorised agents of the account, and the invitations
// it sent. Inviting an agent and changing a vessel link are dialogs that are not connected yet.
@Component({
  selector: 'app-agents',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" path="agents">
      <div class="page-head"><div><p class="eyebrow">Authority delegation</p><h1>Authorised agents</h1><p>An agent can prepare and submit applications for the vessels you link to them. Agents cannot pay invoices, change ownership, or register a new vessel. Removing a link takes effect immediately.</p></div>
        <div class="page-actions">@if (vessels().length && canInvite()) { <button class="btn btn-primary" type="button" data-action="invite-agent" (click)="invite()">Invite agent</button> }</div>
      </div>
      <section class="card">
        <div class="card-head"><h2>Invitations</h2><span class="meta">Links expire after 7 days</span></div>
        @if (invitations().length) {
          <div class="table-wrap"><table>
            <thead><tr><th>Invitee</th><th>Kind</th><th>Status</th><th>Expires</th><th>Actions</th></tr></thead>
            <tbody>
              @for (item of invitations(); track item.id) {
                <tr>
                  <td><strong>{{ item.name }}</strong><br><span class="meta">{{ item.email }}</span></td>
                  <td>{{ item.kind === 'agent' ? 'Authorised agent' : 'Team · ' + item.access }}</td>
                  <td><span class="badge badge-{{ tone(item.status) }}">{{ item.status }}</span></td>
                  <td>{{ item.expiresAt.slice(0, 10) }}</td>
                  <td>@if (item.status === 'Pending' || item.status === 'Accepted') { <button class="btn btn-secondary btn-sm" type="button" data-action="revoke-invitation" [attr.data-id]="item.id" (click)="revoke(item.id)">Revoke</button> }@if (item.status === 'Pending') { <a class="btn btn-secondary btn-sm" [href]="'#/public/invite/' + item.id">Open link</a> }</td>
                </tr>
              }
            </tbody>
          </table></div>
        } @else {
          <p class="muted">No invitations yet.</p>
        }
      </section>
      <section class="card">
        @if (agents().length) {
          <div class="table-wrap"><table>
            <thead><tr><th>Agent</th><th>Email</th><th>Linked vessels</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              @for (agent of agents(); track agent.id) {
                <tr>
                  <td><strong>{{ agent.name }}</strong></td>
                  <td>{{ agent.email }}</td>
                  <td>@if (linkedNames(agent.id); as names) { {{ names }} } @else { <span class="muted">None</span> }</td>
                  <td><span class="badge badge-{{ tone(statusOf(agent)) }}">{{ statusOf(agent) }}</span></td>
                  <td><div class="row-actions"><button class="btn btn-secondary btn-sm" type="button" data-action="edit-agent" [attr.data-id]="agent.id" (click)="editAccess(agent.id)">Vessel access</button><button class="btn btn-danger btn-sm" type="button" data-action="revoke-agent" [attr.data-id]="agent.id" (click)="removeAgent(agent.id)">Remove agent</button></div></td>
                </tr>
              }
            </tbody>
          </table></div>
        } @else {
          <div class="empty-state"><h3>No authorised agents</h3><p>Invite an agent by email and choose which vessels they can work on.</p></div>
        }
      </section>
    </app-app-shell>
  `,
})
export class AgentsComponent {
  private readonly state = inject(StateService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  readonly role = input.required<Role>();
  protected readonly tone = badgeType;

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly vessels = computed(() => visibleVessels(this.snapshot() as never, this.role() as RoleId) as unknown as { id: string; name: string; registration: string; agentIds?: string[] }[]);
  protected readonly canInvite = computed(() => canAct(this.snapshot() as never, PERMISSION.INVITE_AGENT));
  protected readonly invitations = computed(() => listInvitations(this.snapshot() as never, actorOf(this.snapshot() as never) as never));

  // The agents linked to the account's vessels, or invited by the account (as the source chooses them).
  protected readonly agents = computed(() => {
    const snap = this.snapshot();
    const current = userFor(snap as never, this.role() as RoleId);
    const ids = new Set(this.vessels().map(item => item.id));
    const vessels = snap['vessels'] as { id: string; agentIds?: string[] }[];
    return (snap['users'] as { id: string; name: string; email: string; role: string; revoked?: boolean; inviteStatus?: string; invitedBy?: string }[]).filter(user =>
      (user.role === 'agent' && vessels.some(vessel => ids.has(vessel.id) && (vessel.agentIds ?? []).includes(user.id))) ||
      (user.role === 'agent' && user.invitedBy === current?.id));
  });

  protected linkedNames(agentId: string): string {
    return this.vessels().filter(vessel => (vessel.agentIds ?? []).includes(agentId)).map(vessel => escapeHtml(vessel.name)).join(', ');
  }

  protected statusOf(agent: { revoked?: boolean; inviteStatus?: string }): string {
    return agent.revoked ? 'Revoked' : agent.inviteStatus === 'Pending' ? 'Invitation pending' : 'Active';
  }

  // Invite an agent by email and link it to the vessels chosen. The invitation link is then shown, as the source does.
  protected invite(): void {
    const vessels = this.vessels();
    this.dialog.open({
      formType: 'invite-agent', title: 'Invite authorised agent',
      description: 'The agent signs in with this email to accept. They see only the vessels you select.',
      fields: [
        { kind: 'text', name: 'name', label: 'Full name', required: true },
        { kind: 'email', name: 'email', label: 'Email address', required: true },
        { kind: 'checkboxes', name: 'vessel', label: 'Vessels this agent can work on', choices: vessels.map(item => ({ value: item.id, label: `${item.name} · ${item.registration}`, checked: false })) },
      ],
      actionLabel: 'Send invitation',
      submit: data => {
        const selected = data['vessel'] ? data['vessel'].split(',') : [];
        let created: { id: string; email: string; expiresAt: string } | null = null;
        try {
          this.state.repository.update(next => {
            created = inviteAgent(next as never, { email: data['email'], name: data['name'], vesselIds: selected }, actorOf(next as never) as never, new Date()) as never;
          });
        } catch (error) {
          this.toast.show((error as Error).message);
          return false;
        }
        // The source does not redraw the invitations list after an invitation; the link is shown over the same page.
        const invitation = created as { id: string; email: string; expiresAt: string } | null;
        if (invitation) this.showInvitationLink(invitation, 'Agent invitation created');
        return true;
      },
    });
  }

  private showInvitationLink(invitation: { id: string; email: string; expiresAt: string }, title: string): void {
    const url = `${location.origin}${location.pathname}#/public/invite/${invitation.id}`;
    this.dialog.open({
      formType: 'close-preview', title,
      description: 'No email is sent in this prototype. Share the link with the invitee. It expires in 7 days.',
      fields: [],
      details: [{ text: 'Invitation link:' }, { text: url, mono: true }, { text: `Invitee: ${invitation.email} · expires ${invitation.expiresAt.slice(0, 10)}` }],
      actionLabel: 'Done',
      submit: () => true,
    });
  }

  // Vessel access: which of the account's vessels this agent can work on.
  protected editAccess(agentId: string): void {
    const agent = (this.snapshot()['users'] as { id: string; name: string; email: string }[]).find(item => item.id === agentId);
    const linked = new Set(this.vessels().filter(item => (item.agentIds ?? []).includes(agentId)).map(item => item.id));
    const owned = new Set(this.vessels().map(item => item.id));
    this.dialog.open({
      formType: 'agent-access', title: 'Vessel access',
      description: `${agent?.name ?? ''} · ${agent?.email ?? ''}`,
      fields: [{ kind: 'checkboxes', name: 'vessel', label: 'Vessels this agent can work on', choices: this.vessels().map(item => ({ value: item.id, label: `${item.name} · ${item.registration}`, checked: linked.has(item.id) })) }],
      actionLabel: 'Save access',
      submit: data => this.state.mutate('Agent vessel access updated.', next => {
        const selected = data['vessel'] ? data['vessel'].split(',') : [];
        updateAgentAccess(next as never, agentId, selected, actorOf(next as never) as never, owned, new Date());
      }),
    });
  }

  // Remove agent: ends the access of the invitation that linked the agent. An agent without an invitation cannot be removed here.
  protected removeAgent(agentId: string): void {
    const linked = (this.snapshot()['invitations'] as { id: string; acceptedBy?: string; status: string }[] | undefined)?.find(item => item.acceptedBy === agentId && item.status === 'Accepted');
    if (!linked) {
      this.toast.show("This agent has no invitation record. Revoke it from the agent's vessels.");
      return;
    }
    this.revoke(linked.id, 'Revoke agent', 'Access to every linked vessel ends immediately. The reason is written to the audit log.');
  }

  protected revoke(invitationId: string, title = 'Revoke access', description = 'Access ends immediately. The reason is written to the audit log.'): void {
    this.dialog.open({
      formType: 'revoke-invitation', title, description,
      fields: [{ kind: 'textarea', name: 'reason', label: 'Reason', required: true, minlength: 8 }],
      actionLabel: 'Revoke access',
      submit: data => this.state.mutate('Access revoked. It ended immediately.', next => {
        revokeInvitation(next as never, invitationId, { reason: data['reason'] }, actorOf(next as never) as never, new Date());
      }),
    });
  }
}
