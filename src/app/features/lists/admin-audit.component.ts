import { Component, computed, inject } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { DataTableComponent, TableRow } from '../../shared/data-table.component';
import { StateService } from '../../core/state/state.service';
import { ROLE } from '../../core/domain/domain';
import { auditLog } from '../../core/domain/admin';
import { actorOf } from '../../core/domain/session';
import { escapeHtml } from '../../core/markup';

// Ported from adminAuditPage() in assets/app.js: the system audit log, the latest 200 entries first, read-only.
@Component({
  selector: 'app-admin-audit',
  imports: [AppShellComponent, DataTableComponent],
  template: `
    <app-app-shell [role]="role" path="audit">
      <div class="page-head"><div><p class="eyebrow">Traceability</p><h1>System audit log</h1><p>Read-only. Every change to roles, fees, services and accounts is recorded with the actor, the object, the time and the reason.</p></div></div>
      <section class="card">
        @if (rows().length) {
          <app-data-table [columns]="columns" [rows]="rows()" />
        } @else {
          <div class="table-wrap"><table data-enhance-table>
            <thead><tr><th data-sort>When (UTC)</th><th data-sort>Actor</th><th data-sort>Action</th><th>Object</th><th>Reason</th></tr></thead>
            <tbody><tr><td colspan="5" class="muted">No entries yet.</td></tr></tbody>
          </table></div>
        }
      </section>
    </app-app-shell>
  `,
})
export class AdminAuditComponent {
  private readonly state = inject(StateService);
  protected readonly role = ROLE.ADMIN;
  protected readonly columns = [
    { label: 'When (UTC)', sortable: true }, { label: 'Actor', sortable: true }, { label: 'Action', sortable: true },
    { label: 'Object' }, { label: 'Reason' },
  ];

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });

  protected readonly rows = computed<TableRow[]>(() => {
    const snap = this.snapshot();
    const entries = (auditLog(snap as never, actorOf(snap as never) as never) as unknown as { at: string; actorId: string; action: string; entity: string; reason?: string }[]).slice(-200).reverse();
    return entries.map(entry => {
      const who = (snap['users'] as { id: string; name: string }[]).find(item => item.id === entry.actorId)?.name || entry.actorId;
      const when = entry.at.slice(0, 16).replace('T', ' ');
      return {
        cells: [
          { text: when, html: escapeHtml(when) },
          { text: who, html: escapeHtml(who) },
          { text: entry.action, html: escapeHtml(entry.action) },
          { text: entry.entity, html: escapeHtml(entry.entity), cls: 'mono' },
          { text: entry.reason || '', html: escapeHtml(entry.reason || '') },
        ],
      };
    });
  });
}
