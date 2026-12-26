// Golden tests for the public portal: replays gen/generate9.mjs and compares pre-check results, certificate checks
// (including status and date edge cases), contact messages with their references, help search, and QR addresses.
import { describe, it, expect } from 'vitest';
import golden from './golden-public.json';
import { SEED } from './seed.data';
import * as Pub from './public';

type G = {
  precheck: { answers: Record<string, boolean>; result?: unknown; error?: string }[];
  certChecks: { number: string; result?: unknown; error?: string }[];
  edgeChecks: { number: string; result: unknown }[];
  contact: { log: { ok: boolean; result?: unknown; error?: string }[]; state: unknown };
  searchResults: { query: string; topic: string; ids: string[] }[];
  urls: string[];
  now: string;
};
const g = golden as unknown as G;
const NOW = new Date(g.now);

describe('public pre-check matches the vanilla source', () => {
  it('every combination of answers gives the same result', () => {
    for (const c of g.precheck) {
      if (c.error !== undefined) {
        expect(() => Pub.publicPrecheck(c.answers)).toThrow(c.error);
      } else {
        expect(Pub.publicPrecheck(c.answers)).toEqual(c.result);
      }
    }
  });
});

describe('certificate verification matches the vanilla source', () => {
  it('every seeded certificate and the edge inputs give the same check', () => {
    const state = structuredClone(SEED) as unknown as Pub.PublicState;
    for (const c of g.certChecks) {
      if (c.error !== undefined) expect(() => Pub.verifyCertificatePublic(state, c.number, NOW)).toThrow(c.error);
      else expect(Pub.verifyCertificatePublic(state, c.number, NOW), c.number).toEqual(c.result);
    }
  });

  it('suspended, revoked and expired-by-date certificates are reported as the specification says', () => {
    const edge = structuredClone(SEED) as unknown as Pub.PublicState;
    edge.certificates[0].status = 'Suspended';
    edge.certificates[1].status = 'Revoked';
    edge.certificates[2].expiresAt = '2026-01-01T00:00:00Z';
    for (const c of g.edgeChecks) {
      expect(Pub.verifyCertificatePublic(structuredClone(edge), c.number, NOW), c.number).toEqual(c.result);
    }
  });
});

describe('contact messages match the vanilla source', () => {
  it('every submission gives the same result and the same stored messages', () => {
    const state: { contactMessages?: never[] } = {};
    const steps = [
      { name: 'Ahmed', email: 'ahmed@example.test', topic: 'Registration', message: 'I cannot finish the registration step two.' },
      { name: '  ', email: 'a@b.test', topic: 'Other', message: 'A long enough message to pass the limit.' },
      { name: 'Maha', email: 'bad-email', topic: 'Other', message: 'A long enough message to pass the limit.' },
      { name: 'Maha', email: 'maha@albahri.example.test', topic: 'Unknown', message: 'A long enough message to pass the limit.' },
      { name: 'Maha', email: 'maha@albahri.example.test', topic: 'Payments', message: 'Too short' },
      { name: 'Maha', email: 'maha@albahri.example.test', topic: 'Payments', message: 'My invoice shows the wrong amount.' },
    ];
    steps.forEach((input, i) => {
      const want = g.contact.log[i];
      try {
        const got = Pub.submitContact(state as never, input, NOW);
        expect(want.ok, `step ${i}`).toBe(true);
        expect(got).toEqual(want.result);
      } catch (e) {
        if (want.ok) throw e;
        expect((e as Error).message).toBe(want.error);
      }
    });
    expect(state).toEqual(g.contact.state);
  });
});

describe('help search and QR addresses match the vanilla source', () => {
  it('every search gives the same articles in the same order', () => {
    for (const s of g.searchResults) {
      expect(Pub.searchHelp(s.query, s.topic).map(a => a.id), `${s.query}/${s.topic}`).toEqual(s.ids);
    }
  });

  it('QR addresses are built the same way', () => {
    expect(Pub.verificationUrl('COR-2022-45821', 'http://x.test/index.html')).toBe(g.urls[0]);
    expect(Pub.verificationUrl(' SAF 2025/11 ', 'http://x.test/i.html')).toBe(g.urls[1]);
  });
});
