import { Component, computed, input } from '@angular/core';
import { PublicLayoutComponent } from '../../shared/public-layout.component';
import { ServicesCatalogueComponent } from './services-catalogue.component';
import { money } from '../../core/format';
import { SERVICES } from '../../core/domain/catalogue.data';
import type { Service } from '../../core/domain/catalogue.model';
import { requiredDocuments } from '../../core/domain/documents';
import { feeBreakdown } from '../../core/domain/fees';
import { audienceSummary, processingStages, serviceChecklist, serviceQuestions } from '../../core/domain/service-details';

// Ported from serviceDetailsPage() in assets/app.js. An unknown id shows the catalogue, as the source does.
@Component({
  selector: 'app-service-detail',
  imports: [PublicLayoutComponent, ServicesCatalogueComponent],
  template: `
    @if (service(); as service) {
      <app-public-layout [pageTitle]="service.title">
        <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="#/public/landing">Home</a><span>/</span><a href="#/public/services">Services</a><span>/</span><span>{{ service.title }}</span></nav>
        <div class="page-head"><div><p class="eyebrow">{{ service.category }}</p><h1>{{ service.title }}</h1><p>Check eligibility, required documents, fees and processing stages before you sign in.</p></div><a class="btn btn-primary" [attr.href]="'#/public/precheck/' + service.id">Check eligibility</a></div>
        <div class="service-summary-strip">
          <div><span>Service fee</span><strong>{{ service.fee ? money(service.fee) : 'No service fee' }}</strong></div>
          <div><span>Estimated processing</span><strong>{{ service.duration }}</strong></div>
          <div><span>Who can apply</span><strong>{{ audience(service) }}</strong></div>
          <div><span>Status</span><strong>{{ service.status }}</strong></div>
        </div>
        <div class="grid-2 service-detail-grid">
          <section>
            <div class="card"><div class="card-head"><h2>Eligibility checklist</h2></div><ul class="checklist">@for (item of checklist(service); track item) {<li>{{ item }}</li>}</ul><p class="meta">Eligibility is checked again when you start, against your actual vessel and account.</p></div>
            <div class="card"><div class="card-head"><h2>Required documents</h2></div><div class="data-list">@for (doc of documents(service); track doc.name) {<div class="data-row"><strong>{{ doc.name }}</strong><span>{{ doc.formats.join(', ') }} · max {{ doc.maxSizeMb }} MB</span></div>}</div><p class="meta">The list is generated from the vessel type, tonnage and your account. Documents expiring within 30 days show a warning but are accepted.</p></div>
            <div class="card"><div class="card-head"><h2>Fee breakdown</h2></div><div class="data-list">@for (item of fees(service); track item.label) {<div class="data-row"><strong>{{ item.label }}</strong><span>{{ money(item.amount) }}</span></div>}</div><p class="meta">Tonnage and inspection fees are added when they apply to your vessel. Amounts are placeholders until the approved tariff is loaded.</p></div>
            <div class="card"><div class="card-head"><h2>Processing stages</h2></div><ol class="stage-row">@for (stage of stages(service); track stage; let i = $index) {<li><span>{{ i + 1 }}</span>{{ stage }}</li>}</ol></div>
          </section>
          <aside>
            <div class="card sticky-card"><div class="card-head"><h2>Before you start</h2></div><p class="muted">You will sign in before the application form opens. Nothing is submitted from this page.</p><a class="btn btn-primary full-width mt-18" [attr.href]="'#/public/precheck/' + service.id">Check eligibility</a></div>
            <div class="card"><div class="card-head"><h2>Questions</h2></div>@for (qa of questions(service); track qa[0]) {<details class="faq"><summary>{{ qa[0] }}</summary><p class="muted">{{ qa[1] }}</p></details>}</div>
            <div class="card"><div class="card-head"><h2>Need help?</h2></div><p class="muted">Contact the Maritime Support Centre if you need help with requirements or account access.</p><a class="btn btn-secondary full-width mt-18" href="#/public/contact">Contact support</a></div>
          </aside>
        </div>
      </app-public-layout>
    } @else {
      <app-services-catalogue />
    }
  `,
})
export class ServiceDetailComponent {
  // Bound from the route (withComponentInputBinding), the same id the hash route carries.
  readonly id = input<string>('');
  protected readonly money = money;
  protected readonly service = computed(() => SERVICES.find(item => item.id === this.id()) ?? null);
  protected audience = audienceSummary;
  protected checklist = serviceChecklist;
  protected stages = processingStages;
  protected questions = serviceQuestions;
  protected documents(service: Service) {
    return requiredDocuments(service, null, 'owner');
  }
  protected fees(service: Service) {
    return feeBreakdown(service, null).items;
  }
}
