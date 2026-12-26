import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { PERMISSION, RoleId, hasPermission } from '../../core/domain/domain';
import { visibleApplications } from '../../core/domain/visibility';
import { serviceTitle } from '../../core/domain/dashboard';
import { badgeType, linkTo } from '../../core/format';
import { escapeHtml } from '../../core/markup';

// Ported from listApplications() and applicationRows() in assets/app.js. The same records for the list,
// the review queue and the approval queue; only the heading differs.
@Component({
  selector: 'app-application-list',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" [path]="activePage()">
      <div class="page-head"><div><p class="eyebrow">Workflow records</p><h1>{{ heading() }}</h1><p>Every visible record is filtered by role and ownership context.</p></div><div class="page-actions">
        @if (canSubmit()) { <a class="btn btn-primary" [href]="newLink()">New vessel registration</a> }
      </div></div>
      <section class="card">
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
    </app-app-shell>
  `,
})
export class ApplicationListComponent {
  private readonly state = inject(StateService);
  readonly role = input.required<Role>();
  // Set by the route: 'applications' for the list, 'queue' for the review or approval queue.
  readonly path = input<string>('applications');

  // The menu item to highlight. A missing route value falls back to the list, so the shell always gets a page name.
  protected readonly activePage = computed(() => this.path() || 'applications');

  protected readonly heading = computed(() => {
    if (this.path() !== 'queue') return 'Applications';
    return this.role() === 'officer' ? 'Review queue' : 'Approval queue';
  });
  protected readonly canSubmit = computed(() => hasPermission(this.role() as RoleId, PERMISSION.SUBMIT));
  protected readonly newLink = computed(() => linkTo(this.role(), 'service/svc-register'));

  protected readonly rows = computed(() => {
    const snapshot = this.state.repository.getState() as never;
    const vessels = (snapshot as unknown as { vessels: { id: string; name: string }[] }).vessels;
    return visibleApplications(snapshot, this.role() as RoleId).map(application => ({
      id: application.id,
      title: serviceTitle(application.serviceId ?? '') ?? '',
      vessel: vessels.find(item => item.id === application.vesselId)?.name || 'Pending vessel',
      status: application.status,
      tone: badgeType(application.status),
      link: linkTo(this.role(), `application/${application.id}`),
    }));
  });
}
