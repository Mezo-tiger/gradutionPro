import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { RoleId, STATUS, PERMISSION } from '../../core/domain/domain';
import { visibleApplications } from '../../core/domain/visibility';
import { approvalBlockers } from '../../core/domain/eligibility';
import { SERVICES } from '../../core/domain/catalogue.data';
import { canIssue } from '../../core/domain/issuance';
import { actorOf, canAct } from '../../core/domain/session';
import { documentsFor } from '../../core/domain/review';
import { serviceTitle } from '../../core/domain/dashboard';
import { badgeType, formatDate, linkTo, money } from '../../core/format';
import { resubmitAfterInfo } from '../../core/domain/app-actions';
import { createInvoice, authorizeWaiver } from '../../core/domain/dialog-actions';
import { uploadReplacement } from '../../core/domain/review';
import { DialogService } from '../../core/ui/dialog.service';

// Ported from applicationDetail(), applicationActions(), applicationDocumentsCard() and statusTrack() in assets/app.js.
// The buttons are shown as the source shows them for each role and stage. Their actions are connected in a later step;
// the links (payment, certificates) work now.
const TRACK = [STATUS.SUBMITTED, STATUS.UNDER_REVIEW, STATUS.RECOMMENDED, STATUS.AWAITING_PAYMENT, STATUS.PENDING_APPROVAL, STATUS.APPROVED, STATUS.ISSUED];

interface Doc { id: string; name: string; status: string; file?: { name: string } | null; version?: number; history?: unknown[]; replacement?: { reason?: string; deadline?: string } | null }
interface Invoice { id: string; status: string; amount: number }
interface App {
  id: string; status: string; serviceId?: string; vesselId: string | null; ownerId: string | null; organizationId: string | null;
  assignedOfficerId?: string | null; requiredDocumentsVerified: boolean; invoiceId: string | null; waiver: { approved: boolean } | null;
  recommendation: { decision: string; note: string; at: string } | null; managerDecision: string | null; renewal: unknown;
  timeline: { label: string; actor: string; at: string }[];
}

