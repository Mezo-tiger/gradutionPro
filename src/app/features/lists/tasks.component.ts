import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { RoleId } from '../../core/domain/domain';
import { officerTasksWithState, setTaskDone, reviewTargetDays } from '../../core/domain/performance';
import { userFor } from '../../core/domain/visibility';
import { badgeType } from '../../core/format';
import { escapeHtml } from '../../core/markup';

// Ported from the officer's tasks page and its checkbox handler in assets/app.js. A ticked task is done for today only; it
// returns tomorrow if the record still needs action. Tasks never grant decision authority.
@Component({
  selector: 'app-tasks',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" path="tasks">
      <div class="page-head"><div><p class="eyebrow">Officer operations</p><h1>Today's tasks</h1><p>{{ open() }} open today. Overdue means a review is older than {{ targetDays }} working days. Ticking a task marks it done for today only; the task returns tomorrow if the record still needs action. Tasks never grant decision authority.</p></div></div>
      <section class="card">
        <div class="data-list">
          @for (task of tasks(); track task.id) {
            <label class="data-row task-row" [class.is-done]="task.done">
              <span class="choice"><input type="checkbox" [attr.data-task-toggle]="task.id" [checked]="task.done" [attr.aria-label]="task.text" (change)="toggle(task.id, $any($event.target).checked)"> <strong>{{ task.text }}</strong></span>
              <div>@if (task.priority === 'overdue') { <span class="badge badge-{{ tone('Overdue') }}">Overdue</span> } @else { <span class="badge badge-{{ tone('Open') }}">Open</span> }</div>
              <a class="btn btn-secondary btn-sm" [href]="task.link">Open</a>
            </label>
          } @empty {
            <div class="empty-state"><h3>No tasks</h3><p>Nothing needs your action right now.</p></div>
          }
        </div>
      </section>
    </app-app-shell>
  `,
})
export class TasksComponent {
  private readonly state = inject(StateService);
  readonly role = input.required<Role>();
  protected readonly tone = badgeType;
  protected readonly targetDays = reviewTargetDays();

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, unknown>;
  });
  private readonly userId = computed(() => userFor(this.snapshot() as never, this.role() as RoleId)?.id ?? '');
  protected readonly tasks = computed(() => officerTasksWithState(this.snapshot() as never, this.userId()) as unknown as { id: string; text: string; priority: string; link: string; done: boolean }[]);
  protected readonly open = computed(() => this.tasks().filter(task => !task.done).length);

  protected toggle(taskId: string, done: boolean): void {
    this.state.repository.update(next => { setTaskDone(next as never, this.userId(), taskId, done, new Date()); });
    this.state.version.update(n => n + 1);
  }
}
