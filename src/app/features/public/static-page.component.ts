import { Component, input } from '@angular/core';
import { PublicLayoutComponent } from '../../shared/public-layout.component';
import { badgeType } from '../../core/format';
import { inject } from '@angular/core';
import { ToastService } from '../../core/ui/toast.service';

// Ported from the static public pages in assets/app.js: about, process, announcements, legal and password recovery.
// The copy is the source's copy, word for word. The page is chosen by the route's data.
@Component({
  selector: 'app-static-page',
  imports: [PublicLayoutComponent],
  template: `
    @switch (page()) {
      @case ('about') {
        <app-public-layout pageTitle="About the platform">
          <div class="page-head"><div><p class="eyebrow">National maritime gateway</p><h1>Connected services for a safer, more efficient maritime sector</h1><p>The platform coordinates vessel, certificate, inspection, payment, and regulatory services across clearly defined responsibilities.</p></div></div>
          <div class="grid-2"><section class="card content-card"><h2>Platform purpose</h2><p>Maritime Digital Services gives Ship Owners and authorized Companies a single place to manage vessel records and service applications. Reviewing Officers validate information and evidence, Managers make authorized final decisions, and Platform Administrators govern service and permission configuration.</p><p>This separation improves traceability and prevents operational authority from being granted through configuration access.</p></section><aside class="card"><div class="card-head"><h2>Service principles</h2></div><div class="data-list"><div class="data-row"><strong>Responsible ownership</strong><span>Records are scoped to the correct Owner or Company</span></div><div class="data-row"><strong>Transparent processing</strong><span>Every status reflects a meaningful stage</span></div><div class="data-row"><strong>Controlled authority</strong><span>Review, decision, payment, and issuance are separate</span></div><div class="data-row"><strong>Bilingual access</strong><span>English LTR and Arabic RTL</span></div></div></aside></div>
          <section class="public-metrics"><div><strong>12</strong><span>Digital service types</span></div><div><strong>5</strong><span>Purpose-built role areas</span></div><div><strong>24/7</strong><span>Online account access</span></div><div><strong>1</strong><span>Consistent application record</span></div></section>
        </app-public-layout>
      }
      @case ('process') {
        <app-public-layout pageTitle="Application process">
          <div class="page-head"><div><p class="eyebrow">How services work</p><h1>From service selection to final outcome</h1><p>Understand the parties, evidence, financial responsibilities, and decision stages in a maritime application.</p></div></div>
          <div class="process-detail">
            @for (step of steps; track step[0]) {
              <article><span>{{ step[0] }}</span><div><h2>{{ step[1] }}</h2><p>{{ step[2] }}</p></div></article>
            }
          </div>
        </app-public-layout>
      }
      @case ('announcements') {
        <app-public-layout pageTitle="Announcements">
          <div class="page-head"><div><p class="eyebrow">Notices &amp; updates</p><h1>Maritime service announcements</h1><p>Service changes, planned maintenance, regulatory reminders, and newly available digital services.</p></div></div>
          <div class="announcement-list">
            @for (item of announcements; track item[1]) {
              <article class="card"><div><span class="badge badge-{{ badge(item[0]) }}">{{ item[0] }}</span></div><h2>{{ item[1] }}</h2><p>{{ item[3] }}</p><time>{{ item[2] }}</time></article>
            }
          </div>
        </app-public-layout>
      }
      @case ('legal') {
        <app-public-layout pageTitle="Legal information">
          <div class="page-head"><div><p class="eyebrow">Governance</p><h1>Privacy, security, accessibility, and terms</h1><p>Review how the production service will protect personal, organization, vessel, and financial information.</p></div></div>
          <div class="grid-3">
            @for (item of legal; track item[0]) {
              <section class="card"><div class="card-head"><h2>{{ item[0] }}</h2></div><p class="muted">{{ item[1] }}</p></section>
            }
          </div>
        </app-public-layout>
      }
      @case ('forgot-password') {
        <app-public-layout pageTitle="Password recovery">
          <div class="auth-inline">
            <div class="page-head"><div><p class="eyebrow">Account access</p><h1>Reset your password</h1><p>Enter the email address associated with your maritime services account.</p></div></div>
            <form class="card form-grid" data-form="password-reset" (submit)="onReset($event)">
              <div class="field full"><label>Email address</label><input name="email" type="email" required></div>
              <div class="form-actions field full"><button class="btn btn-primary" type="submit">Send reset instructions</button></div>
            </form>
          </div>
        </app-public-layout>
      }
    }
  `,
})
export class StaticPageComponent {
  // From the route data: which page to show.
  readonly page = input<string>('about');
  protected readonly badge = badgeType;
  private readonly toast = inject(ToastService);
  protected readonly steps: [string, string, string][] = [
    ['01', 'Choose the correct service', 'Review service eligibility, vessel relationship, fees, and required evidence.'],
    ['02', 'Prepare and submit', 'Complete the service form and attach each mandatory document to the correct vessel and application.'],
    ['03', 'Officer review', 'The assigned Officer validates vessel information, documents, eligibility, and inspection results. The Officer may request more information or send a recommendation.'],
    ['04', 'Respond when required', 'The responsible Owner or Company uploads corrected evidence. The application returns to review without losing its history.'],
    ['05', 'Financial clearance', 'A Manager creates an invoice for the actual responsible party or records an authorized waiver with a mandatory reason.'],
    ['06', 'Final decision', 'The Manager considers the Officer recommendation and all required conditions before approving or rejecting.'],
    ['07', 'Issuance and access', 'Certificate issuance is a separate controlled action. Issued records appear in the correct account and vessel history.'],
  ];
  protected readonly announcements: [string, string, string, string][] = [
    ['Service update', 'Updated document requirements for vessel registration', '28 November 2026', 'Applicants must provide a current tonnage certificate and legible proof of ownership.'],
    ['Planned maintenance', 'Certificate verification scheduled maintenance', '24 November 2026', 'Public certificate verification may be briefly unavailable during the maintenance window.'],
    ['New service', 'Follow-up inspection requests available online', '18 November 2026', 'Owners can submit corrective-action evidence and request a follow-up inspection.'],
    ['Reminder', 'Renew certificates before their expiry date', '10 November 2026', 'Review upcoming renewals and allow time for document and inspection checks.'],
  ];
  protected readonly legal: [string, string][] = [
    ['Privacy', 'Personal and organization information must be processed under an approved retention and privacy policy.'],
    ['Security', 'Production access requires secure identity, server-side authorization, audit logging, and protected document storage.'],
    ['Accessibility', 'The service is designed for keyboard navigation, readable focus states, responsive layouts, and bilingual operation.'],
  ];
  // Same as the source: the identity service is not connected, so the visitor is told that and nothing is sent.
  protected onReset(event: Event): void {
    event.preventDefault();
    this.toast.show('If the account exists, password reset instructions will be sent by the identity service.');
  }
}
