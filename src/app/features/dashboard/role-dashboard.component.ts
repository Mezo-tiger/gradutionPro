import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { ROLE, RoleId, ROLE_CONFIG } from '../../core/domain/domain';
import { visibleApplications } from '../../core/domain/visibility';
import { dashboardKpis, DashboardState, recentActivity, serviceTitle } from '../../core/domain/dashboard';
import { badgeType, formatDate, linkTo } from '../../core/format';

// Ported from dashboard() and dashboardDescription() in assets/app.js. One page for every account type,
// because the source uses one function for all of them. The figures are the records the role may see.
@Component({
  selector: 'app-role-dashboard',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" path="dashboard">
      <div class="page-head"><div><p class="eyebrow">Account overview</p><h1>{{ label() }} dashboard</h1><p>{{ description() }}</p></div><div class="page-actions"><a class="btn btn-primary" [href]="action().link">{{ action().text }}</a></div></div>
      <div class="kpi-grid">
        <article class="kpi"><span class="kpi-label">Visible applications</span><strong class="kpi-value">{{ kpis().applications }}</strong><div class="kpi-sub">{{ kpis().pending }} require attention</div></article>
        <article class="kpi"><span class="kpi-label">{{ role() === 'company' ? 'Fleet vessels' : 'Visible vessels' }}</span><strong class="kpi-value">{{ kpis().vessels }}</strong><div class="kpi-sub">Scoped to this role</div></article>
        <article class="kpi"><span class="kpi-label">Outstanding invoices</span><strong class="kpi-value">{{ kpis().outstandingInvoices }}</strong><div class="kpi-sub">Assigned to responsible party</div></article>
        <article class="kpi"><span class="kpi-label">Unread notifications</span><strong class="kpi-value">{{ kpis().unread }}</strong><div class="kpi-sub">Role-specific alerts</div></article>
      </div>
      <div class="grid-2">
        <section class="card">
          <div class="card-head"><div><h2>Priority work</h2><p>Current records within your authorized scope</p></div><a class="btn btn-secondary btn-sm" [href]="viewAll()">View all</a></div>
          @if (rows().length) {
            <div class="data-list">
              @for (row of rows(); track row.id) {
                <div class="data-row"><div><strong>{{ row.title }}</strong><span class="meta mono">{{ row.id }} · {{ row.vessel }}</span></div><div><span class="badge badge-{{ row.tone }}">{{ row.status }}</span></div><a class="btn btn-secondary btn-sm" [href]="row.link">View</a></div>
              }
            </div>
          } @else {
            <div class="empty-state"><h3>No records found</h3><p>No applications are visible in this role scope.</p></div>
          }
        </section>
        <aside class="card">
          <div class="card-head"><h2>Recent activity</h2></div>
          @if (activity().length) {
            <div class="timeline">
              @for (item of activity(); track $index) {
                <div class="timeline-item"><strong>{{ item.label }}</strong><span>{{ item.actor }} · {{ date(item.at) }}{{ item.id ? ' · ' + item.id : '' }}</span></div>
              }
            </div>
          } @else {
            <div class="empty-state"><h3>No activity yet</h3><p>Workflow events will appear here.</p></div>
          }
        </aside>
      </div>
    </app-app-shell>
  `,
})
export class RoleDashboardComponent {
  private readonly state = inject(StateService);
  // Set by the route (data.role), through withComponentInputBinding.
  readonly role = input.required<Role>();

  private readonly snapshot = computed(() => this.state.repository.getState() as unknown as DashboardState & Record<string, unknown>);
  protected readonly label = computed(() => ROLE_CONFIG[this.role() as RoleId]?.label ?? this.role());
  protected readonly description = computed(() => DESCRIPTIONS[this.role()] ?? '');
  protected readonly kpis = computed(() => dashboardKpis(this.snapshot(), this.role() as RoleId));

  protected readonly action = computed(() => ACTIONS[this.role()]);
  protected readonly viewAll = computed(() => linkTo(this.role(), this.role() === 'officer' || this.role() === 'manager' ? 'queue' : 'applications'));

  private readonly applications = computed(() => visibleApplications(this.snapshot() as never, this.role() as RoleId));
  protected readonly rows = computed(() => this.applications().slice(0, 4).map(application => {
    const vessels = this.snapshot()['vessels'] as unknown as { id: string; name: string }[];
    const vessel = vessels.find(item => item.id === application.vesselId);
    return {
      id: application.id,
      title: serviceTitle(application.serviceId ?? '') ?? '',
      vessel: vessel?.name || 'Pending vessel',
      status: application.status,
      tone: badgeType(application.status),
      link: linkTo(this.role(), `application/${application.id}`),
    };
  }));
  protected readonly activity = computed(() => recentActivity(this.applications().map(item => ({ id: item.id, timeline: item.timeline ?? [] })), 5));
  protected readonly date = formatDate;
}

const DESCRIPTIONS: Record<string, string> = {
  owner: 'Track your vessels, applications, certificates, documents, and financial responsibilities.',
  company: 'Manage your organization’s fleet, authorized team, applications, and invoices.',
  officer: 'Review assigned applications, verify evidence, and send recommendations to management.',
  manager: 'Make final decisions, manage financial paths, and authorize certificate issuance.',
  admin: 'Govern platform users, services, permissions, workflow rules, and system audit records.',
  agent: 'Prepare and submit applications for the vessels your owner or company has linked to your account.',
  professional: 'Verify certificates and search published maritime information. Professionals do not manage vessels or applications.',
};

// The primary action of each dashboard, as the source chooses it.
const ACTIONS: Record<string, { text: string; link: string }> = {
  owner: { text: 'Start a service', link: linkTo('owner', 'services') },
  company: { text: 'Start a service', link: linkTo('company', 'services') },
  agent: { text: 'Start a service', link: linkTo('agent', 'services') },
  officer: { text: 'Open review queue', link: linkTo('officer', 'queue') },
  manager: { text: 'Open approval queue', link: linkTo('manager', 'queue') },
  professional: { text: 'Verify a certificate', link: '#/public/verify' },
  admin: { text: 'Manage users', link: linkTo('admin', 'users') },
};

export const ROLE_IDS = ROLE;
