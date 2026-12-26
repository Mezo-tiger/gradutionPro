// Ported from documentContent() and downloadText() in assets/app.js: the metadata record shown and downloaded for a document.
export function documentContent(doc: { name: string; applicationId: string; status: string; vesselId: string | null }, vesselName: string | undefined): string {
  return `MARITIME DIGITAL SERVICES\n\nDocument: ${doc.name}\nApplication: ${doc.applicationId}\nVessel: ${vesselName}\nStatus: ${doc.status}\n\nThis generated record represents document metadata. Secure source file content will be supplied by the connected document service.`;
}

export function downloadText(filename: string, content: string, type = 'text/plain'): void {
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(new Blob([content], { type }));
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 0);
}
