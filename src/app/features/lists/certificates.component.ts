import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { AppShellComponent } from '../../shared/app-shell.component';
import { StateService } from '../../core/state/state.service';
import { Role } from '../../core/auth/role';
import { RoleId } from '../../core/domain/domain';
import { visibleVessels } from '../../core/domain/visibility';
import { verificationUrl } from '../../core/domain/public';
import { qrFigureHtml } from '../../core/qr';
import { badgeType, formatDate } from '../../core/format';
import { savePdf, saveText, printSheet, certificatePartyOf, CertificateRecord, VesselRecord } from '../../core/files/certificate-actions';
import { TemplateParty } from '../../core/files/certificate-template';

// Ported from certificatesPage() in assets/app.js: the certificates of the vessels the role may see, each with its
// verification code. Download and print need the certificate document, which is not connected in this step.
@Component({
  selector: 'app-certificates',
  imports: [AppShellComponent],
  template: `
    <app-app-shell [role]="role()" path="certificates">
      <div class="page-head"><div><p class="eyebrow">Certificate registry</p><h1>{{ heading() }}</h1><p>Certificates remain traceable to the vessel and originating application.</p></div></div>
      <div class="grid-3">
        @for (certificate of certificates(); track certificate.id) {
          <article class="card">
            <div class="card-head"><div><h2>{{ certificate.type }}</h2><p class="mono">{{ certificate.number }}</p></div><span class="badge badge-{{ tone(certificate.status) }}">{{ certificate.status }}</span></div>
            <div [innerHTML]="qr(certificate.number)"></div>
            <div class="form-actions"><button class="btn btn-secondary btn-sm" type="button" data-action="download-certificate" [attr.data-id]="certificate.id" (click)="pdf(certificate.id)">Download PDF</button></div>
            <div class="data-list">
              <div class="data-row"><strong>Vessel</strong><span>{{ vesselName(certificate.vesselId) }}</span></div>
              <div class="data-row"><strong>Expires</strong><span>{{ date(certificate.expiresAt) }}</span></div>
              <div class="data-row"><strong>Source application</strong><span class="mono">{{ certificate.applicationId || 'Legacy record' }}</span></div>
            </div>
            <div class="form-actions"><button class="btn btn-secondary btn-sm" type="button" data-action="certificate-download" [attr.data-id]="certificate.id" (click)="text(certificate.id)">Download</button><button class="btn btn-primary btn-sm" type="button" data-action="certificate-print" [attr.data-id]="certificate.id" (click)="print(certificate.id)">Print certificate</button></div>
          </article>
        } @empty {
          <div class="empty-state"><h3>No certificates</h3><p>Issued certificates in your scope will appear here.</p></div>
        }
      </div>
    </app-app-shell>
  `,
})
export class CertificatesComponent {
  private readonly state = inject(StateService);
  private readonly sanitizer = inject(DomSanitizer);
  readonly role = input.required<Role>();
  protected readonly tone = badgeType;
  protected readonly date = formatDate;

  protected readonly heading = computed(() => {
    if (this.role() === 'officer') return 'Certificate reviews';
    if (this.role() === 'manager') return 'Generated certificates';
    return 'Certificates';
  });

  private readonly snapshot = computed(() => {
    this.state.version();
    return this.state.repository.getState() as never as Record<string, any>;
  });
  protected readonly certificates = computed(() => {
    const ids = new Set((visibleVessels(this.snapshot() as never, this.role() as RoleId) as unknown as { id: string }[]).map(item => item.id));
    return (this.snapshot()['certificates'] as { id: string; vesselId: string | null; number: string; type: string; status: string; expiresAt: string; applicationId?: string }[]).filter(item => ids.has(item.vesselId ?? ''));
  });

  private found(id: string): { certificate: CertificateRecord; vessel: VesselRecord | undefined } | null {
    const snap = this.snapshot();
    const certificate = (snap['certificates'] as CertificateRecord[]).find(item => item.id === id);
    if (!certificate) return null;
    const vessel = (snap['vessels'] as (VesselRecord & { id: string })[]).find(item => item.id === certificate.vesselId);
    return { certificate, vessel };
  }

  // The certificate is issued to the company of a company vessel, or to the owner of an individual vessel.
  private party(vesselId: string | null): TemplateParty | undefined {
    return certificatePartyOf(this.snapshot(), vesselId);
  }


  protected pdf(id: string): void {
    const f = this.found(id);
    if (f) void savePdf(f.certificate, f.vessel, this.party(f.certificate.vesselId));
  }

  protected text(id: string): void {
    const f = this.found(id);
    if (f) saveText(f.certificate, f.vessel);
  }

  protected print(id: string): void {
    const f = this.found(id);
    if (f) void printSheet(f.certificate, f.vessel, this.party(f.certificate.vesselId));
  }

  protected vesselName(vesselId: string | null): string {
    return (this.snapshot()['vessels'] as { id: string; name: string }[]).find(item => item.id === vesselId)?.name ?? '';
  }

  // The verification code of each certificate points at this page's own address, as in the source.
  protected qr(number: string): SafeHtml {
    const base = `${location.origin}${location.pathname}`;
    return this.sanitizer.bypassSecurityTrustHtml(qrFigureHtml(verificationUrl(number, base), `Verification QR for ${number}`));
  }
}
