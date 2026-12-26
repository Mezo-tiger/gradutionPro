import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { AuthService } from '../../core/auth/auth.service';
import { Role } from '../../core/auth/role';
import { ROLE, RoleId, ROLE_CONFIG } from '../../core/domain/domain';
import { userFor } from '../../core/domain/visibility';
import { appAudit } from '../../core/domain/app-actions';
import { actorOf } from '../../core/domain/session';
import { badgeHtml, escapeHtml } from '../../core/markup';
import { badgeType, linkTo } from '../../core/format';

// Ported from profilePage() in assets/app.js: the account details of the signed-in person, and the security panel.
// The Arabic language option is saved; the Arabic interface itself is not ported yet.
@Component({
  selector: 'app-profile',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" path="profile">
      <div class="page-head"><div><p class="eyebrow">Account</p><h1>{{ heading() }}</h1><p>Review account details, communication preferences, and security controls.</p></div></div>
      <div class="grid-2">
        <form class="card form-grid" data-form="profile" (submit)="onSave($event)">
          <div class="card-head field full"><h2>Account details</h2></div>
          <div class="field"><label>Name</label><input name="name" [attr.value]="user()?.name ?? ''" required></div>
          <div class="field"><label>Email</label><input name="email" type="email" [attr.value]="user()?.email ?? ''" required></div>
          <div class="field"><label>Preferred language</label><select name="language"><option value="en" [selected]="language() === 'en'">English</option><option value="ar" [selected]="language() === 'ar'">Arabic</option></select></div>
          <div class="field"><label>Role</label><input [value]="roleLabel()" disabled></div>
          <div class="form-actions field full"><button class="btn btn-primary" type="submit">Save profile</button></div>
        </form>
        <aside class="card">
          <div class="card-head"><h2>Security</h2></div>
          <div class="data-list">
            <div class="data-row"><strong>Password</strong><span>Managed by identity provider</span></div>
            <div class="data-row"><strong>Two-step verification</strong><span><span class="badge badge-{{ tone('Required') }}">Required</span></span></div>
            <div class="data-row"><strong>Active account</strong><span>{{ user()?.email ?? '' }}</span></div>
          </div>
          <div class="form-actions">
            <a class="btn btn-secondary" [href]="forgotLink">Reset password</a>
            <button class="btn btn-primary" type="button" data-action="logout" (click)="signOut()">Sign out</button>
          </div>
        </aside>
      </div>
    </app-app-shell>
  `,
})
export class ProfileComponent {
  private readonly state = inject(StateService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly role = input.required<Role>();
  protected readonly tone = badgeType;
  protected readonly forgotLink = linkTo('public', 'forgot-password');

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly user = computed(() => userFor(this.snapshot() as never, this.role() as RoleId) as unknown as { name: string; email: string } | undefined);
  protected readonly language = computed(() => this.snapshot()['language'] ?? 'en');
  protected readonly heading = computed(() => (this.role() === ROLE.COMPANY ? 'Company profile' : 'Profile & security'));
  protected readonly roleLabel = computed(() => ROLE_CONFIG[this.role() as RoleId]?.label ?? '');

  protected onSave(event: Event): void {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target as HTMLFormElement)) as Record<string, string>;
    this.state.mutate('Profile preferences saved.', next => {
      const actor = actorOf(next as never) as { id: string };
      const user = (next['users'] as { id: string; name: string; email: string }[]).find(item => item.id === actor.id);
      if (user) { user.name = data['name']; user.email = data['email']; }
      next['language'] = data['language'];
      appAudit(next as never, actor.id, 'UPDATE_PROFILE', actor.id, '', new Date());
    });
  }

  // Sign out: the role is cleared and the sign-in page opens, as the source does.
  protected signOut(): void {
    this.auth.signOut();
    this.router.navigateByUrl('/public/login');
  }
}
