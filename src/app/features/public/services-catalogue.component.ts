import { Component, computed, signal } from '@angular/core';
import { PublicLayoutComponent } from '../../shared/public-layout.component';
import { ServiceCardsComponent } from '../../shared/service-cards.component';
import { catalogueServices, CATEGORIES } from '../../core/domain/catalogue';
import type { Service } from '../../core/domain/catalogue.model';

// Ported from publicPage("Maritime services") and setupServiceCatalog() in assets/app.js.
// A card shows when its searchable text contains the term AND its category matches the chosen filter.
@Component({
  selector: 'app-services-catalogue',
  imports: [PublicLayoutComponent, ServiceCardsComponent],
  template: `
    <app-public-layout pageTitle="Maritime services">
      <div class="page-head"><div><p class="eyebrow">Service catalogue</p><h1>Maritime services for vessels and organizations</h1><p>Search the catalogue or browse by category to review requirements, fees, documents, and expected processing times.</p></div></div>
      <div class="catalog-tools">
        <label class="field">
          <span class="sr-only">Search services</span>
          <input id="service-search" type="search" placeholder="Search maritime services…" data-service-search
            [value]="term()" (input)="onSearch($event)">
        </label>
        <div class="filter-chips">
          <button class="filter-chip" [class.active]="category() === 'all'" type="button" data-service-filter="all" (click)="category.set('all')">All services</button>
          @for (item of categories; track item) {
            <button class="filter-chip" [class.active]="category() === item" type="button" [attr.data-service-filter]="item" (click)="category.set(item)">{{ item }}</button>
          }
        </div>
      </div>
      <div data-service-catalog>
        <app-service-cards [services]="services" [isHidden]="isHidden()" />
      </div>
    </app-public-layout>
  `,
})
export class ServicesCatalogueComponent {
  protected readonly services: readonly Service[] = catalogueServices();
  protected readonly categories = CATEGORIES;
  protected readonly term = signal('');
  protected readonly category = signal<'all' | string>('all');

  // The same test the source applies to data-search and data-category.
  protected readonly isHidden = computed(() => {
    const term = this.term().trim().toLowerCase();
    const category = this.category();
    return (service: Service) => {
      const text = `${service.title} ${service.category} ${service.documents.join(' ')}`.toLowerCase();
      return !text.includes(term) || (category !== 'all' && service.category !== category);
    };
  });

  protected onSearch(event: Event): void {
    this.term.set((event.target as HTMLInputElement).value);
  }
}
