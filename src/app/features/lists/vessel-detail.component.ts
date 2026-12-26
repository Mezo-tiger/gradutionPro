import { Component, computed, input, inject } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { RoleId } from '../../core/domain/domain';
import { visibleApplications, visibleVessels } from '../../core/domain/visibility';
import { isClaimPendingVessel, decideClaim } from '../../core/domain/claims';
import { nextSeqId } from '../../core/domain/ids';
import { printSheet, certificatePartyOf } from '../../core/files/certificate-actions';
import { actorOf } from '../../core/domain/session';
import { DialogService } from '../../core/ui/dialog.service';
import { badgeType, formatDate, linkTo } from '../../core/format';
import { serviceTitle } from '../../core/domain/dashboard';

// Ported from vesselDetail(), claimPanel() and applicationRows() in assets/app.js.
// A vessel outside the role's scope shows the same "Page unavailable" notice as the source.
@Component({
  selector: 'app-vessel-detail',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" [path]="'vessel/' + id()">
      @if (vessel(); as v) {
        <div class="page-head"><div><p class="eyebrow">Vessel record</p><h1>{{ v.name }}</h1><p>{{ v.registration }} · {{ v.imo }}</p></div><div class="page-actions"><a class="btn btn-secondary" [href]="link('vessels')">Back</a></div></div>
        @if (claimPending()) {
          <div class="callout field full"><strong>Ownership pending verification.</strong> {{ v.pendingClaim?.basis }}<br><small>This vessel is not linked to a responsible account until an officer verifies the claim. Change requests are blocked meanwhile.</small>
            @if (role() === 'officer') { <div class="form-actions"><button class="btn btn-primary" type="button" data-action="decide-claim" [attr.data-id]="v.id" (click)="decide(v.id)">Decide claim</button></div> }
          </div>
        }
        <div class="kpi-grid">
          <article class="kpi"><span class="kpi-label">Registration</span><strong class="kpi-value">{{ v.registration }}</strong><div class="kpi-sub">{{ v.type }}</div></article>
          <article class="kpi"><span class="kpi-label">Applications</span><strong class="kpi-value">{{ applications().length }}</strong><div class="kpi-sub">Complete service history</div></article>
          <article class="kpi"><span class="kpi-label">Certificates</span><strong class="kpi-value">{{ certificates().length }}</strong><div class="kpi-sub">Current and historical</div></article>
          <article class="kpi"><span class="kpi-label">Inspections</span><strong class="kpi-value">{{ inspections().length }}</strong><div class="kpi-sub">Scheduled and completed</div></article>
        </div>
        <div class="grid-2">
          <section>
            <div class="card"><div class="card-head"><h2>Vessel particulars</h2><span class="badge badge-{{ statusTone() }}">{{ statusLabel() }}</span></div>
              <div class="data-list">
                <div class="data-row"><strong>Vessel name</strong><span>{{ v.name }}</span></div>
                <div class="data-row"><strong>IMO number</strong><span class="mono">{{ v.imo }}</span></div>
                <div class="data-row"><strong>Type</strong><span>{{ v.type }}</span></div>
                <div class="data-row"><strong>Responsible party</strong><span>{{ party() }}</span></div>
              </div>
            </div>
            <div class="card"><div class="card-head"><h2>Applications</h2></div>
              @if (applications().length) {
                <div class="data-list">
                  @for (row of applicationRows(); track row.id) {
                    <div class="data-row"><div><strong>{{ row.title }}</strong><span class="meta mono">{{ row.id }} · {{ v.name }}</span></div><div><span class="badge badge-{{ row.tone }}">{{ row.status }}</span></div><a class="btn btn-secondary btn-sm" [href]="row.link">View</a></div>
                  }
                </div>
              } @else {
                <div class="empty-state"><h3>No records found</h3><p>No applications are visible in this role scope.</p></div>
              }
            </div>
          </section>
          <aside>
            <div class="card"><div class="card-head"><h2>Certificates</h2></div>
              @if (certificates().length) {
                <div class="data-list">
                  @for (item of certificates(); track item.id) {
                    <div class="data-row"><div><strong>{{ item.type }}</strong><span class="meta mono">{{ item.number }}</span></div><div><span class="badge badge-{{ badge(item.status) }}">{{ item.status }}</span></div><button class="btn btn-secondary btn-sm" type="button" data-action="certificate-print" [attr.data-id]="item.id" (click)="printCertificate(item.id)">Print</button></div>
                  }
                </div>
              } @else {
                <div class="empty-state"><h3>No certificates</h3><p>Certificates issued for this vessel will appear here.</p></div>
              }
            </div>
            <div class="card"><div class="card-head"><h2>Inspection history</h2></div>
              @if (inspections().length) {
                <div class="data-list">
                  @for (item of inspections(); track item.id) {
                    <div class="data-row"><div><strong>{{ date(item.scheduledAt) }}</strong><span class="meta">{{ item.outcome }}</span></div><div><span class="badge badge-{{ badge(item.status) }}">{{ item.status }}</span></div></div>
                  }
                </div>
              } @else {
                <div class="empty-state"><h3>No inspections</h3><p>Inspection activity will appear here.</p></div>
              }
            </div>
          </aside>
        </div>
      } @else {
        <div class="page-head"><div><p class="eyebrow">Access control</p><h1>Page unavailable</h1><p>This vessel is outside your authorized record scope.</p></div></div>
        <section class="card"><div class="empty-state"><h3>You do not have permission</h3><p>This route is restricted in the interface. Connected APIs must independently enforce the same authorization rules.</p><a class="btn btn-primary" [href]="link('dashboard')">Return to dashboard</a></div></section>
      }
    </app-app-shell>
  `,
})
export class VesselDetailComponent {
  private readonly state = inject(StateService);
  private readonly dialog = inject(DialogService);
  readonly role = input.required<Role>();
  // Bound from the route: the vessel id in the link.
  readonly id = input<string>('');

  private readonly snapshot = computed(() => this.state.repository.getState() as never);
  protected readonly vessel = computed(() => {
    const found = visibleVessels(this.snapshot(), this.role() as RoleId).find(item => item.id === this.id());
    return found ? (found as unknown as Vessel) : null;
  });
  protected readonly claimPending = computed(() => isClaimPendingVessel(this.vessel() as never));
  protected readonly statusLabel = computed(() => (this.claimPending() ? 'Pending verification' : this.vessel()?.status ?? ''));
  protected readonly statusTone = computed(() => badgeType(this.statusLabel()));
  protected readonly badge = badgeType;

  // Print the certificate sheet of this vessel (the same sheet as the certificates page).
  protected printCertificate(certificateId: string): void {
    const certificate = this.certificates().find(item => item.id === certificateId);
    const vessel = this.vessel();
    if (!certificate || !vessel) return;
    void printSheet(certificate as never, vessel as never, certificatePartyOf(this.snapshot() as never, vessel.id));
  }

  // The officer decides the ownership claim: approving links the vessel to the claimant; rejecting needs a written reason.
  protected decide(vesselId: string): void {
    this.dialog.open({
      formType: 'decide-claim', title: 'Decide ownership claim', description: 'Approving links the vessel to the claimant. Rejecting requires a written reason.',
      fields: [
        { kind: 'select', name: 'decision', label: 'Decision', options: [{ value: 'approve', label: 'Approve and link vessel' }, { value: 'reject', label: 'Reject claim' }] },
        { kind: 'textarea', name: 'reason', label: 'Written reason (required for rejection)' },
      ],
      actionLabel: 'Confirm decision',
      submit: data => this.state.mutate('Ownership claim decision recorded.', next => {
        const actor = actorOf(next as never) as { id: string };
        decideClaim(next as never, vesselId, { decision: data['decision'] as never, reason: data['reason'], actorId: actor.id } as never);
        const audit = next['audit'] as { id: string }[];
        audit.push({ id: nextSeqId('aud', audit.map(item => item.id)), actorId: actor.id, action: 'DECIDE_OWNERSHIP_CLAIM', entity: vesselId, reason: data['reason'] || 'approved', at: new Date().toISOString() } as never);
      }),
    });
  }
  protected readonly date = formatDate;
  protected link(path: string): string {
    return linkTo(this.role(), path);
  }

  protected readonly party = computed(() => {
    const v = this.vessel();
    if (!v) return '';
    const snap = this.snapshot() as unknown as { organizations: { id: string; name: string }[]; users: { name: string; ownerId?: string | null }[] };
    const name = v.organizationId ? snap.organizations.find(item => item.id === v.organizationId)?.name : snap.users.find(item => item.ownerId === v.ownerId)?.name;
    // Interpolation escapes the value itself, so the raw name is returned here.
    return name ?? '';
  });

  protected readonly applications = computed(() => {
    const v = this.vessel();
    return v ? visibleApplications(this.snapshot(), this.role() as RoleId).filter(item => item.vesselId === v.id) : [];
  });
  protected readonly applicationRows = computed(() => this.applications().map(application => ({
    id: application.id,
    title: serviceTitle(application.serviceId ?? '') ?? '',
    status: application.status,
    tone: badgeType(application.status),
    link: linkTo(this.role(), `application/${application.id}`),
  })));
  protected readonly certificates = computed(() => {
    const v = this.vessel();
    return v ? (this.snapshot() as unknown as { certificates: Certificate[] }).certificates.filter(item => item.vesselId === v.id) : [];
  });
  protected readonly inspections = computed(() => {
    const v = this.vessel();
    return v ? (this.snapshot() as unknown as { inspections: Inspection[] }).inspections.filter(item => item.vesselId === v.id) : [];
  });
}

interface Vessel { id: string; name: string; type: string; imo: string; registration: string; status: string; ownerId: string | null; organizationId: string | null; pendingClaim?: { basis: string } | null }
interface Certificate { id: string; number: string; type: string; status: string; vesselId: string | null }
interface Inspection { id: string; vesselId: string | null; status: string; outcome: string; scheduledAt: string | null }
