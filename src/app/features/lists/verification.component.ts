import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { DialogService } from '../../core/ui/dialog.service';
import { Role } from '../../core/auth/role';
import { ROLE } from '../../core/domain/domain';
import { pendingVerificationsFor, decideAccountVerification } from '../../core/domain/account';
import { actorOf } from '../../core/domain/session';
import { escapeHtml } from '../../core/markup';

// Ported from verificationPage() and the account decision in assets/app.js. The Officer verifies company registrations;
// the Administrator verifies professional licences. Approval or rejection (with a reason) is recorded with the actor.
@Component({
  selector: 'app-verification',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" path="verifications">
      <div class="page-head"><div><p class="eyebrow">Account verification</p><h1>{{ heading() }}</h1><p>{{ description() }}</p></div></div>
      <section class="card">
        @if (items().length) {
          <div class="table-wrap"><table>
            <thead><tr><th>{{ isOfficer() ? 'Company' : 'Professional' }}</th><th>{{ identifierLabel() }}</th><th>Email</th><th>Submitted</th><th>Action</th></tr></thead>
            <tbody>
              @for (user of items(); track user.id) {
                <tr>
                  <td>{{ displayName(user) }}</td>
                  <td class="mono">{{ identifierOf(user) }}</td>
                  <td>{{ user.email }}</td>
                  <td>{{ submittedOf(user) }}</td>
                  <td><button class="btn btn-primary btn-sm" type="button" data-action="verify-account" [attr.data-id]="user.id" (click)="review(user.id)">Review</button></td>
                </tr>
              }
            </tbody>
          </table></div>
        } @else {
          <p class="muted">No registrations are waiting for verification.</p>
        }
      </section>
    </app-app-shell>
  `,
})
export class VerificationComponent {
  private readonly state = inject(StateService);
  private readonly dialog = inject(DialogService);
  readonly role = input.required<Role>();

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly isOfficer = computed(() => this.role() === ROLE.OFFICER);
  protected readonly heading = computed(() => (this.isOfficer() ? 'Company registrations' : 'Maritime licence verifications'));
  protected readonly description = computed(() => (this.isOfficer()
    ? "Verify each company's commercial registration number. Companies cannot submit services until you approve them."
    : 'Verify each maritime professional\'s licence number. Professionals cannot sign in until you approve their licence.'));
  protected readonly identifierLabel = computed(() => (this.isOfficer() ? 'Commercial registration' : 'Licence number'));
  protected readonly items = computed(() => pendingVerificationsFor(this.snapshot() as never, this.role()) as unknown as { id: string; name: string; email: string; organizationId: string | null; identifier?: string; createdAt?: string }[]);

  protected displayName(user: { id: string; name: string; organizationId: string | null }): string {
    if (!this.isOfficer()) return user.name;
    return (this.snapshot()['organizations'] as { id: string; name: string }[]).find(item => item.id === user.organizationId)?.name || user.name;
  }
  protected identifierOf(user: { identifier?: string }): string {
    return user.identifier || '';
  }
  protected submittedOf(user: { createdAt?: string }): string {
    return (user.createdAt || '').slice(0, 10);
  }

  protected review(userId: string): void {
    this.dialog.open({
      formType: 'decide-account', title: 'Verify account',
      description: 'Approve to open services for this account, or reject with a written reason.',
      fields: [
        { kind: 'select', name: 'decision', label: 'Decision', options: [{ value: 'approve', label: 'Approve' }, { value: 'reject', label: 'Reject' }] },
        { kind: 'textarea', name: 'reason', label: 'Written reason (required for rejection)' },
      ],
      actionLabel: 'Confirm decision',
      submit: data => this.state.mutate('Account verification recorded.', next => {
        decideAccountVerification(next as never, userId, { decision: data['decision'] as never, reason: data['reason'] ?? '', actorRole: next['activeRole'] as never, actorId: (actorOf(next as never) as { id: string }).id } as never);
      }),
    });
  }
}
