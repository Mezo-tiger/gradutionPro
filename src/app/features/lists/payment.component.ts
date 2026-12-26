import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { visibleInvoices } from '../../core/domain/dashboard';
import { payInvoice } from '../../core/domain/workflow';
import { addTimeline } from '../../core/domain/app-actions';
import { actorOf } from '../../core/domain/session';
import { linkTo, money } from '../../core/format';
import { nextId } from '../../core/domain/ids';

// Ported from paymentPage() and the payment handler in assets/app.js. A test outcome is recorded; no card or bank
// details are collected. Only the vessel's Owner or Company can pay, and only for an invoice on its own account.
@Component({
  selector: 'app-payment',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" [path]="'payment/' + id()">
      @if (invoice(); as inv) {
        <div class="page-head"><div><p class="eyebrow">Secure payment</p><h1>Pay outstanding invoice</h1><p>{{ inv.id }} · {{ money(inv.amount) }}</p></div><div class="page-actions"><a class="btn btn-secondary" [href]="link('payments')">Back</a></div></div>
        <div class="grid-2">
          <form class="card form-grid" data-form="payment" [attr.data-id]="inv.id" (submit)="onSubmit($event, inv.id)">
            <div class="callout warning field full"><strong>Payment gateway connection required.</strong> This frontend records a non-financial test outcome only and never collects card or banking credentials.</div>
            <div class="field full"><label>Payment method</label>
              <select name="method"><option>Government payment gateway</option><option>Bank transfer reference</option></select>
            </div>
            <div class="field full"><label>Confirmation</label>
              <label class="choice"><span><input type="checkbox" name="confirm" required> I understand that a live settlement requires the connected government payment gateway.</span></label>
            </div>
            <div class="form-actions field full"><button class="btn btn-primary" type="submit">Record payment outcome</button></div>
          </form>
          <aside class="card">
            <div class="card-head"><h2>Invoice summary</h2></div>
            <div class="data-list">
              <div class="data-row"><strong>Application</strong><span class="mono">{{ inv.applicationId }}</span></div>
              <div class="data-row"><strong>Responsible party</strong><span>{{ party(inv) }}</span></div>
              <div class="data-row"><strong>Total</strong><span><strong>{{ money(inv.amount) }}</strong></span></div>
            </div>
          </aside>
        </div>
      } @else {
        <div class="page-head"><div><p class="eyebrow">Access control</p><h1>Page unavailable</h1><p>This invoice is not assigned to your account or organization.</p></div></div>
        <section class="card"><div class="empty-state"><h3>You do not have permission</h3><p>This route is restricted in the interface. Connected APIs must independently enforce the same authorization rules.</p><a class="btn btn-primary" [href]="link('dashboard')">Return to dashboard</a></div></section>
      }
    </app-app-shell>
  `,
})
export class PaymentComponent {
  private readonly state = inject(StateService);
  private readonly router = inject(Router);
  readonly role = input.required<Role>();
  // Bound from the route: the invoice id in the link.
  readonly id = input<string>('');
  protected readonly money = money;
  protected link(path: string): string {
    return linkTo(this.role(), path);
  }

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, unknown> & { invoices: { id: string; applicationId: string; organizationId: string | null; ownerId: string | null; amount: number }[]; organizations: { id: string; name: string }[]; users: { name: string; ownerId?: string | null }[] };
  });

  protected readonly invoice = computed(() => {
    const found = visibleInvoices(this.snapshot() as never, this.role() as never).find(item => item.id === this.id());
    return found ? (found as unknown as { id: string; applicationId: string; organizationId: string | null; ownerId: string | null; amount: number }) : null;
  });

  protected party(inv: { organizationId: string | null; ownerId: string | null }): string {
    const snap = this.snapshot();
    return (inv.organizationId ? snap.organizations.find(item => item.id === inv.organizationId)?.name : snap.users.find(item => item.ownerId === inv.ownerId)?.name) ?? '';
  }

  protected onSubmit(event: Event, invoiceId: string): void {
    event.preventDefault();
    const invoice = this.snapshot().invoices.find(item => item.id === invoiceId);
    const ok = this.state.mutate('Payment recorded for the invoice.', next => {
      const actor = actorOf(next as never);
      payInvoice(next as never, invoiceId, actor as never, new Date());
      const application = (next['applications'] as { id: string; timeline: { label: string; actor: string; at: string }[] }[]).find(item => item.id === invoice?.applicationId);
      if (application) addTimeline(application, `Invoice ${invoiceId} paid`, (actor.name ?? ''), new Date());
      (next['notifications'] as unknown[]).push({ id: nextId('not', next['notifications'] as never), role: 'manager', title: 'Invoice paid', body: `${invoiceId} was paid by the responsible party.`, read: false });
    });
    // The router takes a path, not a hash link.
    if (ok && invoice) this.router.navigateByUrl(`/${this.role()}/application/${invoice.applicationId}`);
  }
}
