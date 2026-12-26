// Ported from qrSvg() in assets/app.js: the verification QR code as a figure. The vendored generator is loaded by the page.
export function qrFigureHtml(url: string, label: string): string {
  const w = window as unknown as { qrcode?: (type: number, level: string) => { addData(t: string): void; make(): void; createSvgTag(cell: number, margin: number, alt: string, title: string): string } };
  if (typeof w.qrcode !== 'function') return '<p class="meta">QR code unavailable.</p>';
  const qr = w.qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  return `<figure class="qr-code" style="margin:12px 0 0;max-width:150px">${qr.createSvgTag(4, 2, label, label)}<figcaption class="meta">Scan to verify</figcaption></figure>`;
}
