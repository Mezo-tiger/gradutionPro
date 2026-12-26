import { Component, inject, input } from '@angular/core';
import { LanguageService } from '../core/i18n/language.service';

// Public header and footer, ported from publicHeader(), brand(), publicFooter() in assets/app.js.
// Links keep the existing hash routes, so every #/public/... address keeps working.
@Component({
  selector: 'app-public-layout',
  template: `
    <div class="public-shell">
      <header class="public-header">
        <a class="brand" href="#/public/landing" aria-label="Maritime Digital Services">
          <img class="brand-logo" src="assets/brand/logo-ship.png" alt="" width="56" height="56">
          <span class="brand-copy"><strong>Maritime Digital Services</strong><span>National Maritime Gateway</span></span>
        </a>
        <nav class="public-nav" aria-label="Primary">
          <a href="#/public/services">Services</a>
          <a href="#/public/process">How it works</a>
          <a href="#/public/verify">Verify Certificate</a>
          <a href="#/public/support">Support</a>
          <a href="#/public/about">About</a>
        </nav>
        <div class="header-actions">
          <button class="icon-button" type="button" [attr.aria-label]="lang.isArabic() ? 'English' : 'العربية'" (click)="lang.toggle()">{{ lang.isArabic() ? 'EN' : 'AR' }}</button>
          <a class="btn btn-primary btn-sm" href="#/public/login">Sign in</a>
        </div>
      </header>
      <main id="main" [class.public-section]="!!pageTitle()" [attr.aria-label]="pageTitle()">
        <ng-content />
      </main>
      <footer class="public-footer">
        <div class="footer-grid">
          <div>
            <h4>Maritime Digital Services</h4>
            <p>A single national gateway for vessel registration, certification, inspections, payments, and regulatory services.</p>
          </div>
          <div>
            <h4>Platform</h4>
            <a href="#/public/about">About the platform</a>
            <a href="#/public/services">Services</a>
            <a href="#/public/process">Application process</a>
            <a href="#/public/verify">Verify Certificate</a>
          </div>
          <div>
            <h4>Support</h4>
            <a href="#/public/support">Support centre</a>
            <a href="#/public/announcements">Announcements</a>
            <a href="#/public/legal">Accessibility</a>
          </div>
          <div>
            <h4>Legal</h4>
            <a href="#/public/legal">Privacy</a>
            <a href="#/public/legal">Terms of use</a>
          </div>
        </div>
      </footer>
    </div>
  `,
})
export class PublicLayoutComponent {
  protected readonly lang = inject(LanguageService);
  // Pages with a title wrap their content in the page section, as publicPage() does in the source.
  readonly pageTitle = input<string | null>(null);
}
