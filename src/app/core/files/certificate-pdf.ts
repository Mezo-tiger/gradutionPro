import { CERTIFICATE_PAGE, CERTIFICATE_WATERMARK_OPACITY, CertificateRow } from './certificate-template';
import { HELVETICA_WIDTHS, TIMES_BOLD_WIDTHS } from './pdf-metrics';

declare global {
  interface Window {
    qrcode?: (typeNumber: number, errorCorrectionLevel: string) => {
      addData(data: string): void;
      make(): void;
      getModuleCount(): number;
      isDark(row: number, col: number): boolean;
    };
  }
}

export interface EncodedImage {
  width: number;
  height: number;
  rgbZ: Uint8Array;
  alphaZ: Uint8Array;
}

export interface CertificatePdfInput {
  title: string;
  authority: string;
  intro: string;
  owner: string | null;
  rows: CertificateRow[];
  qrUrl: string;
  footer: string[];
  frame: { jpeg: Uint8Array; width: number; height: number };
  logo: EncodedImage;
  signatures: [EncodedImage, EncodedImage];
}

const NAVY = '0.04 0.16 0.27';
const INK = '0.09 0.17 0.23';
const GREY = '0.42 0.48 0.53';
const RULE = '0.63 0.67 0.72';

const TABLE = { x: 241, width: 360, split: 145, top: 345, bottom: 180 };

export function buildCertificatePdf(input: CertificatePdfInput): Uint8Array {
  if (typeof window.qrcode !== 'function') throw new Error('The QR generator is not loaded.');
  const { width: pageW, height: pageH } = CERTIFICATE_PAGE;
  const ops: string[] = [];
  ops.push(`q ${pageW} 0 0 ${pageH} 0 0 cm /Frame Do Q`);
  ops.push('q /GS1 gs 460 0 0 460 191 67.5 cm /Logo Do Q');
  ops.push('q 85 0 0 85 378.5 467.5 cm /Logo Do Q');
  ops.push(centred(input.authority, 'F2', 13, NAVY, 455));
  ops.push(centred(input.title, 'F2', 29, NAVY, 423));
  ops.push(centred(input.intro, 'F1', 11.5, INK, 394));
  if (input.owner) ops.push(centred(input.owner, 'F2', 22, NAVY, 363));
  drawTable(ops, input.rows);
  drawSignatures(ops);
  drawQr(ops, input.qrUrl);
  input.footer.forEach((line, index) => ops.push(centred(line, 'F1', 7.5, GREY, 74 - index * 13)));
  const content = ops.join('\n');
  const objects = pdfObjects(input, content);
  return serialise(input.title, objects);
}

function drawTable(ops: string[], rows: CertificateRow[]): void {
  const height = TABLE.top - TABLE.bottom;
  const rowH = Math.min(18, height / rows.length);
  const size = rowH < 14 ? 8.5 : 9.5;
  const bottom = TABLE.top - rowH * rows.length;
  ops.push(`${RULE} RG 0.8 w ${TABLE.x} ${bottom} ${TABLE.width} ${TABLE.top - bottom} re S`);
  ops.push(`${RULE} RG 0.5 w ${TABLE.x + TABLE.split} ${bottom} m ${TABLE.x + TABLE.split} ${TABLE.top} l S`);
  rows.forEach((row, index) => {
    const y = TABLE.top - rowH * (index + 1);
    if (index > 0) ops.push(`${RULE} RG 0.5 w ${TABLE.x} ${TABLE.top - rowH * index} m ${TABLE.x + TABLE.width} ${TABLE.top - rowH * index} l S`);
    const baseline = y + (rowH - size) / 2 + 2;
    ops.push(`BT /F1 ${size} Tf ${TABLE.x + 7} ${baseline} Td ${fill(INK)}(${escape(row.label)}) Tj ET`);
    ops.push(`BT /F1 ${size} Tf ${TABLE.x + TABLE.split + 8} ${baseline} Td ${fill(INK)}(${escape(row.value)}) Tj ET`);
  });
}

// The two signature lines, each with the client's signature image above it. No stamp beside them.
function drawSignatures(ops: string[]): void {
  ops.push(`${INK} RG 1.2 w 146 160 m 266 160 l S`);
  ops.push(centred('Issuing officer', 'F1', 9, GREY, 148, 206));
  ops.push(`${INK} RG 1.2 w 526 160 m 646 160 l S`);
  ops.push(centred('Registrar', 'F1', 9, GREY, 148, 586));
  ops.push('q 76 0 0 53 168 168 cm /Sig1 Do Q');
  ops.push('q 76 0 0 50 548 168 cm /Sig2 Do Q');
}

