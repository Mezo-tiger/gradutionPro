import { Component, computed, inject, input } from '@angular/core';
import { Role } from '../../core/auth/role';
import { StateService } from '../../core/state/state.service';
import { ApplicationDetailComponent } from './application-detail.component';
import { ReviewWorkspaceComponent } from './review-workspace.component';

// Ported from applicationDetail() in assets/app.js: an Officer or a Manager gets the review workspace for an application
// without a renewal record; everyone else, and the Officer or Manager on a renewal, gets the application page.
@Component({
  selector: 'app-application-page',
  imports: [ApplicationDetailComponent, ReviewWorkspaceComponent],
  template: `
    @if (reviewWorkspace()) {
      <app-review-workspace [role]="role()" [id]="id()" />
    } @else {
      <app-application-detail [role]="role()" [id]="id()" />
    }
  `,
})
export class ApplicationPageComponent {
  private readonly state = inject(StateService);
  readonly role = input.required<Role>();
  readonly id = input<string>('');

  protected readonly reviewWorkspace = computed(() => {
    this.state.version();
    const role = this.role();
    if (role !== 'officer' && role !== 'manager') return false;
    const application = (this.state.repository.getState()['applications'] as { id: string; renewal?: unknown }[]).find(item => item.id === this.id());
    return !application?.renewal;
  });
}
