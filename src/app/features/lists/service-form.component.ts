import { Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { ToastService } from '../../core/ui/toast.service';
import { Role } from '../../core/auth/role';
import { PERMISSION, RoleId } from '../../core/domain/domain';
import { canAct } from '../../core/domain/session';
import { evaluateEligibility } from '../../core/domain/eligibility';
import { findActiveService } from '../../core/domain/catalogue.state';
import { requiredDocuments } from '../../core/domain/documents';
import { serviceFields, submitServiceApplication, FormField } from '../../core/domain/service-forms';
import { actorOf } from '../../core/domain/session';
import { visibleVessels } from '../../core/domain/visibility';
import { linkTo, money } from '../../core/format';
import { reserveName, myReservations, daysLeft, RESERVATION_DAYS, Reservation } from '../../core/domain/names';

// Ported from serviceApplicationForm() in assets/app.js: the form of a service, after its eligibility is checked.
// The claim and the name reservation have their own pages and are not here.
@Component({
  selector: 'app-service-form',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" [path]="'service/' + id()">
      @if (!service()) {
        <div class="page-head"><div><h1>Service not found</h1></div></div>
      } @else if (service()!.id === 'svc-name') {
        <div class="page-head"><div><p class="eyebrow">{{ service()!.title }}</p><h1>Reserve a vessel name</h1><p>A reservation lasts {{ reservationDays }} days and can be used once, when you register the vessel. Fee: {{ money(service()!.fee) }}.</p></div><div class="page-actions"><a class="btn btn-secondary" [href]="link('services')">Back</a></div></div>
        <div class="grid-2">
          <section class="card">
            <form class="form-grid" data-form="reserve-name" (submit)="onReserve($event)">
              <div class="field full"><label for="res-name">Preferred vessel name (3 to 60 characters)</label><input id="res-name" name="name" required minlength="3" maxlength="60"></div>
              <div class="field"><label for="res-alt1">Alternative 1 (optional)</label><input id="res-alt1" name="alt1"></div>
              <div class="field"><label for="res-alt2">Alternative 2 (optional)</label><input id="res-alt2" name="alt2"></div>
              <div class="form-actions field full"><button class="btn btn-primary" type="submit">Reserve name</button></div>
            </form>
            <p class="meta">The name is checked against the register and existing reservations when you submit.</p>
          </section>
          <section class="card">
            <div class="card-head"><h2>Your reservations</h2></div>
            <div class="data-list">
              @for (item of myReservationList(); track item.name) {
                <div class="data-row"><div><strong class="mono">{{ item.name }}</strong><span class="meta">{{ item.alternatives.length ? 'Alternatives: ' + item.alternatives.join(', ') : 'No alternatives' }}</span></div><div><span class="badge">{{ item.status }}</span></div><span class="meta">{{ item.status === 'Reserved' ? daysLeft(item) + ' days left' : '' }}</span></div>
              } @empty {
                <div class="empty-state"><h3>No reservations yet</h3><p>Reserved names appear here with their days left.</p></div>
              }
            </div>
          </section>
        </div>
      } @else if (!canSubmit()) {
        <div class="page-head"><div><p class="eyebrow">Service request</p><h1>{{ service()!.title }}</h1><p>Not available for your access level</p></div></div>
        <section class="card"><div class="callout" role="status"><strong>{{ accessLevel() }} does not include this action.</strong> Ask a Fleet manager or the company's legal owner to submit this request.</div></section>
      } @else if (!eligible().eligible) {
        <div class="page-head"><div><p class="eyebrow">{{ service()!.category }}</p><h1>{{ service()!.title }}</h1><p>This service cannot be started yet.</p></div><div class="page-actions"><a class="btn btn-secondary" [href]="link('services')">Back</a></div></div>
        <section class="card"><div class="callout" role="alert"><strong>Not eligible.</strong> Resolve the rule below to continue.</div>
          <div class="data-list">@for (item of eligible().failed; track item.label) { <div class="data-row"><strong>{{ item.label }}</strong><span>{{ item.nextAction }}</span></div> }</div>
        </section>
      } @else {
        <div class="page-head"><div><p class="eyebrow">{{ service()!.category }}</p><h1>{{ service()!.title }}</h1><p>{{ service()!.duration }} · {{ service()!.fee ? money(service()!.fee) : 'No service fee' }}</p></div><div class="page-actions"><a class="btn btn-secondary" [href]="link('services')">Back</a></div></div>
        <form class="card form-grid" data-form="service-application" [attr.data-service-id]="service()!.id" [attr.data-draft-key]="service()!.id" (submit)="onSubmit($event)">
          @for (field of fields(); track field.name) {
            @if (field.kind === 'select') {
              <div class="field" [class.full]="field.full"><label>{{ field.label }}</label>
                <select [name]="field.name" [required]="field.required">
                  @for (option of field.options ?? []; track option.value) { <option [value]="option.value">{{ option.label }}</option> }
                </select>
              </div>
            } @else if (field.kind === 'textarea') {
              <div class="field full"><label>{{ field.label }}</label><textarea [name]="field.name" [required]="field.required"></textarea></div>
            } @else {
              <div class="field"><label>{{ field.label }}</label><input [name]="field.name" [type]="field.kind === 'date' ? 'date' : 'text'" [required]="field.required"></div>
            }
          }
          <div class="field full"><label>Required evidence</label>
            <div class="upload-list">
              @for (doc of documents(); track $index; let i = $index) {
                <label class="upload-row"><span><strong>{{ doc }}</strong><small>PDF, JPG, or PNG · maximum 10 MB</small></span><input [name]="'document-' + i" type="file" accept=".pdf,.jpg,.jpeg,.png" required></label>
              }
            </div>
          </div>
          <div class="callout field full">Submission creates an application for Officer review. It does not make a decision, create an invoice, record a waiver, or issue a certificate.</div>
          <div class="form-actions field full"><button class="btn btn-primary" type="submit">Submit application</button></div>
        </form>
      }
    </app-app-shell>
  `,
})
export class ServiceFormComponent {
  private readonly state = inject(StateService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  readonly role = input.required<Role>();
  readonly id = input<string>('');
  protected readonly money = money;
  protected link(path: string): string {
    return linkTo(this.role(), path);
  }

  protected readonly service = computed(() => findActiveService(this.id()) ?? null);
  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  // The team access level counts too: a viewer cannot submit, a fleet manager can (as the source checks it).
  protected readonly canSubmit = computed(() => canAct(this.snapshot() as never, PERMISSION.SUBMIT));
  protected readonly accessLevel = computed(() => {
    const level = (actorOf(this.snapshot() as never) as { teamAccess?: string | null }).teamAccess;
    return level ? `${level} access` : 'Your access';
  });
  protected readonly eligible = computed(() => {
    const service = this.service();
    if (!service) return { eligible: false, failed: [] as { label: string; nextAction: string }[] };
    const actor = actorOf(this.snapshot() as never) as { id: string; ownerId?: string | null; organizationId?: string | null };
    return evaluateEligibility(this.snapshot() as never, { service, vessel: null, applicantRole: this.role() as RoleId, userId: actor.id, ownerId: actor.ownerId, organizationId: actor.organizationId });
  });
  protected readonly fields = computed<FormField[]>(() => {
    const service = this.service();
    return service ? serviceFields(this.snapshot() as never, this.role() as RoleId, service.id) : [];
  });
  protected readonly documents = computed(() => {
    const service = this.service();
    if (!service) return [];
    return requiredDocuments(service, null, this.role() === 'agent' ? 'agent' : 'owner').map(item => item.name);
  });

  protected readonly reservationDays = RESERVATION_DAYS;
  protected readonly myReservationList = computed(() => myReservations(this.snapshot() as never, actorOf(this.snapshot() as never) as never));
  protected daysLeft(item: Reservation): number {
    return daysLeft(item);
  }

  // The name is checked and reserved for the account (reserveName). The reservation page has no submission access check, as in the source.
  protected onReserve(event: Event): void {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target as HTMLFormElement)) as Record<string, string>;
    this.state.mutate('Name reserved for 90 days. Use it when you register the vessel.', next => {
      reserveName(next as never, { name: data['name'], alternatives: [data['alt1'], data['alt2']].filter(Boolean) }, actorOf(next as never) as never, new Date());
    });
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    const service = this.service();
    if (!service) return;
    const form = event.target as HTMLFormElement;
    const entries = new FormData(form);
    const data: Record<string, string> = {};
    for (const [key, value] of entries.entries()) {
      if (typeof value === 'string') data[key] = value;
    }
    let applicationId = '';
    const ok = this.state.mutate(`${service.title} submitted for Officer review.`, next => {
      applicationId = submitServiceApplication(next as never, service.id, data, actorOf(next as never) as never, new Date());
    });
    if (ok) this.router.navigateByUrl(`/${this.role()}/application/${applicationId}`);
  }
}