@Component({
  selector: 'app-application-detail',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" [path]="'application/' + id()">
      @if (application(); as a) {
        @if (reviewWorkspaceNeeded()) {
          <div class="page-head"><div><p class="eyebrow">Review workspace</p><h1>{{ title() }}</h1><p>The review workspace is ported in a later step.</p></div></div>
        } @else {
          <div class="page-head"><div><p class="eyebrow">Application record</p><h1>{{ title() }}</h1><p>{{ a.id }} · {{ vesselName() }}</p></div><div class="page-actions"><a class="btn btn-secondary" [href]="link('applications')">Back</a></div></div>
          <div class="status-track">
            @for (step of track; track step; let i = $index) {
              <div class="status-step" [class.done]="i < currentIndex()" [class.active]="i === currentIndex()">{{ step }}</div>
            }
          </div>
          <div class="grid-2">
            <section>
              <div class="card">
                <div class="card-head"><div><h2>Application summary</h2><p>Shared record visible across authorized handoffs</p></div><span class="badge badge-{{ tone(a.status) }}">{{ a.status }}</span></div>
                <div class="data-list">
                  <div class="data-row"><strong>Responsible party</strong><span>{{ responsibleParty() }}</span></div>
                  <div class="data-row"><strong>Assigned Officer</strong><span>{{ officerName() }}</span></div>
                  <div class="data-row"><strong>Mandatory documents</strong><span><span class="badge badge-{{ a.requiredDocumentsVerified ? 'success' : 'warning' }}">{{ a.requiredDocumentsVerified ? 'Verified' : 'Action required' }}</span></span></div>
                  <div class="data-row"><strong>Officer recommendation</strong><span>@if (a.recommendation) { <span class="badge badge-{{ a.recommendation.decision === 'approve' ? 'success' : 'danger' }}">{{ a.recommendation.decision === 'approve' ? 'Recommend approval' : 'Recommend rejection' }}</span> } @else { <span class="badge badge-neutral">Pending</span> }</span></div>
                  <div class="data-row"><strong>Financial clearance</strong><span><span class="badge badge-{{ tone(clearanceLabel()) }}">{{ clearanceLabel() }}</span></span></div>
                  <div class="data-row"><strong>Manager decision</strong><span>@if (a.managerDecision) { <span class="badge badge-{{ badgeTone(a.managerDecision) }}">{{ a.managerDecision }}</span> } @else { <span class="badge badge-neutral">Pending</span> }</span></div>
                  @if (certificateNumber(); as number) {
                    <div class="data-row"><strong>Issued certificate</strong><span class="mono">{{ number }}</span><a class="btn btn-secondary btn-sm" [href]="link('certificates')">Open</a></div>
                  }
                </div>
              </div>
              @if (documents().length) {
                <div class="card"><div class="card-head"><h2>Documents</h2></div>
                  <div class="data-list">
                    @for (doc of documents(); track doc.id) {
                      <div class="data-row">
                        <div><strong>{{ doc.name }}</strong><span class="meta">{{ doc.file ? doc.file.name + ' · version ' + (doc.version || 1) : 'No file on record' }}</span>
                          @if (doc.status === 'Needs replacement') { <p class="field-warning">{{ doc.replacement?.reason || 'Replacement requested' }}{{ doc.replacement?.deadline ? ' · upload by ' + doc.replacement?.deadline : '' }}</p> }
                          @if (doc.history?.length) { <span class="meta">{{ doc.history?.length }} earlier version(s) kept</span> }
                        </div>
                        <div><span class="badge badge-{{ tone(doc.status) }}">{{ doc.status }}</span></div>
                        @if (doc.status === 'Needs replacement' && isOwnerSide()) { <button class="btn btn-primary btn-sm" type="button" data-action="upload-replacement" [attr.data-id]="doc.id" (click)="uploadReplacement(doc.id)">Upload replacement</button> }
                      </div>
                    }
                  </div>
                </div>
              }
              <div class="card"><div class="card-head"><h2>Available actions</h2></div>
                @switch (actionKind()) {
                  @case ('respond') {
                    <div class="callout warning"><strong>Additional information required.</strong> Replace the requested document and resubmit to the assigned Officer.</div>
                    <div class="form-actions"><button class="btn btn-primary" type="button" data-action="respond-info" [attr.data-id]="a.id" (click)="respond(a.id)">Upload replacement &amp; resubmit</button></div>
                  }
                  @case ('pay') {
                    <div class="callout"><strong>Invoice {{ invoice()?.id }}</strong> is assigned to {{ responsibleParty() }}. Use the payment page to record the settlement outcome.</div>
                    @if (canPay()) { <div class="form-actions"><a class="btn btn-primary" [href]="link('payment/' + invoice()?.id)">Pay {{ money(invoice()?.amount) }}</a></div> }
                    @else { <p class="muted">Your access level cannot pay this invoice. The vessel account pays.</p> }
                  }
                  @case ('officer') {
                    <div class="callout"><strong>Officer authority:</strong> verify evidence, request information, and send a recommendation. Final approval, invoicing, waivers, and issuance are reserved for the Manager.</div>
                    <div class="form-actions"><button class="btn btn-secondary" type="button" data-action="request-info" [attr.data-id]="a.id">Request information</button><button class="btn btn-primary" type="button" data-action="recommend" [attr.data-id]="a.id">Send recommendation</button></div>
                  }
                  @case ('financial') {
                    <div class="callout"><strong>Financial path required.</strong> Create an invoice for the responsible party or record a documented waiver.</div>
                    <div class="form-actions"><button class="btn btn-secondary" type="button" data-action="create-invoice" [attr.data-id]="a.id" (click)="invoiceFee(a)">Create owner invoice</button><button class="btn btn-primary" type="button" data-action="open-waiver" [attr.data-id]="a.id" (click)="waiveFee(a.id)">Authorize fee waiver</button></div>
                  }
                  @case ('decide') {
                    <div class="callout" [class.warning]="blockers().length > 0"><strong>{{ blockers().length ? 'Approval is blocked.' : 'Ready for final decision.' }}</strong> {{ blockers().length ? 'Resolve the items below before approving.' : 'The Officer recommendation and financial clearance remain visible in this record.' }}
                      @if (blockers().length) { <ul class="blocker-list">@for (item of blockers(); track item) { <li>{{ item }}</li> }</ul> }
                    </div>
                    <div class="form-actions"><button class="btn btn-danger" type="button" data-action="manager-reject" [attr.data-id]="a.id">Reject</button><button class="btn btn-primary" type="button" data-action="manager-approve" [attr.data-id]="a.id" [disabled]="blockers().length > 0">Approve application</button></div>
                  }
                  @case ('issue') {
                    <div class="callout"><strong>Approved.</strong> Certificate issuance is a separate controlled action.</div>
                    <div class="form-actions"><button class="btn btn-primary" type="button" data-action="issue" [attr.data-id]="a.id" [disabled]="!canIssueNow()">Authorize certificate issuance</button></div>
                  }
                  @default {
                    <div class="callout"><strong>Current stage:</strong> {{ a.status }}. No additional action is available to this role at this stage.</div>
                  }
                }
              </div>
            </section>
            <aside>
              <div class="card"><div class="card-head"><h2>Application history</h2></div>
                @if (a.timeline.length) {
                  <div class="timeline">@for (item of timeline(); track $index) { <div class="timeline-item"><strong>{{ item.label }}</strong><span>{{ item.actor }} · {{ date(item.at) }}</span></div> }</div>
                } @else { <div class="empty-state"><h3>No activity yet</h3><p>Workflow events will appear here.</p></div> }
              </div>
              <div class="card"><div class="card-head"><h2>Officer recommendation</h2></div>
                @if (a.recommendation; as r) {
                  <p><strong>{{ r.decision === 'approve' ? 'Recommend approval' : 'Recommend rejection' }}</strong></p><p class="muted">{{ r.note }}</p><p class="small muted">{{ date(r.at) }}</p>
                } @else { <div class="empty-state"><h3>Not submitted</h3><p>The assigned Officer has not submitted a recommendation.</p></div> }
              </div>
            </aside>
          </div>
        }
      } @else {
        <div class="page-head"><div><p class="eyebrow">Access control</p><h1>Page unavailable</h1><p>This application is outside your authorized record scope.</p></div></div>
        <section class="card"><div class="empty-state"><h3>You do not have permission</h3><p>This route is restricted in the interface. Connected APIs must independently enforce the same authorization rules.</p><a class="btn btn-primary" [href]="link('dashboard')">Return to dashboard</a></div></section>
      }
    </app-app-shell>
  `,
})
export class ApplicationDetailComponent {
  private readonly state = inject(StateService);
  private readonly dialog = inject(DialogService);
  readonly role = input.required<Role>();
  readonly id = input<string>('');

  protected readonly track = TRACK;
  protected readonly date = formatDate;
  protected readonly money = money;
  protected readonly link = (path: string) => linkTo(this.role(), path);
  protected readonly tone = badgeType;
  protected readonly badgeTone = (decision: string) => (decision === 'approve' ? 'success' : 'danger');

  private readonly snapshot = computed(() => (this.state.version(), this.state.repository.getState()) as never as Record<string, unknown> & { invoices: Invoice[]; certificates: { applicationId: string; number: string }[]; vessels: { id: string; name: string }[]; users: { id: string; name: string; ownerId?: string | null }[]; organizations: { id: string; name: string }[]; applications: App[] });

  protected readonly application = computed<App | null>(() => {
    const found = visibleApplications(this.snapshot() as never, this.role() as RoleId).find(item => item.id === this.id());
    return found ? (found as unknown as App) : null;
  });

  // Officers and managers see a review workspace for a new application. That page is not ported yet.
  protected readonly reviewWorkspaceNeeded = computed(() => {
    const a = this.application();
    return Boolean(a) && (this.role() === 'officer' || this.role() === 'manager') && !a!.renewal;
  });

  protected readonly title = computed(() => serviceTitle(this.serviceOf()) || 'Application');
  protected readonly vesselName = computed(() => this.snapshot().vessels.find(item => item.id === this.application()?.vesselId)?.name || 'Vessel pending');
  protected readonly officerName = computed(() => this.snapshot().users.find(item => item.id === this.application()?.assignedOfficerId)?.name || 'Unassigned');
  protected readonly responsibleParty = computed(() => {
    const a = this.application();
    if (!a) return '';
    if (a.organizationId) return this.snapshot().organizations.find(item => item.id === a.organizationId)?.name || a.organizationId;
    return this.snapshot().users.find(item => item.ownerId === a.ownerId)?.name || a.ownerId || '';
  });
  protected readonly invoice = computed(() => this.snapshot().invoices.find(item => item.id === this.application()?.invoiceId) ?? null);
  protected readonly clearanceLabel = computed(() => {
    const a = this.application();
    if (a?.waiver?.approved) return 'Fee waived';
    const invoice = this.invoice();
    return invoice ? invoice.status : 'Not created';
  });
  protected readonly certificateNumber = computed(() => this.snapshot().certificates.find(item => item.applicationId === this.id())?.number ?? null);
  protected readonly documents = computed(() => documentsFor(this.snapshot() as never, this.id()) as unknown as Doc[]);
  protected readonly timeline = computed(() => this.application()?.timeline ?? []);
  protected readonly currentIndex = computed(() => TRACK.indexOf(this.application()?.status as never));
  protected readonly blockers = computed(() => (this.application() ? approvalBlockers(this.application() as never, this.snapshot() as never) : []));
  // A renewal is issued from its own state, once no blocker is left. Other applications use the issuance rule.
  protected readonly canIssueNow = computed(() => {
    const a = this.application();
    if (!a) return false;
    if (a.renewal) return (a.renewal as { state: string }).state === 'Approved' && this.blockers().length === 0;
    return canIssue(a as never, this.snapshot() as never);
  });
  protected readonly canPay = computed(() => canAct(this.snapshot() as never, PERMISSION.PAY));
  protected readonly isOwnerSide = computed(() => ['owner', 'company', 'agent'].includes(this.role()));

  // Which action block the source shows for this role and stage (applicationActions).
  protected readonly actionKind = computed(() => {
    const a = this.application();
    const role = this.role();
    if (!a) return 'none';
    const invoice = this.invoice();
    if ((role === 'owner' || role === 'company') && a.status === STATUS.INFO_REQUIRED) return 'respond';
    if ((role === 'owner' || role === 'company') && invoice?.status === 'Outstanding') return 'pay';
    if (role === 'officer' && ([STATUS.SUBMITTED, STATUS.RESUBMITTED, STATUS.UNDER_REVIEW] as string[]).includes(a.status)) return 'officer';
    if (role === 'manager' && a.status === STATUS.RECOMMENDED && !invoice && !a.waiver) return 'financial';
    if (role === 'manager' && ([STATUS.PAID, STATUS.PENDING_APPROVAL, STATUS.RECOMMENDED] as string[]).includes(a.status) && (invoice?.status === 'Paid' || a.waiver?.approved) && !a.managerDecision) return 'decide';
    if (role === 'manager' && a.status === STATUS.APPROVED) return 'issue';
    return 'default';
  });

  // The replacement and resubmission, as the source runs it. The state is changed, the message is shown, the page redraws.
  protected respond(applicationId: string): void {
    this.state.mutate('Replacement document uploaded and application resubmitted.', next => {
      resubmitAfterInfo(next as never, applicationId, actorOf(next as never) as never, new Date());
    });
  }

  // The owner's replacement upload. The file is checked by the rules (format, size, deadline) before it is kept.
  protected uploadReplacement(documentId: string): void {
    this.dialog.open({
      formType: 'upload-replacement', title: 'Upload replacement',
      description: 'PDF, JPG or PNG, up to 10 MB. The previous version stays in the document history.',
      fields: [{ kind: 'file', name: 'file', label: 'New file', required: true, accept: '.pdf,.jpg,.jpeg,.png' }],
      actionLabel: 'Upload',
      submit: (_data, files) => {
        const file = files['file'];
        return this.state.mutate('Replacement uploaded. The officer will review it.', next => {
          uploadReplacement(next as never, documentId, { file: file ? { name: file.name, size: file.size, type: file.type } : null }, actorOf(next as never) as never, new Date());
        });
      },
    });
  }

  // The invoice dialog, with the fee of the service as the amount, as the source offers it.
  protected invoiceFee(a: App): void {
    const fee = (this.snapshot().applications.find(item => item.id === a.id) as unknown as { serviceId?: string })?.serviceId;
    const service = SERVICES.find(item => item.id === fee);
    this.dialog.open({
      formType: 'create-invoice', title: 'Create responsible-party invoice',
      description: 'The invoice is assigned to the actual vessel Owner or Company.',
      fields: [
        { kind: 'number', name: 'amount', label: 'Amount', required: true, min: '0.001', step: '0.001', value: String(service?.fee || 85) },
        { kind: 'textarea', name: 'note', label: 'Invoice note', required: true, value: `Service fee for ${a.id}` },
      ],
      actionLabel: 'Create invoice',
      submit: (data) => this.state.mutate('Invoice created for the responsible Owner or Company.', next => {
        createInvoice(next as never, a.id, { amount: data['amount'], note: data['note'] }, actorOf(next as never) as never, new Date(), money);
      }),
    });
  }

  protected waiveFee(applicationId: string): void {
    this.dialog.open({
      formType: 'waiver', title: 'Authorize fee waiver',
      description: 'A documented reason is mandatory and will be retained in application history and audit.',
      fields: [{ kind: 'textarea', name: 'reason', label: 'Waiver reason', required: true, minlength: 12 }],
      actionLabel: 'Authorize waiver',
      submit: (data) => this.state.mutate('Fee waiver authorized and added to the audit log.', next => {
        authorizeWaiver(next as never, applicationId, data['reason'], actorOf(next as never) as never, new Date());
      }),
    });
  }

  protected serviceOf(): string {
    return this.application()?.serviceId ?? '';
  }
  protected readonly actor = computed(() => actorOf(this.snapshot() as never));
}
