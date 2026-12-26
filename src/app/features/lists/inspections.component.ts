import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { RoleId, ROLE } from '../../core/domain/domain';
import { visibleVessels } from '../../core/domain/visibility';
import { badgeType, formatDate, linkTo } from '../../core/format';
import { DialogService } from '../../core/ui/dialog.service';
import { scheduleInspection, recordInspectionResult } from '../../core/domain/workflow';
import { actorOf } from '../../core/domain/session';

// Ported from the inspections page in assets/app.js: every inspection of the vessels the role may see, with its
// schedule, its outcome and the related application. The Officer's scheduling and result dialogs are not connected yet.
@Component({
  selector: 'app-inspections',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" path="inspections">
      <div class="page-head"><div><p class="eyebrow">Inspection lifecycle</p><h1>{{ heading() }}</h1><p>Scheduling, outcomes, corrective actions, and closure remain distinct.</p></div></div>
      <section class="card"><div class="data-list">
        @for (record of records(); track record.id) {
          <div class="data-row">
            <div><strong>{{ vesselName(record.vesselId) }}</strong><span class="meta">{{ record.scheduledAt ? date(record.scheduledAt) : 'Not scheduled' }} · {{ record.outcome }}</span></div>
            <div><span class="badge badge-{{ tone(record.status) }}">{{ record.status }}</span></div>
            @if (isOfficer() && record.status === 'Requested') { <button class="btn btn-primary btn-sm" type="button" data-action="schedule-inspection" [attr.data-id]="record.id" (click)="schedule(record.id)">Schedule</button> }
            @if (isOfficer() && record.status === 'Scheduled') { <button class="btn btn-primary btn-sm" type="button" data-action="inspection-result" [attr.data-id]="record.id" (click)="recordResult(record.id)">Record result</button> }
            @if (record.applicationId) { <a class="btn btn-secondary btn-sm" [href]="link('application/' + record.applicationId)">Related application</a> }
          </div>
        }
      </div></section>
    </app-app-shell>
  `,
})
export class InspectionsComponent {
  private readonly state = inject(StateService);
  private readonly dialog = inject(DialogService);
  readonly role = input.required<Role>();
  protected readonly tone = badgeType;
  protected readonly date = formatDate;
  protected readonly link = (path: string) => linkTo(this.role(), path);
  protected readonly isOfficer = computed(() => this.role() === ROLE.OFFICER);
  protected readonly heading = computed(() => (this.role() === 'manager' ? 'Inspection outcomes' : 'Inspections'));

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly records = computed(() => {
    const ids = new Set((visibleVessels(this.snapshot() as never, this.role() as RoleId) as unknown as { id: string }[]).map(item => item.id));
    return (this.snapshot()['inspections'] as { id: string; vesselId: string | null; applicationId: string | null; status: string; outcome: string; scheduledAt: string | null }[]).filter(item => ids.has(item.vesselId ?? ''));
  });
  protected schedule(inspectionId: string): void {
    this.dialog.open({
      formType: 'schedule-inspection', title: 'Schedule inspection',
      description: 'Set the confirmed date, the inspector and the location. The owner is notified.',
      fields: [
        { kind: 'datetime', name: 'scheduledAt', label: 'Date and time', required: true },
        { kind: 'text', name: 'inspector', label: 'Inspector', required: true },
        { kind: 'text', name: 'location', label: 'Location', required: true, full: true },
      ],
      actionLabel: 'Schedule',
      submit: data => this.state.mutate('Inspection scheduled. The owner has been notified.', next => {
        scheduleInspection(next as never, inspectionId, { scheduledAt: data['scheduledAt'], inspector: data['inspector'], location: data['location'] }, actorOf(next as never) as never, new Date());
      }),
    });
  }

  protected recordResult(inspectionId: string): void {
    this.dialog.open({
      formType: 'inspection-result', title: 'Record inspection result',
      description: 'Passed closes the inspection. Conditional needs corrective action. Failed sends the application back with reasons.',
      fields: [
        { kind: 'select', name: 'result', label: 'Result', options: [{ value: 'passed', label: 'Passed' }, { value: 'conditional', label: 'Conditional' }, { value: 'failed', label: 'Failed' }] },
        { kind: 'textarea', name: 'notes', label: 'Inspector notes' },
      ],
      actionLabel: 'Record result',
      submit: data => this.state.mutate('Inspection result recorded.', next => {
        recordInspectionResult(next as never, inspectionId, { result: data['result'], notes: data['notes'] || '' }, actorOf(next as never) as never, new Date());
      }),
    });
  }

  protected vesselName(vesselId: string | null): string {
    return (this.snapshot()['vessels'] as { id: string; name: string }[]).find(item => item.id === vesselId)?.name ?? '';
  }
}
