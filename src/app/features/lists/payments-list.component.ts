import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { DataTableComponent, TableRow } from '../../shared/data-table.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { ROLE, RoleId } from '../../core/domain/domain';
import { visibleInvoices } from '../../core/domain/dashboard';
import { visibleApplications } from '../../core/domain/visibility';
import { badgeType, linkTo, money } from '../../core/format';
import { badgeHtml, escapeHtml } from '../../core/markup';

// Ported from paymentsPage() in assets/app.js: the invoices of the role, their payments and waivers. Owners and companies
// can pay an outstanding invoice from here; the Manager creates and watches them. Paying is in the payment page.
@Component({
  selector: 'app-payments-list',
  imports: [AppShellComponent, DataTableComponent],
  template: `
    <app-app-shell [role]="role()" [path]="path()">
      <div class="page-head"><div><p class="eyebrow">Financial operations</p><h1>{{ heading() }}</h1><p>{{ description() }}</p></div></div>
      <div class="kpi-grid">
        <article class="kpi"><span class="kpi-label">Outstanding</span><strong class="kpi-value">{{ outstanding() }}</strong><div class="kpi-sub">Awaiting responsible party</div></article>
        <article class="kpi"><span class="kpi-label">Paid</span><strong class="kpi-value">{{ paid() }}</strong><div class="kpi-sub">Settled invoices</div></article>
        <article class="kpi"><span class="kpi-label">Waivers</span><strong class="kpi-value">{{ waivers() }}</strong><div class="kpi-sub">Documented decisions</div></article>
        <article class="kpi"><span class="kpi-label">Payment records</span><strong class="kpi-value">{{ paymentCount() }}</strong><div class="kpi-sub">Settlement history</div></article>
      </div>
      <section class="card">
        @if (rows().length) {
          <app-data-table [columns]="columns" [rows]="rows()" />
        } @else {
          <div class="table-wrap"><table data-enhance-table>
            <thead><tr><th data-sort>Invoice</th><th data-sort>Application</th><th data-sort>Responsible party</th><th data-sort>Amount</th><th data-sort>Status</th><th>Action</th></tr></thead>
            <tbody><tr><td colspan="6"><div class="empty-state"><h3>No invoices</h3><p>Invoices created for visible applications will appear here.</p></div></td></tr></tbody>
          </table></div>
        }
      </section>
    </app-app-shell>
  `,
})
export class PaymentsListComponent {
  private readonly state = inject(StateService);
  readonly role = input.required<Role>();
  // Set by the route: 'payments', 'invoices' or 'waivers'. All three show this page, as the source does.
  readonly path = input<string>('payments');

  protected readonly columns = [
    { label: 'Invoice', sortable: true }, { label: 'Application', sortable: true }, { label: 'Responsible party', sortable: true },
    { label: 'Amount', sortable: true }, { label: 'Status', sortable: true }, { label: 'Action' },
  ];

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  private readonly invoices = computed(() => visibleInvoices(this.snapshot() as never, this.role() as RoleId) as unknown as { id: string; applicationId: string; organizationId: string | null; ownerId: string | null; amount: number; status: string }[]);

  protected readonly heading = computed(() => (this.role() === ROLE.MANAGER ? 'Invoice management' : 'Invoices & payments'));
  protected readonly description = computed(() => (this.role() === ROLE.MANAGER ? 'Create and monitor invoices without acting as the payer.' : 'Only invoices assigned to this responsible party can be paid.'));
  protected readonly outstanding = computed(() => this.invoices().filter(item => item.status === 'Outstanding').length);
  protected readonly paid = computed(() => this.invoices().filter(item => item.status === 'Paid').length);
  protected readonly waivers = computed(() => (visibleApplications(this.snapshot() as never, this.role() as RoleId) as unknown as { waiver?: { approved: boolean } | null }[]).filter(item => item.waiver?.approved).length);
  private readonly payments = computed(() => {
    const ids = new Set(this.invoices().map(item => item.id));
    return (this.snapshot()['payments'] as { invoiceId: string }[]).filter(item => ids.has(item.invoiceId));
  });
  protected readonly paymentCount = computed(() => this.payments().length);

  protected readonly rows = computed<TableRow[]>(() => {
    const snap = this.snapshot();
    return this.invoices().map(invoice => {
      const party = invoice.organizationId
        ? (snap['organizations'] as { id: string; name: string }[]).find(item => item.id === invoice.organizationId)?.name
        : (snap['users'] as { ownerId?: string | null; name: string }[]).find(item => item.ownerId === invoice.ownerId)?.name;
      const payable = invoice.status === 'Outstanding' && (this.role() === ROLE.OWNER || this.role() === ROLE.COMPANY);
      const action = payable
        ? `<a class="btn btn-primary btn-sm" href="${linkTo(this.role(), `payment/${invoice.id}`)}">Pay invoice</a>`
        : `<a class="btn btn-secondary btn-sm" href="${linkTo(this.role(), `application/${invoice.applicationId}`)}">View record</a>`;
      return {
        cells: [
          { text: invoice.id, html: escapeHtml(invoice.id), cls: 'mono' },
          { text: invoice.applicationId, html: escapeHtml(invoice.applicationId), cls: 'mono' },
          { text: party ?? '', html: escapeHtml(party) },
          { text: money(invoice.amount) },
          { text: invoice.status, html: badgeHtml(invoice.status, badgeType(invoice.status)) },
          { text: payable ? 'Pay invoice' : 'View record', html: action },
        ],
      };
    });
  });
}
