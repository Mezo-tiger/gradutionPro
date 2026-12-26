import { Component, computed, inject, input, signal } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { ROLE, STATUS } from '../../core/domain/domain';
import { approvalBlockers } from '../../core/domain/eligibility';
import { checklistFor, documentsFor, addInternalNote, ReviewState } from '../../core/domain/review';
import { actorOf } from '../../core/domain/session';
import { visibleApplications } from '../../core/domain/visibility';
import { serviceTitle } from '../../core/domain/dashboard';
import { badgeType, formatDate, linkTo, money } from '../../core/format';
import { ToastService } from '../../core/ui/toast.service';
import { recommendApplication, reviewDocument } from '../../core/domain/review';
import { approveByManager } from '../../core/domain/app-actions';
import { requestInformation } from '../../core/domain/dialog-actions';
import { managerReject, returnToOfficer, REJECTION_CATEGORIES } from '../../core/domain/review';
import { rejectRenewal } from '../../core/domain/workflow';
import { DialogService } from '../../core/ui/dialog.service';

// Ported from reviewWorkspace() in assets/app.js: the workspace an Officer or a Manager uses for every application.
// The tabs switch the view (as the source does), the decision panel shows the role's options, and internal notes can be saved.
// The decision buttons are shown as the source shows them; their actions are connected in the next step.
const TRACK = [STATUS.SUBMITTED, STATUS.UNDER_REVIEW, STATUS.RECOMMENDED, STATUS.AWAITING_PAYMENT, STATUS.PENDING_APPROVAL, STATUS.APPROVED, STATUS.ISSUED];
const TABS: [string, string][] = [['overview', 'Overview'], ['vessel', 'Vessel'], ['documents', 'Documents'], ['history', 'History']];
const CLOSED = [STATUS.REJECTED, STATUS.CANCELLED, STATUS.ISSUED, STATUS.EXPIRED];

