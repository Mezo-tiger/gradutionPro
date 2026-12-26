import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { RoleId, STATUS } from '../../core/domain/domain';
import { visibleApplications, reportFigures } from '../../core/domain/visibility';
import { escapeHtml } from '../../core/markup';

// Ported from reportsPage() in assets/app.js for the Owner, the Company and the Agent: four figures and the distribution of
// application statuses. The Officer and the Manager have their own report pages (not ported yet).
// Decision D6: every figure counts only the role's records (reportFigures).
@Component({
  selector: 'app-reports',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" path="reports">
      <div class="page-head"><div><p class="eyebrow">Insights</p><h1>Reports</h1><p>Metrics are derived from the current authorized records.</p></div></div>
      <div class="kpi-grid">
        <article class="kpi"><span class="kpi-label">Applications</span><strong class="kpi-value">{{ applications() }}</strong><div class="kpi-sub">Within role scope</div></article>
        <article class="kpi"><span class="kpi-label">Issued certificates</span><strong class="kpi-value">{{ validCertificates() }}</strong><div class="kpi-sub">Current valid records</div></article>
        <article class="kpi"><span class="kpi-label">Invoices paid</span><strong class="kpi-value">{{ paidInvoices() }}</strong><div class="kpi-sub">Recorded settlements</div></article>
        <article class="kpi"><span class="kpi-label">Audit events</span><strong class="kpi-value">{{ auditEvents() }}</strong><div class="kpi-sub">Traceable actions</div></article>
      </div>
      <section class="card"><div class="card-head"><h2>Status distribution</h2></div>
        <div class="data-list">
          @for (status of statuses; track status) {
            <div class="data-row"><strong>{{ status }}</strong><span>{{ countOf(status) }} records</span></div>
          }
        </div>
      </section>
    </app-app-shell>
  `,
})
export class ReportsComponent {
  private readonly state = inject(StateService);
  readonly role = input.required<Role>();
  protected readonly statuses = Object.values(STATUS);

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly applications = computed(() => visibleApplications(this.snapshot() as never, this.role() as RoleId).length);
  private readonly figures = computed(() => reportFigures(this.snapshot(), this.role() as RoleId));
  protected readonly validCertificates = computed(() => this.figures().validCertificates);
  protected readonly paidInvoices = computed(() => this.figures().paidInvoices);
  protected readonly auditEvents = computed(() => this.figures().auditEvents);
  protected countOf(status: string): number {
    return this.figures().applications.filter(item => item.status === status).length;
  }
}