function drawQr(ops: string[], url: string): void {
  const qr = window.qrcode!(0, 'M');
  qr.addData(url);
  qr.make();
  const modules = qr.getModuleCount();
  const size = 65;
  const cell = size / modules;
  const x0 = 692;
  const y0 = 110;
  ops.push(`${NAVY} rg`);
  for (let r = 0; r < modules; r += 1) {
    for (let c = 0; c < modules; c += 1) {
      if (qr.isDark(r, c)) ops.push(`${fixed(x0 + c * cell)} ${fixed(y0 + size - (r + 1) * cell)} ${fixed(cell)} ${fixed(cell)} re f`);
    }
  }
  ops.push(centred('Scan to verify', 'F1', 7.5, GREY, 100, x0 + size / 2));
}

function centred(value: string, font: 'F1' | 'F2', size: number, colour: string, y: number, centre = CERTIFICATE_PAGE.width / 2): string {
  const width = measure(escape(value), font, size);
  return `BT /${font} ${size} Tf ${fixed(centre - width / 2)} ${fixed(y)} Td ${fill(colour)}(${escape(value)}) Tj ET`;
}

// Width in points of an already escaped string, from the real glyph widths of the font it is set in.
function measure(escaped: string, font: 'F1' | 'F2', size: number): number {
  const table = font === 'F2' ? TIMES_BOLD_WIDTHS : HELVETICA_WIDTHS;
  let units = 0;
  for (const character of escaped) {
    const code = character.charCodeAt(0) - 32;
    units += table[code >= 0 && code < table.length ? code : 0];
  }
  return (units / 1000) * size;
}

function fill(colour: string): string {
  return `${colour} rg `;
}

function fixed(value: number): string {
  return Number(value).toFixed(2);
}

function pdfObjects(input: CertificatePdfInput, content: string): (string | Uint8Array)[] {
  const { width: pageW, height: pageH } = CERTIFICATE_PAGE;
  const frame = input.frame;
  const logo = input.logo;
  return [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> /XObject << /Frame 7 0 R /Logo 8 0 R /Sig1 12 0 R /Sig2 14 0 R >> /ExtGState << /GS1 10 0 R /GS2 11 0 R >> >> >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>',
    concat([text(`<< /Type /XObject /Subtype /Image /Width ${frame.width} /Height ${frame.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${frame.jpeg.length} >>\nstream\n`), frame.jpeg, text('\nendstream')]),
    concat([text(`<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /SMask 9 0 R /Length ${logo.rgbZ.length} >>\nstream\n`), logo.rgbZ, text('\nendstream')]),
    concat([text(`<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${logo.alphaZ.length} >>\nstream\n`), logo.alphaZ, text('\nendstream')]),
    `<< /Type /ExtGState /ca ${CERTIFICATE_WATERMARK_OPACITY} /CA ${CERTIFICATE_WATERMARK_OPACITY} >>`,
    '<< /Type /ExtGState /ca 0.9 /CA 0.9 >>',
    concat([text(`<< /Type /XObject /Subtype /Image /Width ${input.signatures[0].width} /Height ${input.signatures[0].height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /SMask 13 0 R /Length ${input.signatures[0].rgbZ.length} >>\nstream\n`), input.signatures[0].rgbZ, text('\nendstream')]),
    concat([text(`<< /Type /XObject /Subtype /Image /Width ${input.signatures[0].width} /Height ${input.signatures[0].height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${input.signatures[0].alphaZ.length} >>\nstream\n`), input.signatures[0].alphaZ, text('\nendstream')]),
    concat([text(`<< /Type /XObject /Subtype /Image /Width ${input.signatures[1].width} /Height ${input.signatures[1].height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /SMask 15 0 R /Length ${input.signatures[1].rgbZ.length} >>\nstream\n`), input.signatures[1].rgbZ, text('\nendstream')]),
    concat([text(`<< /Type /XObject /Subtype /Image /Width ${input.signatures[1].width} /Height ${input.signatures[1].height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${input.signatures[1].alphaZ.length} >>\nstream\n`), input.signatures[1].alphaZ, text('\nendstream')]),
  ];
}

function serialise(title: string, objects: (string | Uint8Array)[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  let length = 0;
  const push = (part: Uint8Array) => { chunks.push(part); length += part.length; };
  push(text('%PDF-1.4\n%CERT\n'));
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(length);
    push(text(`${index + 1} 0 obj\n`));
    push(typeof body === 'string' ? text(body) : body);
    push(text('\nendobj\n'));
  });
  const xref = length;
  let tail = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach(offset => { tail += `${String(offset).padStart(10, '0')} 00000 n \n`; });
  tail += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info << /Title (${escape(title)}) /Producer (Maritime Digital Services) >> >>\nstartxref\n${xref}\n%%EOF\n`;
  push(text(tail));
  return concat(chunks);
}

function escape(value: unknown): string {
  return String(value)
    .replace(/[^\x20-\x7e]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function text(value: string): Uint8Array {
  const bytes = new Uint8Array(value.length);
  for (let i = 0; i < value.length; i += 1) bytes[i] = value.charCodeAt(i) & 0xff;
  return bytes;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  parts.forEach(part => { out.set(part, at); at += part.length; });
  return out;
}
