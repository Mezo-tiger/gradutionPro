import { buildCertificatePdf, EncodedImage } from './certificate-pdf';
import { certificateRows, issuedToLine, TemplateCertificate, TemplateParty, TemplateVessel } from './certificate-template';
import { downloadText } from './document-content';
import { ISSUING_AUTHORITY, verificationUrl } from '../domain/public';

export type CertificateRecord = TemplateCertificate & { id: string; vesselId: string | null };
export type VesselRecord = TemplateVessel;

const FRAME_SIZE = { width: 1684, height: 1191 };

function assetUrl(path: string): string {
  return new URL(`assets/${path}`, document.baseURI).href;
}

async function fetchBytes(path: string): Promise<Uint8Array | undefined> {
  try {
    const response = await fetch(assetUrl(path));
    return response.ok ? new Uint8Array(await response.arrayBuffer()) : undefined;
  } catch {
    return undefined;
  }
}

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Decodes the PNG logo in the browser and splits it into colour and alpha, so the PDF keeps its real transparency.
async function encodeLogo(path: string): Promise<EncodedImage | undefined> {
  try {
    const response = await fetch(assetUrl(path));
    if (!response.ok) return undefined;
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) return undefined;
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const pixels = bitmap.width * bitmap.height;
    const rgb = new Uint8Array(pixels * 3);
    const alpha = new Uint8Array(pixels);
    for (let i = 0; i < pixels; i += 1) {
      rgb[i * 3] = data[i * 4];
      rgb[i * 3 + 1] = data[i * 4 + 1];
      rgb[i * 3 + 2] = data[i * 4 + 2];
      alpha[i] = data[i * 4 + 3];
    }
    return { width: bitmap.width, height: bitmap.height, rgbZ: await deflate(rgb), alphaZ: await deflate(alpha) };
  } catch {
    return undefined;
  }
}

export async function certificatePdf(certificate: CertificateRecord, vessel: VesselRecord | undefined, party?: TemplateParty): Promise<Uint8Array> {
  const [frameJpeg, logo, sig1, sig2] = await Promise.all([fetchBytes('certificate/frame.jpg'), encodeLogo('certificate/logo-official.png'), encodeLogo('certificate/sig-1.png'), encodeLogo('certificate/sig-2.png')]);
  if (!frameJpeg || !logo || !sig1 || !sig2) throw new Error('The certificate artwork could not be loaded.');
  const base = `${location.origin}${location.pathname}`;
  return buildCertificatePdf({
    title: certificate.type,
    authority: `Issued by ${ISSUING_AUTHORITY}`,
    intro: 'This certifies that the vessel described below is recorded in the national maritime register.',
    owner: issuedToLine(party),
    rows: certificateRows(certificate, vessel),
    qrUrl: verificationUrl(certificate.number, base),
    footer: [`Verify this certificate at: ${verificationUrl(certificate.number, base)}`],
    frame: { jpeg: frameJpeg, ...FRAME_SIZE },
    logo,
    signatures: [sig1, sig2],
  });
}

export async function savePdf(certificate: CertificateRecord, vessel: VesselRecord | undefined, party?: TemplateParty): Promise<void> {
  const bytes = await certificatePdf(certificate, vessel, party);
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${certificate.number}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function saveText(certificate: CertificateRecord, vessel: VesselRecord | undefined): void {
  const content = `MARITIME DIGITAL SERVICES\n${certificate.type}\n\nCertificate number: ${certificate.number}\nVessel: ${vessel?.name}\nIMO number: ${vessel?.imo}\nRegistration: ${vessel?.registration}\nStatus: ${certificate.status}\nExpiry: ${certificate.expiresAt}`;
  downloadText(`${certificate.number}.txt`, content);
}

// Print: the same certificate as the download. The tab opens at once (so the browser allows it), then the PDF is loaded into it.
export async function printSheet(certificate: CertificateRecord, vessel: VesselRecord | undefined, party?: TemplateParty): Promise<void> {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;
  try {
    const bytes = await certificatePdf(certificate, vessel, party);
    const url = URL.createObjectURL(new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' }));
    printWindow.document.open();
    printWindow.document.write(`<!doctype html><title>Certificate</title><body style="margin:0"><iframe id="certificate" src="${url}" style="border:0;width:100vw;height:100vh"></iframe><script>document.getElementById('certificate').onload=function(){this.contentWindow.print();};</script></body>`);
    printWindow.document.close();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    printWindow.close();
  }
}

// The certificate is issued to the company of a company vessel, or to the owner of an individual vessel (the same rule as the list).
export function certificatePartyOf(snap: Record<string, any>, vesselId: string | null): TemplateParty | undefined {
  const vessel = (snap['vessels'] as { id: string; ownerId: string | null; organizationId: string | null }[]).find(item => item.id === vesselId);
  if (!vessel) return undefined;
  if (vessel.organizationId) {
    const organization = (snap['organizations'] as { id: string; name: string }[]).find(item => item.id === vessel.organizationId);
    return organization ? { kind: 'company', name: organization.name } : undefined;
  }
  const owner = (snap['users'] as { ownerId?: string | null; name: string }[]).find(item => vessel.ownerId !== null && item.ownerId === vessel.ownerId);
  return owner ? { kind: 'individual', name: owner.name } : undefined;
}
