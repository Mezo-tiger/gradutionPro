import { Component, computed, inject, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { ToastService } from '../../core/ui/toast.service';
import { Role } from '../../core/auth/role';
import { RoleId } from '../../core/domain/domain';
import { notificationsFor, notificationText, NotificationItem, NotifyState } from '../../core/domain/notifications';
import { userFor } from '../../core/domain/visibility';
import { escapeHtml, badgeHtml } from '../../core/markup';
import { badgeType } from '../../core/format';

// Ported from the notifications page and its mark-as-read action in assets/app.js. Each account sees the notifications
// that concern it, with a link to the page where it acts.
@Component({
  selector: 'app-notifications',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" path="notifications">
      <div class="page-head"><div><p class="eyebrow">Account communications</p><h1>Notifications</h1><p>Notifications are sent to the account they concern, with a link to the page where you act.</p></div><div class="page-actions"><button class="btn btn-secondary" type="button" data-action="mark-read" (click)="markAllRead()">Mark all as read</button></div></div>
      <section class="card">
        <div class="data-list">
          @for (item of records(); track item.id) {
            <div class="data-row">
              <div><strong>{{ text(item) }}</strong>@if (item.body) { <span class="meta">{{ item.body }}</span> }</div>
              <div class="form-actions"><span class="badge badge-{{ tone(item.read ? 'Read' : 'New') }}">{{ item.read ? 'Read' : 'New' }}</span>@if (item.link) { <a class="btn btn-secondary btn-sm" [href]="item.link">Open</a> }</div>
            </div>
          } @empty {
            <div class="empty-state"><h3>No notifications</h3><p>New workflow events and deadline reminders will appear here.</p></div>
          }
        </div>
      </section>
    </app-app-shell>
  `,
})
export class NotificationsComponent {
  private readonly state = inject(StateService);
  private readonly toast = inject(ToastService);
  readonly role = input.required<Role>();
  protected readonly tone = badgeType;

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as NotifyState & Record<string, any>;
  });
  protected readonly records = computed(() => {
    const snap = this.snapshot();
    return notificationsFor(snap, this.role(), userFor(snap as never, this.role() as RoleId) as never);
  });
  protected text(item: NotificationItem): string {
    return notificationText(item, this.snapshot()['language'] === 'ar' ? 'ar' : 'en');
  }

  // Marks every notification of this account's role as read, as the source does, then shows its message.
  protected markAllRead(): void {
    this.state.mutate('Notifications marked as read.', next => {
      (next['notifications'] as { role: string; read: boolean }[]).filter(item => item.role === next['activeRole']).forEach(item => { item.read = true; });
    });
  }
}
