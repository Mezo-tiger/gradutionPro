import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { PublicLayoutComponent } from '../../shared/public-layout.component';
import { StateService } from '../../core/state/state.service';
import { ToastService } from '../../core/ui/toast.service';
import { acceptInvitation, Invitation, InvitationState } from '../../core/domain/invitations';

// Ported from the invite/<id> page and its accept-invite handler in assets/app.js.
// A pending invitation shows the form; any other status shows why it can no longer be accepted.
@Component({
  selector: 'app-invite',
  imports: [PublicLayoutComponent],
  template: `
    @if (invitation(); as inv) {
      <app-public-layout pageTitle="Accept invitation">
        <div class="page-head"><div><p class="eyebrow">Invitation</p><h1>{{ inv.kind === 'agent' ? 'Authorised agent access' : 'Join the company team' }}</h1><p>{{ inv.email }} · expires {{ inv.expiresAt.slice(0, 10) }}</p></div></div>
        @if (inv.status === 'Pending') {
          <form class="card form-grid" data-form="accept-invite" [attr.data-id]="inv.id" (submit)="onAccept($event)">
            <div class="field full"><label for="inv-name">Your full name</label><input id="inv-name" name="name" [value]="inv.name" required></div>
            <div class="field full"><p class="meta">{{ inv.kind === 'agent' ? 'You will see only the vessels listed in this invitation.' : 'Your access level will be ' + inv.access + '.' }}</p></div>
            <div class="form-actions field full"><button class="btn btn-primary" type="submit">Accept invitation</button></div>
          </form>
        } @else {
          <div class="callout danger" role="alert"><strong>{{ inv.status }}.</strong> This invitation can no longer be accepted.</div>
        }
      </app-public-layout>
    } @else {
      <app-public-layout pageTitle="Invitation">
        <div class="callout danger"><strong>Not found.</strong> This invitation link is not valid.</div>
      </app-public-layout>
    }
  `,
})
export class InviteComponent {
  private readonly state = inject(StateService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  // Bound from the route: the invitation id in the link.
  readonly id = input<string>('');

  protected readonly invitation = computed<Invitation | null>(() => {
    const list = (this.state.repository.getState() as unknown as InvitationState).invitations ?? [];
    return list.find(item => item.id === this.id()) ?? null;
  });

  protected onAccept(event: Event): void {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target as HTMLFormElement)) as Record<string, string>;
    try {
      this.state.repository.update(next => {
        acceptInvitation(next as unknown as InvitationState, this.id(), { name: data['name'] }, new Date());
      });
      this.toast.show('Invitation accepted. Sign in to continue.');
      this.router.navigateByUrl('/public/login');
    } catch (error) {
      this.toast.show((error as Error).message);
    }
  }
}
