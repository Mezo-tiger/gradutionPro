import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { DialogService } from '../../core/ui/dialog.service';
import { ToastService } from '../../core/ui/toast.service';
import { Role } from '../../core/auth/role';
import { PERMISSION } from '../../core/domain/domain';
import { userFor } from '../../core/domain/visibility';
import { listInvitations, revokeInvitation, inviteTeamMember } from '../../core/domain/invitations';
import { appAudit } from '../../core/domain/app-actions';
import { canAct, actorOf } from '../../core/domain/session';
import { badgeType, formatDate } from '../../core/format';
import { escapeHtml } from '../../core/markup';

// Ported from the company team page in assets/app.js: the invitations card and the team members of the organization.
// Inviting a team member and managing a member's access are dialogs that are not connected yet.
@Component({
  selector: 'app-team',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" path="team">
      <div class="page-head"><div><p class="eyebrow">Organization access</p><h1>Team members</h1><p>Legal ownership, authorized representation, and ordinary team access remain distinct.</p></div>
        <div class="page-actions">@if (canManage()) { <button class="btn btn-primary" type="button" data-action="invite-team" (click)="invite()">Invite team member</button> }</div>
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
      <section class="card"><div class="data-list">
        @for (member of members(); track member.id) {
          <div class="data-row"><div><strong>{{ member.name }}</strong><span class="meta">{{ member.access }}</span></div><div><span class="badge badge-{{ tone(member.status) }}">{{ member.status }}</span></div><button class="btn btn-secondary btn-sm" type="button" data-action="manage-team" [attr.data-id]="member.id" (click)="manage(member.id)">Manage access</button></div>
        }
      </div></section>
    </app-app-shell>
  `,
})
export class TeamComponent {
  private readonly state = inject(StateService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  readonly role = input.required<Role>();
  protected readonly tone = badgeType;

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly canManage = computed(() => canAct(this.snapshot() as never, PERMISSION.TEAM_MANAGE));
  protected readonly invitations = computed(() => listInvitations(this.snapshot() as never, actorOf(this.snapshot() as never) as never));
  protected readonly members = computed(() => {
    const organizationId = userFor(this.snapshot() as never, this.role() as never)?.organizationId;
    return (this.snapshot()['team'] as { id: string; organizationId: string | null; name: string; access: string; status: string }[] | undefined ?? []).filter(item => item.organizationId === organizationId);
  });

  // Invite a team member. The invitation link is shown after it is created, as the source does; the list is not redrawn.
  protected invite(): void {
    this.dialog.open({
      formType: 'invite-team', title: 'Invite team member',
      description: 'Invite a team member. Fleet managers can act on linked vessels; viewers can only read them.',
      fields: [
        { kind: 'text', name: 'name', label: 'Full name', required: true },
        { kind: 'email', name: 'email', label: 'Email address', required: true },
        { kind: 'select', name: 'access', label: 'Access level', options: ['Fleet manager', 'Viewer'] },
      ],
      actionLabel: 'Send invitation',
      submit: data => {
        let created: { id: string; email: string; expiresAt: string } | null = null;
        try {
          this.state.repository.update(next => {
            created = inviteTeamMember(next as never, { email: data['email'], name: data['name'], access: data['access'] }, actorOf(next as never) as never, new Date()) as never;
          });
        } catch (error) {
          this.toast.show((error as Error).message);
          return false;
        }
        const invitation = created as { id: string; email: string; expiresAt: string } | null;
        if (invitation) this.showInvitationLink(invitation, 'Team invitation created');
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

  // Manage access: the level is the member's current one; the status starts at Active whatever it is, as the source shows it.
  protected manage(memberId: string): void {
    const member = (this.snapshot()['team'] as { id: string; name: string; access: string }[]).find(item => item.id === memberId);
    this.dialog.open({
      formType: 'manage-team', title: 'Manage team access', description: member?.name ?? '',
      fields: [
        { kind: 'select', name: 'access', label: 'Access level', options: ['Fleet manager', 'Viewer'] },
        { kind: 'select', name: 'status', label: 'Status', options: ['Active', 'Suspended'] },
      ],
      actionLabel: 'Save access',
      submit: data => this.state.mutate('Team access updated.', next => {
        const target = (next['team'] as { id: string; access: string; status: string }[]).find(item => item.id === memberId);
        if (target) { target.access = data['access']; target.status = data['status']; }
        appAudit(next as never, (actorOf(next as never) as { id: string }).id, 'UPDATE_TEAM_ACCESS', memberId, `${data['access']} · ${data['status']}`, new Date());
      }),
    });
  }

  protected revoke(invitationId: string): void {
    this.dialog.open({
      formType: 'revoke-invitation', title: 'Revoke access', description: 'Access ends immediately. The reason is written to the audit log.',
      fields: [{ kind: 'textarea', name: 'reason', label: 'Reason', required: true, minlength: 8 }],
      actionLabel: 'Revoke access',
      submit: data => {
        let ok = false;
        try {
          this.state.repository.update(next => { revokeInvitation(next as never, invitationId, { reason: data['reason'] }, actorOf(next as never) as never, new Date()); });
          ok = true;
        } catch (error) {
          this.toast.show((error as Error).message);
        }
        if (ok) {
          this.state.version.update(n => n + 1);
          this.toast.show('Access revoked. It ended immediately.');
        }
        return ok;
      },
    });
  }
}
