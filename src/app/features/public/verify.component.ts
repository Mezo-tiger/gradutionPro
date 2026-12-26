import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { PublicLayoutComponent } from '../../shared/public-layout.component';
import { StateService } from '../../core/state/state.service';
import { verifyCertificatePublic, verificationUrl, CertificateCheck } from '../../core/domain/public';

// Ported from the "verify" page, its form handler and verificationResult() in assets/app.js.
// A QR code opens verify/<number>, so the number arrives already filled in.
@Component({
  selector: 'app-verify',
  imports: [PublicLayoutComponent],
  template: `
    <app-public-layout pageTitle="Certificate verification">
      <div class="page-head"><div><p class="eyebrow">Public verification</p><h1>Verify a maritime certificate</h1><p>Enter the certificate number or scan its QR code. The result shows only the public record.</p></div></div>
      <form class="card form-grid" data-form="verify" (submit)="onSubmit($event)">
        <div class="field full"><label for="certificate-number">Certificate number</label><input id="certificate-number" name="number" value="{{ preset() }}" placeholder="for example COR-2022-45821" required></div>
        <div class="form-actions field full"><button class="btn btn-primary" type="submit">Verify certificate</button></div>
      </form>
      <div id="verification-result" aria-live="polite">
        @if (result(); as r) {
          @if (!r.found) {
            <div class="callout danger mt-18" role="alert"><strong>Not found.</strong> No certificate matches that number. Check the number and try again.</div>
          } @else {
            <section class="card mt-18">
              <div class="card-head"><div><h2>{{ headline(r.result) }}</h2><p class="mono">{{ r.fields.number }}</p></div><span class="badge" [class.badge-success]="r.result === 'Valid'" [class.badge-warning]="r.result === 'Expired' || r.result === 'Suspended'" [class.danger]="r.result === 'Revoked'">{{ r.result }}</span></div>
              <div class="data-list">
                <div class="data-row"><strong>Vessel</strong><span>{{ r.fields.vesselName }}</span></div>
                <div class="data-row"><strong>Issuing authority</strong><span>{{ r.fields.issuingAuthority }}</span></div>
                <div class="data-row"><strong>Issue date</strong><span>{{ r.fields.issueDate || 'Not recorded' }}</span></div>
                <div class="data-row"><strong>Expiry date</strong><span>{{ r.fields.expiryDate || 'Not recorded' }}</span></div>
                <div class="data-row"><strong>Verified at</strong><span>{{ utc(r.fields.verifiedAt) }} UTC</span></div>
              </div>
              <p class="meta">{{ r.result === 'Valid' ? 'This record matches the registry.' : 'Do not rely on this certificate for operations until its status is confirmed by the authority.' }}</p>
              <div [innerHTML]="qrHtml()"></div>
            </section>
          }
        }
      </div>
      <p class="meta mt-18">Need to check your eligibility first? <a href="#/public/precheck">Start the eligibility check</a>.</p>
    </app-public-layout>
  `,
})
export class VerifyComponent implements OnInit {
  private readonly state = inject(StateService);
  private readonly sanitizer = inject(DomSanitizer);
  // Bound from the route: the number a QR code carries, or empty.
  readonly number = input<string>('');
  protected readonly preset = computed(() => this.number());
  protected readonly result = signal<CertificateCheck | null>(null);
  // Built once per result, not on every change-detection pass.
  protected readonly qrHtml = computed<SafeHtml | null>(() => {
    const r = this.result();
    return r && r.found ? this.qr(r.fields.number) : null;
  });

  // Route inputs are set after the constructor runs, so a preset number is read here.
  ngOnInit(): void {
    const preset = this.number();
    if (preset) this.result.set(verifyCertificatePublic(this.state.repository.getState() as never, preset));
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    const value = new FormData(event.target as HTMLFormElement).get('number') as string;
    this.result.set(verifyCertificatePublic(this.state.repository.getState() as never, value));
  }

  protected headline(result: string): string {
    return ({ Valid: 'Certificate is valid', Expired: 'Certificate has expired', Suspended: 'Certificate is suspended', Revoked: 'Certificate has been revoked' } as Record<string, string>)[result];
  }

  protected utc(iso: string): string {
    return iso.slice(0, 16).replace('T', ' ');
  }

  // Same QR code as the certificate wallet: the vendored generator draws the verification address.
  protected qr(number: string): SafeHtml {
    const w = window as unknown as { qrcode?: (type: number, level: string) => { addData(t: string): void; make(): void; createSvgTag(cell: number, margin: number, alt: string, title: string): string } };
    if (typeof w.qrcode !== 'function') return this.sanitizer.bypassSecurityTrustHtml('<p class="meta">QR code unavailable.</p>');
    const qr = w.qrcode(0, 'M');
    qr.addData(verificationUrl(number, `${location.origin}${location.pathname}`));
    qr.make();
    const label = `Verification QR for ${number}`;
    return this.sanitizer.bypassSecurityTrustHtml(`<figure class="qr-code" style="margin:12px 0 0;max-width:150px">${qr.createSvgTag(4, 2, label, label)}<figcaption class="meta">Scan to verify</figcaption></figure>`);
  }
}
