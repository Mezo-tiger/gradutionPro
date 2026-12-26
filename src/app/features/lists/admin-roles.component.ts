import { Component, computed } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { ROLE, ROLE_CONFIG, RoleId } from '../../core/domain/domain';

// The matrix lists the seven account roles; the public (signed-out) role is not an account and is left out, as in the source.

// Ported from adminRolesPage() in assets/app.js: a read-only matrix of the permissions of each role, generated from the
// permission model in the code. It is not editable here, as the source says.
@Component({
  selector: 'app-admin-roles',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role" path="roles">
      <div class="page-head"><div><p class="eyebrow">Platform governance</p><h1>Roles &amp; permissions</h1><p>Read-only matrix generated from the permission model in the code. Changing it needs a backend and a reviewed change, so it is not editable here.</p></div></div>
      <section class="card"><div class="table-wrap"><table>
        <thead><tr><th>Permission</th>@for (r of roles; track r) { <th>{{ label(r) }}</th> }</tr></thead>
        <tbody>
          @for (permission of permissions(); track permission) {
            <tr><td class="mono">{{ permission }}</td>@for (r of roles; track r) { <td>{{ has(r, permission) ? '✓' : '—' }}</td> }</tr>
          }
        </tbody>
      </table></div>
      <p class="meta">Officer and Manager cannot configure the platform. The Administrator cannot decide applications or issue certificates. Fleet Manager and Viewer are team roles inside a company, not separate accounts.</p></section>
    </app-app-shell>
  `,
})
export class AdminRolesComponent {
  protected readonly role = ROLE.ADMIN;
  protected readonly roles = (Object.keys(ROLE_CONFIG) as RoleId[]).filter(r => r !== ROLE.PUBLIC);
  protected readonly permissions = computed(() => [...new Set(this.roles.flatMap(r => (ROLE_CONFIG[r].permissions as readonly string[])))]);
  protected label(r: RoleId): string {
    return ROLE_CONFIG[r].label;
  }
  protected has(r: RoleId, permission: string): boolean {
    return (ROLE_CONFIG[r].permissions as readonly string[]).includes(permission);
  }
}
