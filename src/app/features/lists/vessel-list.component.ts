import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { DataTableComponent, TableRow } from '../../shared/data-table.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { RoleId } from '../../core/domain/domain';
import { visibleVessels } from '../../core/domain/visibility';
import { badgeType, linkTo } from '../../core/format';
import { escapeHtml, badgeHtml } from '../../core/markup';

// Ported from vesselList() in assets/app.js: the vessels the role may see, in a sortable, searchable table.
@Component({
  selector: 'app-vessel-list',
  imports: [AppShellComponent, DataTableComponent],
  template: `
    <app-app-shell [role]="role()" path="vessels">
      <div class="page-head"><div><p class="eyebrow">Registry</p><h1>{{ heading() }}</h1><p>Open a vessel to review its registration, certificate, inspection, and service history.</p></div></div>
      <section class="card">
        <app-data-table [columns]="columns" [rows]="rows()" />
      </section>
    </app-app-shell>
  `,
})
export class VesselListComponent {
  private readonly state = inject(StateService);
  readonly role = input.required<Role>();

  protected readonly heading = computed(() => (this.role() === 'company' ? 'My fleet' : this.role() === 'owner' ? 'My vessels' : 'Vessel records'));
  protected readonly columns = [
    { label: 'Vessel', sortable: true }, { label: 'IMO', sortable: true }, { label: 'Registration', sortable: true },
    { label: 'Responsible party', sortable: true }, { label: 'Status', sortable: true }, { label: 'Action' },
  ];

  protected readonly rows = computed<TableRow[]>(() => {
    const state = this.state.repository.getState() as unknown as Record<string, unknown>;
    const role = this.role() as RoleId;
    const vessels = visibleVessels(state as never, role) as unknown as { id: string; name: string; type: string; imo: string; registration: string; status: string; ownerId: string | null; organizationId: string | null }[];
    const organizations = state['organizations'] as { id: string; name: string }[];
    const users = state['users'] as { name: string; ownerId?: string | null }[];
    return vessels.map(vessel => {
      const party = vessel.organizationId ? organizations.find(item => item.id === vessel.organizationId)?.name : users.find(item => item.ownerId === vessel.ownerId)?.name;
      return {
        cells: [
          { text: vessel.name + vessel.type, html: `<strong>${escapeHtml(vessel.name)}</strong><div class="small muted">${escapeHtml(vessel.type)}</div>` },
          { text: vessel.imo, html: escapeHtml(vessel.imo), cls: 'mono' },
          { text: vessel.registration, html: escapeHtml(vessel.registration), cls: 'mono' },
          { text: party ?? '', html: escapeHtml(party) },
          { text: vessel.status, html: badgeHtml(vessel.status, badgeType(vessel.status)) },
          { text: 'View vessel', html: `<a class="btn btn-secondary btn-sm" href="${linkTo(role, `vessel/${vessel.id}`)}">View vessel</a>` },
        ],
      };
    });
  });
}
