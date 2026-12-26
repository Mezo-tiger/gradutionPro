import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { DataTableComponent, TableRow } from '../../shared/data-table.component';
import { StateService } from '../../core/state/state.service';
import { ROLE, ROLE_CONFIG, RoleId } from '../../core/domain/domain';
import { organizationDetail } from '../../core/domain/admin';
import { badgeType, money } from '../../core/format';
import { badgeHtml, escapeHtml } from '../../core/markup';

// Ported from adminOrganizationsPage() and adminOrganizationPage() in assets/app.js: the companies with their status, and
// one company's users, vessels, applications and documents.
@Component({
  selector: 'app-admin-organizations',
  imports: [AppShellComponent, DataTableComponent],
  template: `
    <app-app-shell [role]="role" path="organizations">
      <div class="page-head"><div><p class="eyebrow">Platform configuration</p><h1>Organizations</h1><p>Companies with their verification status. Open one to see its users, vessels, applications and documents.</p></div></div>
      <section class="card">
        @if (rows().length) {
          <app-data-table [columns]="columns" [rows]="rows()" />
        } @else {
          <div class="table-wrap"><table data-enhance-table><thead><tr><th data-sort>Company</th><th>Registration</th><th>Status</th><th>Details</th></tr></thead><tbody></tbody></table></div>
        }
      </section>
    </app-app-shell>
  `,
})
export class AdminOrganizationsComponent {
  private readonly state = inject(StateService);
  protected readonly role = ROLE.ADMIN;
  protected readonly columns = [{ label: 'Company', sortable: true }, { label: 'Registration' }, { label: 'Status' }, { label: 'Details' }];

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly rows = computed<TableRow[]>(() => (this.snapshot()['organizations'] as { id: string; name: string; registrationNumber?: string; status?: string }[]).map(org => {
    const status = org.status || 'Active';
    return {
      cells: [
        { text: org.name, html: `<strong>${escapeHtml(org.name)}</strong>` },
        { text: org.registrationNumber || '', html: escapeHtml(org.registrationNumber || ''), cls: 'mono' },
        { text: status, html: badgeHtml(status, badgeType(status)) },
        { text: 'Open', html: `<a class="btn btn-secondary btn-sm" href="#/admin/organizations/${escapeHtml(org.id)}">Open</a>` },
      ],
    };
  }));
}

@Component({
  selector: 'app-admin-organization',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role" path="organizations">
      @if (detail(); as d) {
        <div class="page-head"><div><p class="eyebrow">Platform configuration</p><h1>{{ d.organization.name }}</h1><p>Registration {{ d.organization.registrationNumber || '' }} · {{ d.organization.status }}</p></div><div class="page-actions"><a class="btn btn-secondary" href="#/admin/organizations">Back</a></div></div>
        <div class="grid-2">
          <section class="card"><h2>Users</h2>@if (d.users.length) { <div class="data-list">@for (u of d.users; track u.id) { <div class="data-row"><strong>{{ u.name }}</strong><span>{{ roleLabel(u.role) }}</span></div> }</div> } @else { <p class="muted">None.</p> }</section>
          <section class="card"><h2>Vessels</h2>@if (d.vessels.length) { <div class="data-list">@for (v of d.vessels; track v.id) { <div class="data-row"><strong>{{ v.name }}</strong><span>{{ v.status }}</span></div> }</div> } @else { <p class="muted">None.</p> }</section>
        </div>
        <div class="grid-2">
          <section class="card"><h2>Applications</h2>@if (d.applications.length) { <div class="data-list">@for (a of d.applications; track a.id) { <div class="data-row"><strong>{{ a.id }}</strong><span>{{ a.status }}</span></div> }</div> } @else { <p class="muted">None.</p> }</section>
          <section class="card"><h2>Documents</h2>@if (d.documents.length) { <div class="data-list">@for (doc of d.documents; track doc.id) { <div class="data-row"><strong>{{ doc.name }}</strong><span>{{ doc.status }}</span></div> }</div> } @else { <p class="muted">None.</p> }</section>
        </div>
      } @else {
        <div class="page-head"><div><p class="eyebrow">Access control</p><h1>Page unavailable</h1><p>Organization not found.</p></div></div>
        <section class="card"><div class="empty-state"><h3>You do not have permission</h3><p>This route is restricted in the interface. Connected APIs must independently enforce the same authorization rules.</p><a class="btn btn-primary" href="#/admin/dashboard">Return to dashboard</a></div></section>
      }
    </app-app-shell>
  `,
})
export class AdminOrganizationComponent {
  private readonly state = inject(StateService);
  readonly id = input<string>('');
  protected readonly role = ROLE.ADMIN;

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly detail = computed(() => organizationDetail(this.snapshot() as never, this.id()) as never as {
    organization: { name: string; registrationNumber?: string; status: string };
    users: { id: string; name: string; role: string }[];
    vessels: { id: string; name: string; status: string }[];
    applications: { id: string; status: string }[];
    documents: { id: string; name: string; status: string }[];
  } | null);
  protected roleLabel(role: string): string {
    return ROLE_CONFIG[role as RoleId]?.label || role;
  }
}
