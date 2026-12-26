import { Component, computed, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { Role } from '../../core/auth/role';
import { ROLE_CONFIG, RoleId } from '../../core/domain/domain';
import { linkTo } from '../../core/format';

// Ported from the notice the source shows for a route the role does not have (isPathAllowed and unauthorized() in
// assets/app.js): "The <path> route is not available to the <role>". The path is the route name and its id, with hyphens
// read as spaces, as in the source.
@Component({
  selector: 'app-route-unavailable',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" [path]="path()">
      <div class="page-head"><div><p class="eyebrow">Access control</p><h1>Page unavailable</h1><p>{{ message() }}</p></div></div>
      <section class="card"><div class="empty-state"><h3>You do not have permission</h3><p>This route is restricted in the interface. Connected APIs must independently enforce the same authorization rules.</p><a class="btn btn-primary" [href]="link('dashboard')">Return to dashboard</a></div></section>
    </app-app-shell>
  `,
})
export class RouteUnavailableComponent {
  readonly role = input.required<Role>();
  readonly name = input<string>('');
  readonly id = input<string>('');
  // A refusal can carry its own sentence, as the reference does for the agent and vessel registration.
  readonly reason = input<string>('');
  protected readonly path = computed(() => (this.id() ? `${this.name()}/${this.id()}` : this.name()));
  protected readonly message = computed(() => this.reason() || `The ${this.path().replace(/-/g, ' ')} route is not available to the ${ROLE_CONFIG[this.role() as RoleId]?.label ?? this.role()}.`);
  protected readonly link = (path: string) => linkTo(this.role(), path);
}
