export const CERTIFICATE_PAGE = { width: 842, height: 595 };

export const CERTIFICATE_WATERMARK_OPACITY = 0.035;

export interface TemplateCertificate {
  type: string;
  number: string;
  status: string;
  issuedAt?: string | null;
  expiresAt?: string | null;
}

export interface TemplateVessel {
  name?: string;
  imo?: string;
  registration?: string;
  type?: string;
  grossTonnage?: number | null;
  netTonnage?: number | null;
  length?: number | null;
  breadth?: number | null;
  draft?: number | null;
  engine?: string | null;
  builder?: string | null;
  yearBuilt?: number | null;
  flag?: string | null;
  callSign?: string | null;
}

export interface TemplateParty {
  kind: 'company' | 'individual';
  name: string;
}

export interface CertificateRow {
  label: string;
  value: string;
}

const MISSING = 'Not recorded';

function text(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value).trim();
  return raw === '' ? MISSING : raw;
}

// The certificate is always drawn in Latin text, so its dates use the English format whatever the interface language is.
const CERTIFICATE_DATE = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' });

function date(value: string | null | undefined): string {
  return value ? CERTIFICATE_DATE.format(new Date(value)) : MISSING;
}

function tonnes(value: number | null | undefined): string {
  return value === null || value === undefined ? MISSING : `${Number(value).toLocaleString('en-US')} GT`;
}

function metres(value: number | null | undefined): string {
  return value === null || value === undefined ? MISSING : `${Number(value).toFixed(2)} m`;
}

export function certificateRows(certificate: TemplateCertificate, vessel?: TemplateVessel): CertificateRow[] {
  const core: CertificateRow[] = [
    { label: 'Vessel name', value: text(vessel?.name) },
    { label: 'IMO number', value: text(vessel?.imo) },
    { label: 'Registration number', value: text(vessel?.registration) },
    { label: 'Vessel type', value: text(vessel?.type) },
    { label: 'Gross tonnage', value: tonnes(vessel?.grossTonnage) },
    { label: 'Certificate number', value: text(certificate.number) },
    { label: 'Issue date', value: date(certificate.issuedAt) },
    { label: 'Expiry date', value: date(certificate.expiresAt) },
    { label: 'Status', value: text(certificate.status) },
  ];
  const recorded: CertificateRow[] = [];
  const add = (label: string, value: string | null | undefined) => {
    if (value !== null && value !== undefined && String(value).trim() !== '') recorded.push({ label, value: String(value).trim() });
  };
  add('Flag state', vessel?.flag);
  add('Call sign', vessel?.callSign);
  if (vessel?.netTonnage !== null && vessel?.netTonnage !== undefined) add('Net tonnage', tonnes(vessel.netTonnage));
  if (vessel?.length !== null && vessel?.length !== undefined) add('Length overall', metres(vessel.length));
  if (vessel?.breadth !== null && vessel?.breadth !== undefined) add('Breadth', metres(vessel.breadth));
  if (vessel?.draft !== null && vessel?.draft !== undefined) add('Draft', metres(vessel.draft));
  add('Engine', vessel?.engine);
  add('Builder', vessel?.builder);
  if (vessel?.yearBuilt !== null && vessel?.yearBuilt !== undefined) add('Year built', String(vessel.yearBuilt));
  return [...core, ...recorded];
}

// The person or company the certificate is issued to. It is printed for every owner type.
export function issuedToLine(party: TemplateParty | undefined): string | null {
  const name = party?.name.trim() ?? '';
  return name === '' ? null : name;
}
