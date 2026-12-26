import { Component, input } from '@angular/core';
import { money } from '../core/format';
import type { Service } from '../core/domain/catalogue.model';

// Ported from serviceCards() in assets/app.js. Same markup, so the existing styles apply unchanged.
@Component({
  selector: 'app-service-cards',
  template: `
    <div class="service-grid">
      @for (service of services(); track service.id; let i = $index) {
        <article class="service-card" data-service-card [hidden]="isHidden()(service)" [attr.data-category]="service.category"
          [attr.data-search]="(service.title + ' ' + service.category + ' ' + service.documents.join(' ')).toLowerCase()">
          <img class="service-photo" [src]="photo(i)" alt="" width="640" height="360" loading="lazy">
          <div class="service-icon" aria-hidden="true">{{ pad(i + 1) }}</div>
          <h3>{{ service.title }}</h3>
          <p>{{ service.category }} · {{ service.fee ? money(service.fee) : 'No service fee' }}</p>
          <a class="card-link" [attr.href]="'#/' + scope() + '/service/' + service.id">View service</a>
        </article>
      }
    </div>
  `,
})
export class ServiceCardsComponent {
  readonly services = input.required<readonly Service[]>();
  // Lets a page hide cards without rebuilding the list (the source sets the hidden attribute).
  readonly isHidden = input<(service: Service) => boolean>(() => false);
  // Where a card's link goes: the public pages, or the signed-in role's own area (as serviceCards() does).
  readonly scope = input<string>('public');
  protected readonly money = money;
  // Photos from the client's library, used in turn across the cards.
  private static readonly PHOTOS = ['container-ship-night-port', 'aerial-container-port', 'cargo-ship-port-generated', 'military-ships-harbour', 'sailboats-bay', 'container-unloading-dock', 'shipping-delivering-cargo', 'port-cranes-bridge', 'fishing-boat-sunrise', 'container-freight-port', 'logistics-concept', 'ship-aerial-blue'];
  protected photo(i: number): string {
    const list = ServiceCardsComponent.PHOTOS;
    return `assets/media/photos/${list[i % list.length]}.jpg`;
  }
  protected pad(n: number): string {
    return String(n).padStart(2, '0');
  }
}
