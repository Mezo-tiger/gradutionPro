import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { ROLE, RoleId, STATUS } from '../../core/domain/domain';
import { visibleApplications, visibleVessels } from '../../core/domain/visibility';
import { badgeType, linkTo } from '../../core/format';
import { findActiveService } from '../../core/domain/catalogue.state';

// Ported from the renewals page in assets/app.js for the Owner, the Company and the Officer. The Officer sees renewal reviews.
// The expiring count reads the status "Expiring", as the source does; the seeded certificates use "Expiring Soon".
@Component({
  selector: 'app-renewals',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" path="renewals">
      <div class="page-head"><div><p class="eyebrow">Certificate lifecycle</p><h1>{{ heading() }}</h1><p>Review upcoming expiry dates and every renewal application in the current scope.</p></div>
        <div class="page-actions">@if (canStart()) { <a class="btn btn-primary" [href]="link('service/svc-renew')">Start renewal</a> }</div>
      </div>
      <div class="kpi-grid">
        <article class="kpi"><span class="kpi-label">Renewal applications</span><strong class="kpi-value">{{ renewals().length }}</strong><div class="kpi-sub">Current role scope</div></article>
        <article class="kpi"><span class="kpi-label">Expiring</span><strong class="kpi-value">{{ countStatus('Expiring') }}</strong><div class="kpi-sub">Prioritize review</div></article>
        <article class="kpi"><span class="kpi-label">Valid</span><strong class="kpi-value">{{ countStatus('Valid') }}</strong><div class="kpi-sub">Current certificates</div></article>
        <article class="kpi"><span class="kpi-label">Issued</span><strong class="kpi-value">{{ issued() }}</strong><div class="kpi-sub">Completed renewals</div></article>
      </div>
      <section class="card">
        @if (renewals().length) {
          <div class="data-list">
            @for (row of renewals(); track row.id) {
              <div class="data-row"><div><strong>{{ row.title }}</strong><span class="meta mono">{{ row.id }} · {{ row.vessel }}</span></div><div><span class="badge badge-{{ tone(row.status) }}">{{ row.status }}</span></div><a class="btn btn-secondary btn-sm" [href]="row.link">View</a></div>
            }
          </div>
        } @else {
          <div class="empty-state"><h3>No records found</h3><p>No applications are visible in this role scope.</p></div>
        }
      </section>
    </app-app-shell>
  `,
})
export class RenewalsComponent {
  private readonly state = inject(StateService);
  readonly role = input.required<Role>();
  protected readonly tone = badgeType;
  protected readonly link = (path: string) => linkTo(this.role(), path);

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly heading = computed(() => (this.role() === ROLE.OFFICER ? 'Renewal reviews' : 'Renewals'));
  protected readonly canStart = computed(() => this.role() === ROLE.OWNER || this.role() === ROLE.COMPANY);
  protected readonly renewals = computed(() => {
    const snap = this.snapshot();
    const vessels = snap['vessels'] as { id: string; name: string }[];
    return (visibleApplications(snap as never, this.role() as RoleId) as unknown as { id: string; serviceId?: string; vesselId: string | null; status: string; serviceTitle?: string }[])
      .filter(item => item.serviceId === 'svc-renew')
      .map(item => ({
        id: item.id,
        title: findActiveService('svc-renew')?.title ?? 'Renewal',
        vessel: vessels.find(v => v.id === item.vesselId)?.name || 'Vessel pending',
        status: item.status,
        link: linkTo(this.role(), `application/${item.id}`),
      }));
  });
  private readonly certificates = computed(() => {
    const snap = this.snapshot();
    const ids = new Set((visibleVessels(snap as never, this.role() as RoleId) as unknown as { id: string }[]).map(v => v.id));
    return (snap['certificates'] as { vesselId: string | null; status: string }[]).filter(item => ids.has(item.vesselId ?? ''));
  });
  protected countStatus(status: string): number {
    return this.certificates().filter(item => item.status === status).length;
  }
  protected issued(): number {
    return this.renewals().filter(item => item.status === STATUS.ISSUED).length;
  }
}
