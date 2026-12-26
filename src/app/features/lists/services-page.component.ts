import { Component, computed, input } from '@angular/core';
import { AppShellComponent } from '../../shared/app-shell.component';
import { ServiceCardsComponent } from '../../shared/service-cards.component';
import { catalogueServices } from '../../core/domain/catalogue';
import { Role } from '../../core/auth/role';

// Ported from servicesPage() for the signed-in Owner, Company and Agent in assets/app.js: the catalogue of services as
// cards. Each card opens the service form in the signed-in role's own area.
@Component({
  selector: 'app-services-page',
  imports: [AppShellComponent, ServiceCardsComponent],
  template: `
    <app-app-shell [role]="role()" path="services">
      <div class="page-head"><div><p class="eyebrow">Service catalogue</p><h1>Start a maritime service</h1><p>Services are limited to the signed-in Owner or Company context.</p></div></div>
      <app-service-cards [services]="services()" [scope]="role()" />
    </app-app-shell>
  `,
})
export class ServicesPageComponent {
  readonly role = input.required<Role>();
  protected readonly services = computed(() => catalogueServices());
}
