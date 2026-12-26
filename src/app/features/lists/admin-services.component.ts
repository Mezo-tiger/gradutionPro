import { Component, computed, inject } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { DataTableComponent, TableRow } from '../../shared/data-table.component';
import { StateService } from '../../core/state/state.service';
import { DialogService } from '../../core/ui/dialog.service';
import { ROLE } from '../../core/domain/domain';
import { activeServices, findActiveService } from '../../core/domain/catalogue.state';
import { setServiceFee, setServiceStatus } from '../../core/domain/admin';
import { actorOf } from '../../core/domain/session';
import { badgeType, money } from '../../core/format';
import { badgeHtml, escapeHtml } from '../../core/markup';

// Ported from adminServicesPage(), adminFeesPage() and their dialogs in assets/app.js. Every service is listed, disabled
// ones too. A status or fee change needs a reason; a fee change creates a new version and never changes submitted
// applications.
@Component({
  selector: 'app-admin-services',
  imports: [AppShellComponent, DataTableComponent],
  template: `
    <app-app-shell [role]="role" path="services">
      <div class="page-head"><div><p class="eyebrow">Platform configuration</p><h1>Service management</h1><p>Disabled services are hidden from applicants and cannot be started. A status change needs a reason.</p></div></div>
      <section class="card"><app-data-table [columns]="columns" [rows]="rows()" (cellAction)="onAction($event)" /></section>
    </app-app-shell>
  `,
})
export class AdminServicesComponent {
  private readonly state = inject(StateService);
  private readonly dialog = inject(DialogService);
  protected readonly role = ROLE.ADMIN;
  protected readonly columns = [
    { label: 'Service', sortable: true }, { label: 'Category', sortable: true }, { label: 'Status' }, { label: 'Base fee' }, { label: 'Actions' },
  ];

  // Read again after each change, so the list shows the new status and fee.
  protected readonly rows = computed<TableRow[]>(() => {
    this.state.version();
    return activeServices.map(service => ({
      cells: [
        { text: service.title, html: `<strong>${escapeHtml(service.title)}</strong>` },
        { text: service.category, html: escapeHtml(service.category) },
        { text: service.status, html: badgeHtml(service.status, badgeType(service.status)) },
        { text: money(service.fee) },
        { text: 'Change status', cls: 'form-actions', html: `<button class="btn btn-secondary btn-sm" type="button" data-action="admin-service-status" data-id="${escapeHtml(service.id)}">Change status</button><button class="btn btn-secondary btn-sm" type="button" data-action="admin-fee" data-id="${escapeHtml(service.id)}">Change fee</button>` },
      ],
    }));
  });

  protected onAction(event: { action: string; id: string }): void {
    if (event.action === 'admin-fee') this.changeFee(event.id);
    if (event.action === 'admin-service-status') this.changeStatus(event.id);
  }

  private changeFee(serviceId: string): void {
    const service = findActiveService(serviceId);
    this.dialog.open({
      formType: 'admin-fee', title: 'Change fee', description: `${service?.title ?? ''}: this creates a new fee version. Submitted applications keep their fee.`,
      fields: [
        { kind: 'number', name: 'fee', label: 'New base fee (EGP)', required: true, min: '0', step: '1', value: String(service?.fee ?? 0) },
        { kind: 'date', name: 'effectiveFrom', label: 'Effective from' },
        { kind: 'textarea', name: 'reason', label: 'Reason', required: true, minlength: 8 },
      ],
      actionLabel: 'Create fee version',
      submit: data => this.state.mutate('Fee version created. Existing applications keep their fee.', next => {
        setServiceFee(next as never, { serviceId, fee: data['fee'], effectiveFrom: data['effectiveFrom'] || null, reason: data['reason'] } as never, actorOf(next as never) as never, new Date());
      }),
    });
  }

  private changeStatus(serviceId: string): void {
    const service = findActiveService(serviceId);
    this.dialog.open({
      formType: 'admin-service-status', title: 'Change service status', description: `${service?.title ?? ''}: a disabled service is hidden from applicants.`,
      fields: [
        { kind: 'select', name: 'status', label: 'Status', options: ['Active', 'Under Review', 'Disabled'], value: service?.status },
        { kind: 'textarea', name: 'reason', label: 'Reason', required: true, minlength: 8 },
      ],
      actionLabel: 'Save status',
      submit: data => this.state.mutate('Service status saved and recorded.', next => {
        setServiceStatus(next as never, serviceId, { status: data['status'], reason: data['reason'] }, actorOf(next as never) as never, new Date());
      }),
    });
  }
}

@Component({
  selector: 'app-admin-fees',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role" path="fees">
      <div class="page-head"><div><p class="eyebrow">Platform configuration</p><h1>Fee configuration</h1><p>A fee change creates a new version. Applications already submitted keep the fee that applied when they were submitted.</p></div></div>
      <section class="card">
        <div class="table-wrap"><table>
          <thead><tr><th>Version</th><th>Service</th><th>Previous</th><th>New</th><th>Effective</th><th>Reason</th></tr></thead>
          <tbody>
            @for (item of versions(); track item.version + item.serviceId) {
              <tr><td>{{ item.version }}</td><td>{{ serviceTitle(item.serviceId) }}</td><td>{{ money(item.previousFee) }}</td><td>{{ money(item.fee) }}</td><td>{{ item.effectiveFrom }}</td><td>{{ item.reason }}</td></tr>
            } @empty {
              <tr><td colspan="6" class="muted">No fee changes yet. Applications keep the fee they were submitted with.</td></tr>
            }
          </tbody>
        </table></div>
        <p class="meta">Placeholder tariff: these amounts are not an approved schedule. Government charges, inspection fees and VAT are fixed in the fee schedule until a governance screen exists.</p>
      </section>
    </app-app-shell>
  `,
})
export class AdminFeesComponent {
  private readonly state = inject(StateService);
  protected readonly role = ROLE.ADMIN;
  protected readonly money = money;

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly versions = computed(() => [...((this.snapshot()['configuration']?.feeVersions ?? []) as { version: number; serviceId: string; previousFee: number; fee: number; effectiveFrom: string; reason: string }[])].reverse());
  protected serviceTitle(serviceId: string): string {
    return findActiveService(serviceId)?.title || serviceId;
  }
}
