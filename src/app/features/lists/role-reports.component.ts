import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { officerPerformance, managerAnalytics, reviewTargetDays } from '../../core/domain/performance';
import { userFor } from '../../core/domain/visibility';
import { RoleId } from '../../core/domain/domain';
import { formatDate } from '../../core/format';

// Ported from officerReportPage() and managerReportPage() in assets/app.js. The Officer sees their own performance; the
// Manager sees the approval analytics, the pipeline and every officer. Both are computed from the stored records; the
// targets are placeholders until the approved service levels are confirmed.
@Component({
  selector: 'app-officer-report',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" path="reports">
      @if (me(); as me) {
        <div class="page-head"><div><p class="eyebrow">Officer performance</p><h1>My performance</h1><p>Measured from your own review records. Targets are placeholders until the approved service levels are confirmed.</p></div></div>
        <div class="kpi-grid">
          <article class="kpi"><span class="kpi-label">Assigned</span><strong class="kpi-value">{{ me.assigned }}</strong><div class="kpi-sub">Applications assigned to you</div></article>
          <article class="kpi"><span class="kpi-label">Completed</span><strong class="kpi-value">{{ me.completed }}</strong><div class="kpi-sub">Recommendations recorded</div></article>
          <article class="kpi"><span class="kpi-label">Open now</span><strong class="kpi-value">{{ me.pending }}</strong><div class="kpi-sub">{{ me.overdue }} overdue (target {{ targetDays }} days)</div></article>
          <article class="kpi"><span class="kpi-label">Average review</span><strong class="kpi-value">{{ me.averageReviewDays === null ? '—' : me.averageReviewDays + ' days' }}</strong><div class="kpi-sub">From submission to recommendation</div></article>
        </div>
        <section class="card"><div class="card-head"><h2>Documents verified</h2></div><p>{{ me.documentsReviewed }} document decisions recorded.</p></section>
      } @else {
        <div class="empty-state"><h3>No performance data</h3><p>This account has no review history yet.</p></div>
      }
    </app-app-shell>
  `,
})
export class OfficerReportComponent {
  private readonly state = inject(StateService);
  readonly role = input.required<Role>();
  protected readonly targetDays = reviewTargetDays();

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly me = computed(() => {
    const id = userFor(this.snapshot() as never, this.role() as RoleId)?.id;
    return officerPerformance(this.snapshot() as never).find(item => item.officerId === id) ?? null;
  });
}

@Component({
  selector: 'app-manager-report',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" path="reports">
      <div class="page-head"><div><p class="eyebrow">Insights</p><h1>Reports &amp; operational analytics</h1><p>Figures come from the stored records. Nothing here changes a record.</p></div></div>
      <div class="kpi-grid">
        <article class="kpi"><span class="kpi-label">Waiting for approval</span><strong class="kpi-value">{{ a().waitingForManager }}</strong><div class="kpi-sub">Officer recommendation in place</div></article>
        <article class="kpi"><span class="kpi-label">Approval rate</span><strong class="kpi-value">{{ a().approvalRate === null ? '—' : a().approvalRate + '%' }}</strong><div class="kpi-sub">{{ a().approved }} approved · {{ a().rejected }} rejected</div></article>
        <article class="kpi"><span class="kpi-label">Average time to decision</span><strong class="kpi-value">{{ a().averageDaysToDecision === null ? '—' : a().averageDaysToDecision + ' days' }}</strong><div class="kpi-sub">Submission to final decision</div></article>
        <article class="kpi"><span class="kpi-label">All applications</span><strong class="kpi-value">{{ a().total }}</strong><div class="kpi-sub">Every status</div></article>
      </div>
      <div class="grid-2">
        <section class="card"><div class="card-head"><h2>Pipeline by stage</h2></div>
          <div class="data-list">
            @for (row of bars(); track row.label) {
              <div class="data-row"><strong>{{ row.label }}</strong><div class="bar-track" aria-hidden="true"><span class="bar-fill" [style.width.%]="row.percent"></span></div><span>{{ row.count }}</span></div>
            }
          </div>
        </section>
        <section class="card"><div class="card-head"><h2>Officer performance</h2></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Officer</th><th>Assigned</th><th>Completed</th><th>Open</th><th>Overdue</th><th>Avg review</th></tr></thead>
            <tbody>
              @for (row of a().byOfficer; track row.officerId) {
                <tr><td>{{ row.name }}</td><td>{{ row.assigned }}</td><td>{{ row.completed }}</td><td>{{ row.pending }}</td><td>{{ row.overdue }}</td><td>{{ row.averageReviewDays === null ? '—' : row.averageReviewDays + ' days' }}</td></tr>
              } @empty {
                <tr><td colspan="6" class="muted">No officers yet.</td></tr>
              }
            </tbody>
          </table></div>
        </section>
      </div>
    </app-app-shell>
  `,
})
export class ManagerReportComponent {
  private readonly state = inject(StateService);
  readonly role = input.required<Role>();

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly a = computed(() => managerAnalytics(this.snapshot() as never));
  // The bars are scaled to the largest count, as the source scales them (never below one).
  protected readonly bars = computed(() => {
    const rows = this.a().byStage as { label: string; count: number }[];
    const max = Math.max(1, ...rows.map(row => row.count));
    return rows.map(row => ({ ...row, percent: Math.round((row.count / max) * 100) }));
  });
  protected readonly date = formatDate;
}
