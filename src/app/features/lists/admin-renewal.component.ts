import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { ROLE } from '../../core/domain/domain';
import { createManagerRenewal } from '../../core/domain/workflow';
import { nextSeqId } from '../../core/domain/ids';
import { actorOf } from '../../core/domain/session';
import { linkTo } from '../../core/format';

// Ported from administrativeRenewal() and its submit in assets/app.js. The Manager picks the vessel; the first certificate of
// that vessel is renewed. The justification is required but, as in the reference, it is not stored.
@Component({
  selector: 'app-admin-renewal',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role" path="admin-renewal">
      <div class="page-head"><div><p class="eyebrow">Manager authority</p><h1>Administrative renewal</h1><p>Select the actual vessel and responsible party, then choose invoice or documented waiver. Officer review remains required.</p></div></div>
      <form class="card form-grid" data-form="administrative-renewal" (submit)="submit($event)">
        <div class="field"><label for="ar-vessel">Vessel</label><select id="ar-vessel" name="vesselId" required>@for (v of vessels(); track v.id) { <option [value]="v.id">{{ v.name }} · {{ v.registration }}</option> }</select></div>
        <div class="field full"><label for="ar-reason">Operational justification</label><textarea id="ar-reason" name="reason" required placeholder="Explain why the administrative renewal is being initiated."></textarea></div>
        <div class="callout warning field full">A waiver reason is always retained in history and audit. An invoice is assigned to the vessel’s actual Owner or Company, never to the Manager.</div>
        <div class="form-actions field full"><button class="btn btn-primary" type="submit">Create administrative renewal</button></div>
      </form>
    </app-app-shell>
  `,
})
export class AdminRenewalComponent {
  private readonly state = inject(StateService);
  private readonly router = inject(Router);
  protected readonly role = ROLE.MANAGER;
  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, unknown>;
  });
  protected readonly vessels = computed(() => this.snapshot()['vessels'] as { id: string; name: string; registration: string }[]);

  protected submit(event: Event): void {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target as HTMLFormElement)) as Record<string, string>;
    const snap = this.state.repository.getState() as never as Record<string, any>;
    const certificateId = data['certificateId'] || (snap['certificates'] as { id: string; vesselId: string | null }[]).find(item => item.vesselId === data['vesselId'])?.id;
    const applicationId = nextSeqId('REN', (snap['applications'] as { id: string }[]).map(item => item.id));
    const ok = this.state.mutate('Renewal initiated. The Officer must recommend it before the fee is settled.', next => {
      createManagerRenewal(next as never, { certificateId } as never, actorOf(next as never) as never, new Date());
    });
    if (ok) this.router.navigateByUrl(`/manager/application/${applicationId}`);
  }
}
