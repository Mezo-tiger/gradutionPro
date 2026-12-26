import { AfterViewInit, Component, computed, inject, input } from '@angular/core';
import { StateService } from '../core/state/state.service';
import { Role } from '../core/auth/role';
import { NAV } from '../core/domain/nav';
import { ROLE_CONFIG, RoleId } from '../core/domain/domain';
import { userFor } from '../core/domain/visibility';
import { initials, linkTo } from '../core/format';
import { runReminders } from '../core/domain/notifications';
import { LanguageService } from '../core/i18n/language.service';

// Ported from appShell(), appHeader() and sidebar() in assets/app.js. The same header, role navigation and account box.
@Component({
  selector: 'app-app-shell',
  template: `
    <div class="app-shell">
      <header class="app-header">
        <button class="icon-button mobile-toggle" type="button" aria-label="Open navigation">≡</button>
        <a class="brand" href="#/public/landing" aria-label="Maritime Digital Services">
          <img class="brand-logo" src="assets/brand/logo-ship.png" alt="" width="56" height="56">
          <span class="brand-copy"><strong>Maritime Digital Services</strong><span>National Maritime Gateway</span></span>
        </a>
        <div class="app-search"><label class="sr-only" for="global-search">Search records</label><input id="global-search" type="search" placeholder="Search records"></div>
        <div class="app-header-actions">
          <span class="role-pill">{{ label() }}</span>
          <button class="icon-button" type="button" [attr.aria-label]="lang.isArabic() ? 'English' : 'العربية'" (click)="lang.toggle()">{{ lang.isArabic() ? 'EN' : 'AR' }}</button>
          <a class="icon-button" [href]="link('notifications')" aria-label="Notifications">N</a>
          <button class="user-menu" type="button"><span class="avatar">{{ initials() }}</span><span class="user-copy"><strong>{{ name() }}</strong><span>{{ label() }}</span></span></button>
        </div>
      </header>
      <div class="app-body">
        <aside class="sidebar" aria-label="Role navigation">
          <p class="sidebar-label">{{ label() }}</p>
          <nav class="sidebar-nav">
            @for (item of items(); track item[0]; let i = $index) {
              <a class="nav-link" [class.active]="isActive(item[0])" [href]="link(item[0])">
                <span class="nav-icon">{{ pad(i + 1) }}</span><span>{{ item[1] }}</span>
              </a>
            }
          </nav>
          <div class="account-context"><span class="avatar">{{ initials() }}</span><div><strong>{{ name() }}</strong><span>Your information is shown for the active signed-in role.</span></div></div>
        </aside>
        <main id="main" class="app-main"><div class="content"><ng-content /></div></main>
      </div>
    </div>
  `,
})
export class AppShellComponent implements AfterViewInit {
  protected readonly lang = inject(LanguageService);
  private readonly state = inject(StateService);
  readonly role = input.required<Role>();
  // The page being shown inside the role area, for the active menu item.
  readonly path = input<string>('dashboard');

  // Reminders run after the page is drawn, as the source runs them in its render. A page therefore shows the state
  // as it was before that draw; reminders created on a draw show from the next page on.
  ngAfterViewInit(): void {
    const now = new Date();
    if (runReminders(structuredClone(this.state.repository.getState()) as never, now)) {
      this.state.repository.update(next => { runReminders(next as never, now); });
    }
  }

  protected readonly label = computed(() => ROLE_CONFIG[this.role() as RoleId]?.label ?? this.role());
  protected readonly user = computed(() => userFor(this.state.repository.getState() as never, this.role() as RoleId));
  protected readonly name = computed(() => this.user()?.name ?? '');
  protected readonly initials = computed(() => initials(this.name() || '?'));
  protected readonly items = computed(() => (NAV[this.role() as RoleId] ?? []) as readonly (readonly [string, string])[]);

  protected link(path: string): string {
    return linkTo(this.role(), path);
  }
  protected isActive(item: string): boolean {
    const path = this.path() ?? '';
    return path === item || path.startsWith(`${item}/`);
  }
  protected pad(n: number): string {
    return String(n).padStart(2, '0');
  }
}
