import { Component, computed, inject } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { ROLE } from '../../core/domain/domain';
import { analyticsSnapshot } from '../../core/domain/admin';
import { money } from '../../core/format';

// Ported from adminAnalyticsPage() in assets/app.js: counts from the stored records, read-only.
@Component({
  selector: 'app-admin-analytics',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role" path="analytics">
      <div class="page-head"><div><p class="eyebrow">Platform governance</p><h1>Analytics</h1><p>Counts from the stored records. Figures update when records change. Nothing here changes a record.</p></div></div>
      <div class="kpi-grid">
        <article class="kpi"><span class="kpi-label">Applications</span><strong class="kpi-value">{{ a().totals.applications }}</strong><div class="kpi-sub">All statuses</div></article>
        <article class="kpi"><span class="kpi-label">Approval rate</span><strong class="kpi-value">{{ a().decisions.approvalRate === null ? '—' : a().decisions.approvalRate + '%' }}</strong><div class="kpi-sub">{{ a().decisions.approved }} approved · {{ a().decisions.rejected }} rejected</div></article>
        <article class="kpi"><span class="kpi-label">Outstanding invoices</span><strong class="kpi-value">{{ money(a().invoices.outstanding) }}</strong><div class="kpi-sub">Not yet paid</div></article>
        <article class="kpi"><span class="kpi-label">Paid invoices</span><strong class="kpi-value">{{ money(a().invoices.paid) }}</strong><div class="kpi-sub">Recorded payments</div></article>
      </div>
      <div class="grid-2">
        <section class="card"><h2>Applications by status</h2>@if (entries(a().applicationsByStatus).length) { <div class="data-list">@for (e of entries(a().applicationsByStatus); track e[0]) { <div class="data-row"><strong>{{ e[0] }}</strong><span>{{ e[1] }}</span></div> }</div> } @else { <p class="muted">No records yet.</p> }</section>
        <section class="card"><h2>Applications by service</h2>@if (entries(a().applicationsByService).length) { <div class="data-list">@for (e of entries(a().applicationsByService); track e[0]) { <div class="data-row"><strong>{{ e[0] }}</strong><span>{{ e[1] }}</span></div> }</div> } @else { <p class="muted">No records yet.</p> }</section>
      </div>
      <div class="grid-2">
        <section class="card"><h2>Inspections by result</h2>@if (entries(a().inspectionsByStatus).length) { <div class="data-list">@for (e of entries(a().inspectionsByStatus); track e[0]) { <div class="data-row"><strong>{{ e[0] }}</strong><span>{{ e[1] }}</span></div> }</div> } @else { <p class="muted">No records yet.</p> }</section>
        <section class="card"><h2>Certificates by status</h2>@if (entries(a().certificatesByStatus).length) { <div class="data-list">@for (e of entries(a().certificatesByStatus); track e[0]) { <div class="data-row"><strong>{{ e[0] }}</strong><span>{{ e[1] }}</span></div> }</div> } @else { <p class="muted">No records yet.</p> }</section>
      </div>
    </app-app-shell>
  `,
})
export class AdminAnalyticsComponent {
  private readonly state = inject(StateService);
  protected readonly role = ROLE.ADMIN;
  protected readonly money = money;

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, unknown>;
  });
  protected readonly a = computed(() => analyticsSnapshot(this.snapshot() as never));
  protected entries(obj: Record<string, number>): [string, number][] {
    return Object.entries(obj);
  }
}
