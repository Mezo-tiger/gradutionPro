import { Component, computed, inject } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { ToastService } from '../../core/ui/toast.service';
import { ROLE } from '../../core/domain/domain';
import { ruleConfigOf, updateRuleParameters, workflowStagesView } from '../../core/domain/admin';
import { RULE_CONFIG_DEFAULTS } from '../../core/domain/rules';
import { actorOf } from '../../core/domain/session';
import { escapeHtml } from '../../core/markup';

// Ported from adminWorkflowPage() and its two forms in assets/app.js: the target days of each stage, the public holidays and
// the weekend (placeholder). Both forms save at once and need a written reason, as the source does. The stage order is fixed.
@Component({
  selector: 'app-admin-workflow',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role" path="workflows">
      <div class="page-head"><div><p class="eyebrow">Platform governance</p><h1>Workflow</h1><p>Stage order is fixed in the platform because some stages are required by law. The administrator sets the target time for each stage. A target shows to staff as due and overdue.</p></div></div>
      <form class="card form-grid" data-form="admin-stage-targets" (submit)="saveTargets($event)">
        <div class="field"><label for="st-doc">Document review (days)</label><input id="st-doc" name="documentReview" type="number" min="1" max="30" [attr.value]="targets()['documentReview']" required></div>
        <div class="field"><label for="st-rec">Officer recommendation (days)</label><input id="st-rec" name="reviewTargetDays" type="number" min="1" max="30" [attr.value]="reviewDays()" required></div>
        <div class="field"><label for="st-ins">Inspection scheduling (days)</label><input id="st-ins" name="inspectionScheduling" type="number" min="1" max="30" [attr.value]="targets()['inspectionScheduling']" required></div>
        <div class="field"><label for="st-mgr">Manager decision (days)</label><input id="st-mgr" name="managerDecision" type="number" min="1" max="30" [attr.value]="targets()['managerDecision']" required></div>
        <div class="field full"><label for="st-reason">Reason for the change</label><textarea id="st-reason" name="reason" required minlength="8"></textarea></div>
        <div class="form-actions field full"><button class="btn btn-primary" type="submit">Save targets</button></div>
      </form>
      <form class="card form-grid mt-18" data-form="admin-calendar" (submit)="saveCalendar($event)">
        <div class="field full"><label for="cal-holidays">Public holidays (one per line, YYYY-MM-DD)</label><textarea id="cal-holidays" name="holidays">{{ holidaysText() }}</textarea><p class="meta">Holidays are not working days, so they do not count toward review targets. Working week: {{ weekendText() }} is the weekend (placeholder).</p></div>
        <div class="field full"><label for="cal-reason">Reason for the change</label><textarea id="cal-reason" name="reason" required minlength="8"></textarea></div>
        <div class="form-actions field full"><button class="btn btn-primary" type="submit">Save holidays</button></div>
      </form>
      <section class="card mt-18"><div class="card-head"><h2>Stages</h2></div><div class="table-wrap"><table>
        <thead><tr><th>Stage</th><th>Responsible</th><th>Can be removed?</th></tr></thead>
        <tbody>
          @for (row of stages; track row[0]) {
            <tr><td>{{ row[0] }}</td><td>{{ row[1] }}</td><td>{{ row[2] === 'Yes' ? 'No, required by law' : row[2] }}</td></tr>
          }
        </tbody>
      </table></div></section>
    </app-app-shell>
  `,
})
export class AdminWorkflowComponent {
  private readonly state = inject(StateService);
  private readonly toast = inject(ToastService);
  protected readonly role = ROLE.ADMIN;
  protected readonly stages = workflowStagesView();

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  private readonly config = computed(() => ruleConfigOf(this.snapshot() as never) as unknown as { reviewTargetDays?: number; stageTargets?: Record<string, number>; holidays?: string[]; weekend?: string[] });
  protected readonly targets = computed(() => ({ ...RULE_CONFIG_DEFAULTS.stageTargets, ...(this.config().stageTargets ?? {}) }) as Record<string, number>);
  protected readonly reviewDays = computed(() => this.config().reviewTargetDays ?? RULE_CONFIG_DEFAULTS.reviewTargetDays);
  protected readonly holidaysText = computed(() => (this.config().holidays ?? []).join('\n'));
  protected readonly weekendText = computed(() => (this.config().weekend ?? RULE_CONFIG_DEFAULTS.weekend).join(' and '));

  protected saveTargets(event: Event): void {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target as HTMLFormElement)) as Record<string, string>;
    try {
      this.state.repository.update(next => {
        updateRuleParameters(next as never, { reviewTargetDays: data['reviewTargetDays'] as never, stageTargets: { documentReview: data['documentReview'], inspectionScheduling: data['inspectionScheduling'], managerDecision: data['managerDecision'] } as never, reason: data['reason'] }, actorOf(next as never) as never, new Date());
      });
      this.state.version.update(n => n + 1);
      this.toast.show('Stage targets saved and recorded in the audit log.');
    } catch (error) {
      this.toast.show((error as Error).message);
    }
  }

  protected saveCalendar(event: Event): void {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target as HTMLFormElement)) as Record<string, string>;
    try {
      this.state.repository.update(next => {
        updateRuleParameters(next as never, { holidays: String(data['holidays'] || '').split('\n').map(line => line.trim()), reason: data['reason'] }, actorOf(next as never) as never, new Date());
      });
      this.state.version.update(n => n + 1);
      this.toast.show('Holidays saved and recorded in the audit log.');
    } catch (error) {
      this.toast.show((error as Error).message);
    }
  }
}
