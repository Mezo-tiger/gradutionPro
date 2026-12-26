import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { ToastService } from '../../core/ui/toast.service';
import { Role } from '../../core/auth/role';
import { RoleId } from '../../core/domain/domain';
import { visibleVessels } from '../../core/domain/visibility';
import { findActiveService } from '../../core/domain/catalogue.state';
import { requiredDocuments } from '../../core/domain/documents';
import { submitRenewal } from '../../core/domain/workflow';
import { nextSeqId } from '../../core/domain/ids';
import { canAct, actorOf } from '../../core/domain/session';
import { PERMISSION } from '../../core/domain/domain';
import { linkTo } from '../../core/format';

// Ported from renewalStart() and the renewal submission in assets/app.js: the renewal request for a certificate on a
// vessel the signed-in account may act on. Submitting does not approve it or take payment in this page.
@Component({
  selector: 'app-renewal-start',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" [path]="'service/svc-renew'">
      @if (!canSubmit()) {
        <div class="page-head"><div><p class="eyebrow">Renewal</p><h1>Renewal</h1><p>Not available for your access level</p></div></div>
        <section class="card"><div class="callout" role="status"><strong>Your access level does not include this action.</strong> Ask a Fleet manager or the company's legal owner to start a renewal.</div></section>
      } @else {
        <div class="page-head"><div><p class="eyebrow">Certificate renewal</p><h1>Request certificate renewal</h1><p>The responsible Owner or Company submits documents; staff review and financial decisions occur later.</p></div></div>
        <form class="card form-grid" data-form="renewal" data-draft-key="svc-renew" (submit)="onSubmit($event)">
          <div class="field"><label>Vessel</label><select name="vesselId" required>@for (item of vessels(); track item.id) { <option [value]="item.id">{{ item.name }} · {{ item.registration }}</option> }</select></div>
          <div class="field"><label>Certificate</label><select name="certificateId" required>@for (item of certificates(); track item.id) { <option [value]="item.id">{{ item.number }} · {{ item.type }}</option> }</select></div>
          <div class="field full"><label>Renewal note</label><textarea name="note" required>Updated inspection and insurance documents are attached for review.</textarea></div>
          <div class="field full"><label>Required evidence</label>
            <div class="upload-list">
              @for (doc of documents(); track $index; let i = $index) {
                <label class="upload-row"><span><strong>{{ doc.name }}</strong><small>PDF, JPG, or PNG · maximum 10 MB</small></span><input [name]="'document-' + i" type="file" accept=".pdf,.jpg,.jpeg,.png" required></label>
              }
            </div>
          </div>
          <div class="callout field full">Submitting does not approve the renewal or collect payment. An Officer must review it before a Manager chooses the applicable financial path.</div>
          <div class="form-actions field full"><button class="btn btn-primary" type="submit">Submit renewal request</button></div>
        </form>
      }
    </app-app-shell>
  `,
})
export class RenewalStartComponent {
  private readonly state = inject(StateService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  readonly role = input.required<Role>();

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly canSubmit = computed(() => canAct(this.snapshot() as never, PERMISSION.SUBMIT));
  protected readonly vessels = computed(() => visibleVessels(this.snapshot() as never, this.role() as RoleId) as unknown as { id: string; name: string; registration: string }[]);
  protected readonly certificates = computed(() => {
    const ids = new Set(this.vessels().map(item => item.id));
    return (this.snapshot()['certificates'] as { id: string; vesselId: string | null; number: string; type: string }[]).filter(item => ids.has(item.vesselId ?? ''));
  });
  // The evidence list is the same for the owner and the company, as the source builds it.
  protected readonly documents = computed(() => requiredDocuments(findActiveService('svc-renew')!, null, 'owner'));

  protected onSubmit(event: Event): void {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target as HTMLFormElement)) as Record<string, string>;
    const applicationId = nextSeqId('REN', (this.snapshot()['applications'] as { id: string }[]).map(item => item.id));
    const ok = this.state.mutate('Renewal submitted and fee paid. The Officer will recommend it.', next => {
      submitRenewal(next as never, { vesselId: data['vesselId'], certificateId: data['certificateId'], note: data['note'] || '' }, actorOf(next as never) as never);
    });
    if (ok) this.router.navigateByUrl(`/${this.role()}/application/${applicationId}`);
  }
}
