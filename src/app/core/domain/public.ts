// Ported from assets/public.js: eligibility pre-check, certificate verification, contact requests, help search.
// Nothing here needs a signed-in account. Only the contact message the visitor sends is stored.
import { nextSeqId } from './ids';
import { CONTACT_TOPICS, HELP_ARTICLES, ISSUING_AUTHORITY, PRECHECK_QUESTIONS } from './public.data';

export { ISSUING_AUTHORITY, PRECHECK_QUESTIONS, CONTACT_TOPICS, HELP_TOPICS, HELP_ARTICLES } from './public.data';

export interface PrecheckFailure { label: string; nextAction: string }
export interface PrecheckResult { eligible: boolean; failed: PrecheckFailure[] }

// Three answers at most. The answers are not saved (spec 4.4).
export function publicPrecheck(answers: Record<string, unknown>): PrecheckResult {
  const answered = PRECHECK_QUESTIONS.map(question => ({ question, answer: answers[question.id] }));
  if (answered.some(item => typeof item.answer !== 'boolean')) {
    throw new Error('Answer all three questions.');
  }
  const failed: PrecheckFailure[] = [];
  if (answers['vessel-registered']) {
    failed.push({ label: 'The vessel already has an active registration', nextAction: 'If you are the owner, use Claim Existing Vessel after signing in.' });
  }
  if (answers['open-request']) {
    failed.push({ label: 'A request for this vessel is already in progress', nextAction: 'Wait for the open request to finish, or track it after signing in.' });
  }
  if (!answers['representative']) {
    failed.push({ label: 'You are not the owner or an authorised representative', nextAction: 'Ask the owner or company to invite you as an authorised agent.' });
  }
  return { eligible: failed.length === 0, failed };
}

export interface PublicCertificate {
  number: string;
  status: string;
  vesselId: string | null;
  issuedAt?: string | null;
  expiresAt?: string | null;
}

export interface PublicVessel { id: string; name: string }

export interface PublicState {
  certificates: PublicCertificate[];
  vessels: PublicVessel[];
  contactMessages?: { reference: string }[] & unknown[];
}

export type CertificateCheck =
  | { found: false; verifiedAt: string }
  | { found: true; result: string; fields: { number: string; vesselName: string; issuingAuthority: string; issueDate: string | null; expiryDate: string | null; verifiedAt: string } };

// Public certificate check (spec 4.5). Only the fields the specification allows.
export function verifyCertificatePublic(state: PublicState, number: unknown, now: Date = new Date()): CertificateCheck {
  const wanted = String(number || '').trim().toUpperCase();
  if (!wanted) throw new Error('Enter a certificate number.');
  const certificate = state.certificates.find(item => item.number.toUpperCase() === wanted);
  if (!certificate) return { found: false, verifiedAt: now.toISOString() };
  const expired = certificate.expiresAt && new Date(certificate.expiresAt).getTime() < now.getTime();
  const result = certificate.status === 'Suspended' ? 'Suspended'
    : certificate.status === 'Revoked' ? 'Revoked'
      : expired || certificate.status === 'Expired' ? 'Expired'
        : 'Valid';
  const vessel = state.vessels.find(item => item.id === certificate.vesselId);
  return {
    found: true,
    result,
    fields: {
      number: certificate.number,
      vesselName: vessel?.name || 'Not disclosed',
      issuingAuthority: ISSUING_AUTHORITY,
      issueDate: certificate.issuedAt || null,
      expiryDate: certificate.expiresAt || null,
      verifiedAt: now.toISOString(),
    },
  };
}

export interface ContactInput { name?: string; email?: string; topic?: string; message?: string }

export function submitContact(state: { contactMessages?: { reference: string; name: string; email: string; topic: string; message: string; status: string; createdAt: string }[] }, input: ContactInput, now: Date = new Date()): { reference: string } {
  const name = String(input.name || '').trim();
  const email = String(input.email || '').trim();
  const message = String(input.message || '').trim();
  if (!name) throw new Error('Enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
  if (!(CONTACT_TOPICS as readonly string[]).includes(input.topic ?? '')) throw new Error('Choose a topic.');
  if (message.length < 20) throw new Error('Describe your question in at least 20 characters.');
  state.contactMessages = state.contactMessages ?? [];
  const reference = nextSeqId('HLP', state.contactMessages.map(item => item.reference));
  state.contactMessages.push({ reference, name, email, topic: input.topic!, message, status: 'Open', createdAt: now.toISOString() });
  return { reference };
}

export function searchHelp(query = '', topic = '') {
  const q = String(query).trim().toLowerCase();
  return HELP_ARTICLES.filter(article => {
    if (topic && article.topic !== topic) return false;
    if (!q) return true;
    return (article.question + ' ' + article.answer + ' ' + article.topic).toLowerCase().includes(q);
  });
}

// The address a QR code opens: the public verification page with the certificate number filled in.
export function verificationUrl(number: string, base: string): string {
  return `${base}#/public/verify/${encodeURIComponent(String(number).trim())}`;
}
