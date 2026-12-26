import { Component, computed, inject } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { DataTableComponent, TableRow } from '../../shared/data-table.component';
import { StateService } from '../../core/state/state.service';
import { DialogService } from '../../core/ui/dialog.service';
import { ROLE, ROLE_CONFIG, RoleId } from '../../core/domain/domain';
import { activeAdmins, changeUserRole, setUserActive, createStaffAccount } from '../../core/domain/admin';
import { actorOf } from '../../core/domain/session';
import { badgeType } from '../../core/format';
import { badgeHtml, escapeHtml } from '../../core/markup';

// Ported from adminUsersPage() and its dialogs in assets/app.js: the platform's accounts, with the role change and the
// activation change (each needs a reason and is written to the audit log), and the creation of a staff account.
const ROLE_OPTIONS = ['owner', 'company', 'agent', 'professional', 'officer', 'manager', 'admin'] as const;

@Component({
  selector: 'app-admin-users',
  imports: [AppShellComponent, DataTableComponent],
  template: `
    <app-app-shell [role]="role" path="users">
      <div class="page-head"><div><p class="eyebrow">Platform configuration</p><h1>User management</h1><p>Staff accounts are created here only. Every role change and deactivation needs a reason and is written to the audit log. The platform keeps at least 2 active administrators.</p></div>
        <div class="page-actions"><button class="btn btn-primary" type="button" data-action="admin-create-staff" (click)="createStaff()">Create staff account</button></div>
      </div>
      <section class="card">
        <app-data-table [columns]="columns" [rows]="rows()" (cellAction)="onAction($event)" />
        <p class="meta">Active administrators: {{ activeCount() }}. Roles offered: {{ roleLabels() }}.</p>
      </section>
    </app-app-shell>
  `,
})
export class AdminUsersComponent {
  private readonly state = inject(StateService);
  private readonly dialog = inject(DialogService);
  protected readonly role = ROLE.ADMIN;
  protected readonly columns = [
    { label: 'Name', sortable: true }, { label: 'Email', sortable: true }, { label: 'Role', sortable: true },
    { label: 'Status' }, { label: 'Actions' },
  ];

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly activeCount = computed(() => activeAdmins(this.snapshot() as never).length);
  protected readonly roleLabels = computed(() => ROLE_OPTIONS.map(role => ROLE_CONFIG[role as RoleId]?.label || role).join(', '));

  protected readonly rows = computed<TableRow[]>(() => (this.snapshot()['users'] as { id: string; name: string; email: string; role: string; status?: string }[]).map(user => {
    const inactive = user.status === 'Inactive';
    const status = user.status || 'Active';
    const roleLabel = ROLE_CONFIG[user.role as RoleId]?.label || user.role;
    return {
      cells: [
        { text: user.name, html: `<strong>${escapeHtml(user.name)}</strong>` },
        { text: user.email, html: escapeHtml(user.email) },
        { text: roleLabel, html: escapeHtml(roleLabel) },
        { text: status, html: badgeHtml(status, badgeType(status)) },
        { text: inactive ? 'Reactivate' : 'Deactivate', cls: 'form-actions', html: `<button class="btn btn-secondary btn-sm" type="button" data-action="admin-role" data-id="${escapeHtml(user.id)}">Change role</button> <button class="btn btn-secondary btn-sm" type="button" data-action="admin-status" data-id="${escapeHtml(user.id)}" data-active="${inactive ? 'true' : 'false'}">${inactive ? 'Reactivate' : 'Deactivate'}</button>` },
      ],
    };
  }));

  protected onAction(event: { action: string; id: string }): void {
    if (event.action === 'admin-role') this.changeRole(event.id);
    if (event.action === 'admin-status') this.changeStatus(event.id);
  }

  protected createStaff(): void {
    this.dialog.open({
      formType: 'admin-create-staff', title: 'Create staff account',
      description: 'Staff accounts use a work email. The person sets their password at first sign-in.',
      fields: [
        { kind: 'text', name: 'name', label: 'Full name', required: true, full: true },
        { kind: 'email', name: 'email', label: 'Work email', required: true, full: true },
        { kind: 'select', name: 'role', label: 'Role', options: [{ value: 'officer', label: 'Reviewing officer' }, { value: 'manager', label: 'Approvals manager' }, { value: 'admin', label: 'Platform administrator' }] },
      ],
      actionLabel: 'Create account',
      submit: data => this.state.mutate('Staff account created. The person must set a password at first sign-in.', next => {
        createStaffAccount(next as never, { name: data['name'], email: data['email'], role: data['role'] }, actorOf(next as never) as never, new Date());
      }),
    });
  }

  private changeRole(userId: string): void {
    const user = (this.snapshot()['users'] as { id: string; name: string; role: string }[]).find(item => item.id === userId);
    this.dialog.open({
      formType: 'admin-role', title: 'Change role', description: `${user?.name ?? ''}: every role change needs a reason and is logged.`,
      fields: [
        { kind: 'select', name: 'role', label: 'New role', options: ROLE_OPTIONS.map(role => ({ value: role, label: ROLE_CONFIG[role as RoleId].label })), value: user?.role },
        { kind: 'textarea', name: 'reason', label: 'Reason', required: true, minlength: 8 },
      ],
      actionLabel: 'Change role',
      submit: data => this.state.mutate('Role changed and recorded in the audit log.', next => {
        changeUserRole(next as never, userId, { role: data['role'], reason: data['reason'] }, actorOf(next as never) as never, new Date());
      }),
    });
  }

  // The dialog's action follows the account: a deactivated account is reactivated.
  private changeStatus(userId: string): void {
    const user = (this.snapshot()['users'] as { id: string; status?: string }[]).find(item => item.id === userId);
    const active = user?.status === 'Inactive';
    this.dialog.open({
      formType: 'admin-status', title: active ? 'Reactivate account' : 'Deactivate account',
      description: 'A reason is required and is written to the audit log.',
      fields: [{ kind: 'textarea', name: 'reason', label: 'Reason', required: true, minlength: 8 }],
      actionLabel: active ? 'Reactivate' : 'Deactivate',
      submit: data => this.state.mutate(active ? 'Account reactivated.' : 'Account deactivated.', next => {
        setUserActive(next as never, userId, { active, reason: data['reason'] }, actorOf(next as never) as never, new Date());
      }),
    });
  }
}
