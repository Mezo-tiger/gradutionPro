import { describe, expect, it } from 'vitest';
import { formatDate } from '../format';
import { certificateRows, issuedToLine } from './certificate-template';

const certificate = { type: 'Certificate of Registry', number: 'COR-2022-45821', status: 'Valid', issuedAt: '2022-09-12', expiresAt: '2027-09-12' };
const vessel = { name: 'MV Ocean Star', imo: 'IMO 9384721', registration: 'OM-45821', type: 'Cargo Vessel', grossTonnage: 1200 };

describe('certificate rows', () => {
  it('shows the nine core rows from the vessel and certificate records, in order', () => {
    const rows = certificateRows(certificate, vessel);
    expect(rows.map(row => row.label)).toEqual([
      'Vessel name', 'IMO number', 'Registration number', 'Vessel type', 'Gross tonnage',
      'Certificate number', 'Issue date', 'Expiry date', 'Status',
    ]);
    expect(rows[0].value).toBe('MV Ocean Star');
    expect(rows[4].value).toBe('1,200 GT');
    expect(rows[6].value).toBe(formatDate('2022-09-12'));
  });

  it('marks a missing core value as not recorded, and does not invent one', () => {
    const rows = certificateRows({ ...certificate, issuedAt: null }, { ...vessel, imo: '  ' });
    expect(rows.find(row => row.label === 'Issue date')?.value).toBe('Not recorded');
    expect(rows.find(row => row.label === 'IMO number')?.value).toBe('Not recorded');
  });

  it('adds the wizard-only vessel fields only when they were recorded', () => {
    expect(certificateRows(certificate, vessel).length).toBe(9);
    const full = certificateRows(certificate, { ...vessel, flag: 'Oman', callSign: 'A9XY', netTonnage: 700, length: 62.5, breadth: 11.2, draft: 4.1, engine: 'MAN 6S', builder: 'Hyundai', yearBuilt: 2015 });
    expect(full.length).toBe(18);
    expect(full.find(row => row.label === 'Length overall')?.value).toBe('62.50 m');
    expect(full.find(row => row.label === 'Year built')?.value).toBe('2015');
  });

  it('formats tonnage with separators and keeps a zero as a real value', () => {
    const rows = certificateRows(certificate, { ...vessel, grossTonnage: 32000, netTonnage: 0 });
    expect(rows.find(row => row.label === 'Gross tonnage')?.value).toBe('32,000 GT');
    expect(rows.find(row => row.label === 'Net tonnage')?.value).toBe('0 GT');
  });
});

describe('issued-to line', () => {
  it('prints the company name for a company vessel', () => {
    expect(issuedToLine({ kind: 'company', name: 'Al Bahri Shipping LLC' })).toBe('Al Bahri Shipping LLC');
  });

  it('prints the owner name for an individual owner', () => {
    expect(issuedToLine({ kind: 'individual', name: 'Ahmed Al-Farsi' })).toBe('Ahmed Al-Farsi');
  });

  it('prints nothing when there is no party or the name is blank', () => {
    expect(issuedToLine(undefined)).toBeNull();
    expect(issuedToLine({ kind: 'individual', name: '   ' })).toBeNull();
  });
});