@Component({
  selector: 'app-review-workspace',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" [path]="'application/' + id()">
      @if (application(); as a) {
        <div class="page-head"><div><p class="eyebrow">Application review</p><h1>{{ serviceName() || 'Application' }}</h1><p>{{ a.id }} · {{ vesselName() }}</p></div><div class="page-actions"><a class="btn btn-secondary" [href]="link('queue')">Back</a></div></div>
        <div class="status-track">
          @for (step of track; track step; let i = $index) {
            <div class="status-step" [class.done]="i < currentIndex()" [class.active]="i === currentIndex()">{{ step }}</div>
          }
        </div>
        <div class="review-layout" style="display:grid;grid-template-columns:minmax(0,65fr) minmax(0,35fr);gap:18px;align-items:start">
          <section class="card">
            <div class="filter-chips" role="tablist" aria-label="Review sections">
              @for (tab of tabs; track tab[0]) {
                <button class="filter-chip" [class.active]="view() === tab[0]" type="button" role="tab" [attr.aria-selected]="view() === tab[0]" data-action="review-tab" [attr.data-tab]="tab[0]" (click)="view.set(tab[0])">{{ tab[1] }}</button>
              }
            </div>
            <div style="margin-top:14px">
              @switch (view()) {
                @case ('overview') {
                  <div class="data-list">
                    <div class="data-row"><strong>Service</strong><span>{{ serviceName() }}</span></div>
                    <div class="data-row"><strong>Responsible party</strong><span>{{ responsibleParty() }}</span></div>
                    <div class="data-row"><strong>Submitted</strong><span>{{ submittedOn() }}</span></div>
                    <div class="data-row"><strong>Fee at submission</strong><span>{{ a.feeSnapshot ? money(a.feeSnapshot.total) : 'Not recorded' }}</span></div>
                    <div class="data-row"><strong>Documents verified</strong><span>{{ check().documents.verified }} of {{ check().documents.total }}</span></div>
                    <div class="data-row"><strong>Inspection</strong><span>{{ inspectionStatus() }}</span></div>
                  </div>
                }
                @case ('vessel') {
                  @if (vessel(); as v) {
                    <div class="data-list">
                      <div class="data-row"><strong>Name</strong><span>{{ v.name }}</span></div>
                      <div class="data-row"><strong>IMO</strong><span class="mono">{{ v.imo }}</span></div>
                      <div class="data-row"><strong>Type</strong><span>{{ v.type || '' }}</span></div>
                      <div class="data-row"><strong>Gross / net tonnage</strong><span>{{ v.grossTonnage ?? '—' }} / {{ v.netTonnage ?? '—' }}</span></div>
                      <div class="data-row"><strong>Flag</strong><span>{{ v.flag || '—' }}</span></div>
                      <div class="data-row"><strong>Built</strong><span>{{ v.yearBuilt ?? '—' }}</span></div>
                    </div>
                  } @else {
                    <p class="muted">No vessel record is linked to this application.</p>
                  }
                }
                @case ('documents') {
                  @if (documents().length) {
                    <div class="data-list">
                      @for (doc of documents(); track doc.id) {
                        <div class="data-row">
                          <div><strong>{{ doc.name }}</strong><span class="meta">{{ doc.file ? doc.file.name : 'No file on record' }}{{ doc.replacement ? ' · replacement due ' + doc.replacement.deadline : '' }}</span></div>
                          <div><span class="badge badge-{{ tone(doc.status) }}">{{ doc.status }}</span></div>
                          @if (isOfficer() && open() && doc.status !== 'Verified') {
                            <div class="form-actions"><button class="btn btn-primary btn-sm" type="button" data-action="doc-approve" [attr.data-id]="doc.id" (click)="approveDocument(doc.id)">Approve</button><button class="btn btn-secondary btn-sm" type="button" data-action="doc-reject" [attr.data-id]="doc.id" (click)="rejectDocument(doc.id)">Reject</button><button class="btn btn-secondary btn-sm" type="button" data-action="doc-replace" [attr.data-id]="doc.id" (click)="requestReplacement(doc.id)">Request replacement</button></div>
                          }
                        </div>
                      }
                    </div>
                  } @else {
                    <p class="muted">No documents are attached to this application.</p>
                  }
                }
                @default {
                  @if (a.timeline.length) {
                    <div class="timeline">@for (item of a.timeline; track $index) { <div class="timeline-item"><strong>{{ item.label }}</strong><span>{{ item.actor }} · {{ date(item.at) }}</span></div> }</div>
                  } @else { <div class="empty-state"><h3>No activity yet</h3><p>Workflow events will appear here.</p></div> }
                }
              }
            </div>
          </section>
          <aside class="card" aria-label="Decision panel">
            <div class="card-head"><h2>Decision</h2><span class="badge badge-{{ tone(a.status) }}">{{ a.status }}</span></div>
            @if (!open()) {
              <div class="callout">This application is closed: <span class="badge badge-{{ tone(a.status) }}">{{ a.status }}</span></div>
            } @else if (isOfficer()) {
              @if (a.recommendation; as r) {
                <div class="callout"><strong>Your recommendation:</strong> {{ r.decision === 'approve' ? 'approval' : 'rejection (' + r.category + ')' }}. The Manager now decides. This is not final.</div>
              }
              <div class="data-list">
                <div class="data-row"><strong>Documents verified</strong><span>{{ check().documents.verified }} of {{ check().documents.total }}</span></div>
                @for (item of check().blockers; track item) { <div class="data-row"><strong>Blocked</strong><span>{{ item }}</span></div> }
              </div>
              <div class="form-actions" style="flex-direction:column;align-items:stretch">
                <button class="btn btn-primary" type="button" data-action="officer-recommend-approve" [attr.data-id]="a.id" [disabled]="!(check().complete && !a.recommendation)" (click)="recommendApprove(a.id)">Send to manager for approval</button>
                <p class="meta">{{ check().complete ? 'Next: the Manager decides.' : 'Verify every document and clear all blockers to enable this.' }}</p>
                <button class="btn btn-secondary" type="button" data-action="request-info" [attr.data-id]="a.id" (click)="askForInformation(a.id)">Request information</button>
                <button class="btn btn-secondary" type="button" data-action="officer-recommend-reject" [attr.data-id]="a.id" (click)="recommendRejection(a.id)">Recommend rejection</button>
                <p class="meta">Recommending rejection sends it to the Manager. The applicant is not rejected until the Manager confirms.</p>
              </div>
            } @else {
              @if (a.recommendation; as r) {
                <div class="callout"><strong>Officer recommends {{ r.decision === 'approve' ? 'approval' : 'rejection: ' + r.category }}.</strong> {{ r.note || '' }}</div>
              } @else {
                <div class="callout warning">No officer recommendation yet.</div>
              }
              <div class="data-list">
                <div class="data-row"><strong>Documents verified</strong><span>{{ check().documents.verified }} of {{ check().documents.total }}</span></div>
                @for (item of check().blockers; track item) { <div class="data-row"><strong>Blocked</strong><span>{{ item }}</span></div> }
              </div>
              <div class="form-actions" style="flex-direction:column;align-items:stretch">
                <button class="btn btn-primary" type="button" data-action="manager-approve" [attr.data-id]="a.id" [disabled]="blockers().length > 0" (click)="managerApprove(a.id)">Approve application</button>
                <p class="meta">{{ blockers().length ? blockers().join(' ') : 'After approval, the certificate is issued as a separate action.' }}</p>
                <button class="btn btn-secondary" type="button" data-action="manager-reject" [attr.data-id]="a.id" (click)="rejectWithReason(a.id)">Reject with reason</button>
                <button class="btn btn-secondary" type="button" data-action="return-officer" [attr.data-id]="a.id" (click)="returnApplication(a.id)">Return to officer</button>
              </div>
            }
            <div class="card-head" style="margin-top:18px"><h2>Internal notes</h2></div>
            @if (notes().length) {
              <div class="data-list">@for (note of notes(); track $index) { <div class="data-row"><div><strong>{{ note.actorName }}</strong><span class="meta">{{ note.at.slice(0, 16).replace('T', ' ') }}</span><p>{{ note.text }}</p></div></div> }</div>
            } @else {
              <p class="muted">No internal notes yet.</p>
            }
            @if (open()) {
              <form class="form-grid" data-form="internal-note" [attr.data-id]="a.id" (submit)="saveNote($event)">
                <div class="field full"><label>Internal note (staff only)</label><textarea name="text" required></textarea></div>
                <div class="form-actions field full"><button class="btn btn-secondary" type="submit">Save note</button></div>
              </form>
            }
          </aside>
        </div>
      } @else {
        <div class="page-head"><div><p class="eyebrow">Access control</p><h1>Page unavailable</h1><p>This application is outside your authorized record scope.</p></div></div>
        <section class="card"><div class="empty-state"><h3>You do not have permission</h3><p>This route is restricted in the interface. Connected APIs must independently enforce the same authorization rules.</p><a class="btn btn-primary" [href]="link('dashboard')">Return to dashboard</a></div></section>
      }
    </app-app-shell>
  `,
})
export class ReviewWorkspaceComponent {
  private readonly state = inject(StateService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(DialogService);
  readonly role = input.required<Role>();
  readonly id = input<string>('');

  protected readonly track = TRACK;
  protected readonly tabs = TABS;
  protected readonly date = formatDate;
  protected readonly money = money;
  protected readonly tone = badgeType;
  protected readonly link = (path: string) => linkTo(this.role(), path);
  protected readonly view = signal('overview');
  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as unknown as ReviewState & Record<string, unknown>;
  });

  protected readonly application = computed(() => {
    const found = visibleApplications(this.snapshot() as never, this.role()).find(item => item.id === this.id());
    return found ? (found as never as ReviewApp) : null;
  });
  protected readonly isOfficer = computed(() => this.role() === ROLE.OFFICER);
  protected readonly open = computed(() => {
    const a = this.application();
    return Boolean(a) && !CLOSED.includes(a!.status as never);
  });
  protected readonly currentIndex = computed(() => TRACK.indexOf(this.application()?.status as never));
  protected readonly serviceName = computed(() => serviceTitle(this.application()?.serviceId ?? '') ?? '');
  protected readonly vesselName = computed(() => {
    const v = this.vessel();
    return v?.name || 'Vessel pending';
  });
  protected readonly vessel = computed(() => {
    const a = this.application();
    return ((this.snapshot()['vessels'] as unknown) as ReviewVessel[]).find(item => item.id === a?.vesselId) ?? null;
  });
  protected readonly responsibleParty = computed(() => {
    const a = this.application();
    if (!a) return '';
    const snap = this.snapshot() as unknown as { organizations: { id: string; name: string }[]; users: { name: string; ownerId?: string | null }[] };
    if (a.organizationId) return snap.organizations.find(item => item.id === a.organizationId)?.name || a.organizationId;
    return snap.users.find(item => item.ownerId === a.ownerId)?.name || a.ownerId || '';
  });
  protected readonly submittedOn = computed(() => this.application()?.timeline.at(-1)?.at?.slice(0, 10) || '');
  protected readonly inspectionStatus = computed(() => {
    const a = this.application();
    const inspections = this.snapshot()['inspections'] as { applicationId: string | null; status: string }[];
    return inspections.find(item => item.applicationId === a?.id)?.status || 'Not required';
  });
  protected readonly documents = computed(() => (this.application() ? documentsFor(this.snapshot(), this.application()!.id) as never as ReviewDoc[] : []));
  protected readonly check = computed(() => (this.application() ? checklistFor(this.snapshot(), this.application() as never) : { documents: { verified: 0, total: 0 }, blockers: [] as string[], complete: false }));
  protected readonly blockers = computed(() => (this.application() ? approvalBlockers(this.application() as never, this.snapshot() as never) : []));
  protected readonly notes = computed(() => (this.application()?.internalNotes ?? []) as { actorName: string; text: string; at: string }[]);

  // Each decision is changed through the shared state, which shows the source's message and redraws the page.
  protected approveDocument(documentId: string): void {
    this.state.mutate('Document verified.', next => { reviewDocument(next as never, documentId, { decision: 'approve' }, actorOf(next as never) as never); });
  }

  protected recommendApprove(applicationId: string): void {
    this.state.mutate('Recommendation sent. The Manager decides next.', next => {
      recommendApplication(next as never, applicationId, { decision: 'approve', note: 'Checklist complete' }, actorOf(next as never) as never);
    });
  }

  protected managerApprove(applicationId: string): void {
    this.state.mutate('Application approved. Certificate issuance remains a separate action.', next => {
      approveByManager(next as never, applicationId, actorOf(next as never) as never, new Date());
    });
  }

  // The dialogs. A change that is refused keeps the dialog open with the reason shown, as the source does.
  protected rejectDocument(documentId: string): void {
    this.dialog.open({
      formType: 'doc-reject', title: 'Reject document',
      description: 'The applicant is told why and can upload a replacement.',
      fields: [{ kind: 'textarea', name: 'reason', label: 'Reason', required: true, minlength: 8 }],
      actionLabel: 'Reject document',
      submit: data => this.state.mutate('Document rejected. The applicant has been told why.', next => {
        reviewDocument(next as never, documentId, { decision: 'reject', reason: data['reason'] }, actorOf(next as never) as never);
      }),
    });
  }

  protected requestReplacement(documentId: string): void {
    this.dialog.open({
      formType: 'doc-replace', title: 'Request replacement',
      description: 'The applicant has 14 days by default to upload a new copy.',
      fields: [
        { kind: 'textarea', name: 'reason', label: 'Reason', required: true, minlength: 8 },
        { kind: 'date', name: 'deadline', label: 'Deadline' },
      ],
      actionLabel: 'Request replacement',
      submit: data => this.state.mutate('Replacement requested. The applicant has been notified.', next => {
        reviewDocument(next as never, documentId, { decision: 'replace', reason: data['reason'], deadline: data['deadline'] || null }, actorOf(next as never) as never);
      }),
    });
  }

  protected recommendRejection(applicationId: string): void {
    this.dialog.open({
      formType: 'officer-reject-recommend', title: 'Recommend rejection',
      description: 'This is a recommendation. The Manager confirms or overturns it.',
      fields: [
        { kind: 'select', name: 'category', label: 'Reason category', required: true, options: REJECTION_CATEGORIES },
        { kind: 'textarea', name: 'note', label: 'Written explanation', required: true, minlength: 12 },
      ],
      actionLabel: 'Send to manager',
      submit: data => this.state.mutate('Rejection recommended. The Manager confirms the decision.', next => {
        recommendApplication(next as never, applicationId, { decision: 'reject', category: data['category'], note: data['note'] }, actorOf(next as never) as never);
      }),
    });
  }

  protected askForInformation(applicationId: string): void {
    this.dialog.open({
      formType: 'request-info', title: 'Request additional information',
      description: 'The responsible Owner or Company will receive this request.',
      fields: [{ kind: 'textarea', name: 'reason', label: 'Requested information', required: true, placeholder: 'Describe the missing or unclear evidence.' }],
      actionLabel: 'Send request',
      submit: (data) => this.state.mutate('Information request sent to the responsible party.', next => {
        requestInformation(next as never, applicationId, data['reason'], actorOf(next as never) as never, new Date());
      }),
    });
  }

  protected rejectWithReason(applicationId: string): void {
    this.dialog.open({
      formType: 'manager-reject', title: 'Reject application',
      description: 'The final decision is recorded and the responsible party is notified.',
      fields: [
        { kind: 'select', name: 'category', label: 'Reason category', required: true, options: REJECTION_CATEGORIES },
        { kind: 'textarea', name: 'reason', label: 'Written explanation', required: true, minlength: 12 },
      ],
      actionLabel: 'Confirm rejection',
      submit: (data) => this.state.mutate('Final rejection recorded.', next => {
        const application = (next['applications'] as { id: string; renewal?: unknown }[]).find(item => item.id === applicationId);
        const payload = { category: data['category'], reason: data['reason'] };
        if (application?.renewal) rejectRenewal(next as never, applicationId, payload, actorOf(next as never) as never);
        else managerReject(next as never, applicationId, payload, actorOf(next as never) as never);
      }),
    });
  }

  protected returnApplication(applicationId: string): void {
    this.dialog.open({
      formType: 'return-officer', title: 'Return to officer',
      description: 'The officer redoes the review, and the recommendation is cleared.',
      fields: [{ kind: 'textarea', name: 'reason', label: 'Reason', required: true, minlength: 12 }],
      actionLabel: 'Return application',
      submit: (data) => this.state.mutate('Application returned to the officer.', next => {
        returnToOfficer(next as never, applicationId, { reason: data['reason'] }, actorOf(next as never) as never);
      }),
    });
  }

  protected saveNote(event: Event): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const text = String(new FormData(form).get('text') ?? '');
    try {
      this.state.repository.update(next => {
        addInternalNote(next as unknown as ReviewState, this.id(), text, actorOf(next as never) as never, new Date());
      });
      form.reset();
      this.state.version.update(n => n + 1);
    } catch (error) {
      this.toast.show((error as Error).message);
    }
  }
}

interface ReviewApp {
  id: string; status: string; serviceId?: string; vesselId: string | null; ownerId: string | null; organizationId: string | null;
  recommendation: { decision: string; category?: string; note?: string } | null; feeSnapshot?: { total: number } | null;
  timeline: { label: string; actor: string; at: string }[]; internalNotes?: unknown[];
}
interface ReviewVessel { id: string; name: string; imo: string; type?: string; grossTonnage?: number; netTonnage?: number; flag?: string; yearBuilt?: number }
interface ReviewDoc { id: string; name: string; status: string; file?: { name: string } | null; replacement?: { deadline: string } | null }
