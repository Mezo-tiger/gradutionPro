import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildCertificatePdf, CertificatePdfInput } from './certificate-pdf';

function stubQr(): void {
  const modules = 21;
  window.qrcode = () => ({
    addData: () => undefined,
    make: () => undefined,
    getModuleCount: () => modules,
    isDark: (row: number, col: number) => (row + col) % 3 === 0,
  });
}

function input(overrides: Partial<CertificatePdfInput> = {}): CertificatePdfInput {
  return {
    title: 'Certificate of Registry',
    authority: 'National Maritime Authority',
    intro: 'This certifies that the vessel described below is recorded in the national maritime register.',
    owner: 'Al Bahri Shipping LLC',
    rows: [{ label: 'Vessel name', value: 'MV Ocean Star' }, { label: 'IMO number', value: 'IMO 9384721' }],
    qrUrl: 'https://example.test/#/public/verify/COR-2022-45821',
    footer: ['Verify this certificate at: https://example.test/#/public/verify/COR-2022-45821'],
    frame: { jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), width: 1684, height: 1191 },
    logo: { width: 2, height: 2, rgbZ: new Uint8Array([1, 2, 3]), alphaZ: new Uint8Array([4, 5]) },
    signatures: [
      { width: 2, height: 2, rgbZ: new Uint8Array([6, 7, 8]), alphaZ: new Uint8Array([9, 10]) },
      { width: 2, height: 2, rgbZ: new Uint8Array([11, 12, 13]), alphaZ: new Uint8Array([14, 15]) },
    ],
    ...overrides,
  };
}

function text(bytes: Uint8Array): string {
  return Array.from(bytes, byte => String.fromCharCode(byte)).join('');
}

describe('certificate PDF', () => {
  beforeEach(stubQr);
  afterEach(() => { delete (window as { qrcode?: unknown }).qrcode; });

  it('is a single landscape A4 page', () => {
    const pdf = text(buildCertificatePdf(input()));
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).toContain('/MediaBox [0 0 842 595]');
    expect(pdf).toContain('/Count 1');
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
  });

  it('places the frame, the logo and its transparency mask as image objects', () => {
    const pdf = text(buildCertificatePdf(input()));
    expect(pdf).toContain('/Filter /DCTDecode');
    expect(pdf).toContain('/Filter /FlateDecode /SMask 9 0 R');
    expect(pdf).toContain('/ColorSpace /DeviceGray');
    expect(pdf).toContain('/Frame Do');
    expect(pdf).toContain('/Logo Do');
  });

  it('draws the watermark lightly, the logo twice (the background and the top), and the two signatures with no stamp', () => {
    const pdf = text(buildCertificatePdf(input()));
    expect(pdf).toContain('/ca 0.035 /CA 0.035');
    expect(pdf.match(/\/Logo Do/g)?.length).toBe(2);
    expect(pdf.match(/\/Sig1 Do/g)?.length).toBe(1);
    expect(pdf.match(/\/Sig2 Do/g)?.length).toBe(1);
    expect(pdf).not.toContain('/Stamp');
  });

  it('prints the owner line only when one is given', () => {
    expect(text(buildCertificatePdf(input()))).toContain('Al Bahri Shipping LLC');
    expect(text(buildCertificatePdf(input({ owner: null })))).not.toContain('Al Bahri Shipping LLC');
  });

  it('writes a cross-reference table whose offsets point at the objects', () => {
    const bytes = buildCertificatePdf(input());
    const pdf = text(bytes);
    const start = Number(/startxref\n(\d+)\n%%EOF/.exec(pdf)?.[1]);
    expect(pdf.slice(start, start + 4)).toBe('xref');
    const entries = pdf.slice(start).split('\n').filter(line => / 00000 n $/.test(line));
    entries.forEach((entry, index) => {
      const offset = Number(entry.slice(0, 10));
      expect(pdf.slice(offset, offset + `${index + 1} 0 obj`.length)).toBe(`${index + 1} 0 obj`);
    });
  });

  it('refuses to build when the QR generator is missing', () => {
    delete (window as { qrcode?: unknown }).qrcode;
    expect(() => buildCertificatePdf(input())).toThrow('The QR generator is not loaded.');
  });
});
