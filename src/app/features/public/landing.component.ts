import { Component, computed } from '@angular/core';
import { PublicLayoutComponent } from '../../shared/public-layout.component';
import { ServiceCardsComponent } from '../../shared/service-cards.component';
import { catalogueServices } from '../../core/domain/catalogue';

// Ported from landing() in assets/app.js. Same sections, same classes, same copy.
@Component({
  selector: 'app-landing',
  imports: [PublicLayoutComponent, ServiceCardsComponent],
  template: `
    <app-public-layout>
      <section class="hero">
        <div class="hero-media" aria-hidden="true"><video class="hero-video" autoplay [muted]="true" loop playsinline preload="auto" poster="assets/media/hero-poster.jpg"><source src="assets/media/hero-port.mp4" type="video/mp4"></video></div>
        <div class="hero-inner">
          <p class="eyebrow">National maritime authority</p>
          <h1>One trusted gateway for every maritime service.</h1>
          <p class="lead">Register vessels, manage certificates, schedule inspections, settle service invoices, and follow every regulatory decision through a secure national platform.</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="#/public/services">Explore services</a>
            <a class="btn btn-secondary" href="#/public/login">Access maritime services</a>
            <a class="btn btn-ghost hero-text-link" href="#/public/register">Create an account</a>
          </div>
        </div>
      </section>
      <div class="trust-strip">
        <div class="trust-item"><strong>End-to-end online services</strong><span>Submit, track, pay, and receive issued maritime records.</span></div>
        <div class="trust-item"><strong>Transparent processing</strong><span>See reviews, requests, invoices, decisions, and certificate status.</span></div>
        <div class="trust-item"><strong>English and Arabic</strong><span>Use the complete portal in LTR or RTL layouts.</span></div>
      </div>
      <section class="public-section">
        <div class="section-head">
          <div>
            <p class="eyebrow">Maritime services</p>
            <h2>Services for vessels, owners, and companies</h2>
            <p>Review requirements, required documents, expected processing time, and fees before starting an application.</p>
          </div>
          <a class="btn btn-secondary" href="#/public/services">View all services</a>
        </div>
        <app-service-cards [services]="topServices()" />
      </section>
      <section class="feature-band photo-band">
        <div class="feature-band-inner">
          <div>
            <p class="eyebrow">About the platform</p>
            <h2>A coordinated maritime service experience</h2>
            <p>Maritime Digital Services connects vessel owners, authorized companies, reviewing Officers, decision Managers, and platform administrators through one consistent application lifecycle.</p>
            <a class="btn btn-secondary" href="#/public/about">Learn about the platform</a>
          </div>
          <div class="feature-list">
            <article><strong>Clear ownership</strong><span>Every vessel, application, invoice, and certificate belongs to the correct responsible party.</span></article>
            <article><strong>Controlled decisions</strong><span>Officer recommendations and Manager decisions remain distinct and auditable.</span></article>
            <article><strong>Accessible records</strong><span>Issued certificates, documents, payment history, and notices remain available in the correct account.</span></article>
          </div>
        </div>
      </section>
      <section class="public-section">
        <div class="section-head">
          <div>
            <p class="eyebrow">Application process</p>
            <h2>Know what happens at every stage</h2>
            <p>Applications move through defined checks without hiding financial or regulatory responsibilities.</p>
          </div>
          <a class="btn btn-secondary" href="#/public/process">View full process</a>
        </div>
        <div class="process-grid">
          @for (step of steps; track step.title; let i = $index) {
            <article class="process-step"><span>{{ pad(i + 1) }}</span><h3>{{ step.title }}</h3><p>{{ step.copy }}</p></article>
          }
        </div>
      </section>
      <section class="public-section announcements-section">
        <div class="section-head">
          <div>
            <p class="eyebrow">Announcements &amp; updates</p>
            <h2>Latest maritime service notices</h2>
          </div>
          <a class="btn btn-secondary" href="#/public/announcements">View all announcements</a>
        </div>
        <div class="announcement-grid">
          <article class="announcement-card"><span class="badge badge-info">Service update</span><h3>Updated document requirements for vessel registration</h3><p>Review the latest ownership and tonnage evidence requirements before submission.</p><time>28 November 2026</time></article>
          <article class="announcement-card"><span class="badge badge-warning">Planned maintenance</span><h3>Certificate verification service maintenance</h3><p>Public verification may be briefly unavailable during scheduled maintenance.</p><time>24 November 2026</time></article>
          <article class="announcement-card"><span class="badge badge-success">New service</span><h3>Follow-up inspection requests now available online</h3><p>Submit corrective-action evidence and request a follow-up inspection from your account.</p><time>18 November 2026</time></article>
        </div>
      </section>
      <section class="public-cta photo-cta">
        <div>
          <p class="eyebrow">Ready to begin?</p>
          <h2>Access your maritime services account</h2>
          <p>Sign in to manage vessels and applications, or create an account for a Ship Owner or Company.</p>
        </div>
        <div class="hero-actions"><a class="btn btn-primary" href="#/public/login">Sign in</a><a class="btn btn-secondary" href="#/public/register">Create an account</a></div>
      </section>
    </app-public-layout>
  `,
})
export class LandingComponent {
  protected readonly topServices = computed(() => catalogueServices().slice(0, 6));
  protected readonly steps = [
    { title: 'Choose a service', copy: 'Review eligibility, fees, and documents before starting.' },
    { title: 'Submit your application', copy: 'Complete the form and attach the required evidence.' },
    { title: 'Authority review', copy: 'An Officer validates information and records a recommendation.' },
    { title: 'Decision and payment', copy: 'The responsible party settles an invoice or a Manager records an authorized waiver.' },
    { title: 'Receive your outcome', copy: 'Track the final decision and access issued certificates in your account.' },
  ];
  protected pad(n: number): string {
    return String(n).padStart(2, '0');
  }
}
