// Ported from assets/notifications.js: reminders and notifications (spec 3.8, 18.3).
// Each notification has English and Arabic text, a recipient scope, and the link to the page where the recipient acts.
import { ROLE } from './domain';
import { nextSeqId } from './ids';

export const INVOICE_DUE_DAYS = 14; // PLACEHOLDER: payment due window until the approved rule is confirmed
const DAY = 86400000;

export interface Scope {
  role: string;
  ownerId?: string | null;
  organizationId?: string | null;
}

export interface NotificationItem {
  id: string;
  role: string;
  ownerId?: string | null;
  organizationId?: string | null;
  kind?: string;
  text?: { en: string; ar: string };
  title: string;
  body?: string;
  link?: string;
  read: boolean;
  createdAt?: string;
  key?: string;
}

export interface NotifyCertificate { id: string; number: string; vesselId: string | null; expiresAt: string | null; status: string }
export interface NotifyVessel { id: string; ownerId: string | null; organizationId: string | null }
export interface NotifyDocument { id: string; applicationId: string; name: string; status: string; replacement?: { deadline: string } | null }
export interface NotifyApplication { id: string; ownerId: string | null; organizationId: string | null }
export interface NotifyInspection { id: string; vesselId: string | null; status: string; scheduledAt: string | null }
export interface NotifyInvoice { id: string; ownerId: string | null; organizationId: string | null; status: string; createdAt?: string; dueAt?: string }

export interface NotifyState {
  certificates: NotifyCertificate[];
  vessels: NotifyVessel[];
  documents: NotifyDocument[];
  applications: NotifyApplication[];
  inspections: NotifyInspection[];
  invoices: NotifyInvoice[];
  notifications: NotificationItem[];
  notificationLog?: string[];
}

function daysUntil(dateValue: string, now: Date): number {
  return (new Date(dateValue).getTime() - now.getTime()) / DAY;
}

// A certificate gets only the closest reminder that applies, once per threshold.
function certificateThreshold(days: number): number | null {
  if (days <= 7) return 7;
  if (days <= 30) return 30;
  if (days <= 90) return 90;
  return null;
}

function scopeOfVessel(vessel: NotifyVessel | undefined): Scope {
  return vessel?.organizationId ? { role: ROLE.COMPANY, organizationId: vessel.organizationId } : { role: ROLE.OWNER, ownerId: vessel?.ownerId || null };
}

function make(state: NotifyState, scope: Scope, kind: string, text: { en: string; ar: string }, link: string, now: Date, key: string) {
  state.notifications.push({
    id: nextSeqId('not', state.notifications.map(item => item.id)),
    role: scope.role, ownerId: scope.ownerId || null, organizationId: scope.organizationId || null,
    kind, text, title: text.en, body: '', link, read: false, createdAt: now.toISOString(), key,
  });
}

function sent(state: NotifyState, key: string): boolean {
  return (state.notificationLog ?? []).includes(key);
}

function logSent(state: NotifyState, key: string): void {
  state.notificationLog = [...(state.notificationLog ?? []), key];
}

// Runs every reminder that is due now. Returns how many new notifications were created.
export function runReminders(state: NotifyState, now: Date = new Date()): number {
  let created = 0;
  const fire = (key: string, scope: Scope, kind: string, text: { en: string; ar: string }, link: string) => {
    if (sent(state, key)) return;
    make(state, scope, kind, text, link, now, key);
    logSent(state, key);
    created += 1;
  };

  state.certificates.forEach(certificate => {
    if (!certificate.expiresAt || ['Suspended', 'Revoked', 'Expired'].includes(certificate.status)) return;
    const days = daysUntil(certificate.expiresAt, now);
    const threshold = certificateThreshold(days);
    if (threshold === null || days < 0) return;
    const vessel = state.vessels.find(item => item.id === certificate.vesselId);
    const scope = scopeOfVessel(vessel);
    const link = `#/${scope.role}/certificates`;
    fire(`cert:${certificate.id}:${threshold}`, scope, 'certificate-expiry', {
      en: `${certificate.number} expires in ${threshold} days or less`,
      ar: `الشهادة ${certificate.number} تنتهي خلال ${threshold} يوماً أو أقل`,
    }, link);
  });

  state.documents.forEach(document => {
    const deadline = document.replacement?.deadline;
    if (!deadline || document.status !== 'Needs replacement') return;
    const days = daysUntil(deadline + 'T23:59:59Z', now);
    const application = state.applications.find(item => item.id === document.applicationId);
    if (!application || days < 0) return;
    const threshold = days <= 1 ? 1 : days <= 7 ? 7 : null;
    if (threshold === null) return;
    const scope: Scope = application.organizationId
      ? { role: ROLE.COMPANY, organizationId: application.organizationId }
      : { role: ROLE.OWNER, ownerId: application.ownerId };
    fire(`doc:${document.id}:${threshold}`, scope, 'deadline', {
      en: `${document.name} must be replaced within ${threshold} day${threshold === 1 ? '' : 's'}`,
      ar: `يجب استبدال ${document.name} خلال ${threshold === 1 ? 'يوم واحد' : `${threshold} أيام`}`,
    }, `#/${scope.role}/application/${application.id}`);
  });

  state.inspections.forEach(inspection => {
    if (inspection.status !== 'Scheduled' || !inspection.scheduledAt) return;
    const days = daysUntil(inspection.scheduledAt, now);
    const threshold = days <= 1 ? 1 : days <= 7 ? 7 : null;
    if (threshold === null || days < 0) return;
    const scope = scopeOfVessel(state.vessels.find(item => item.id === inspection.vesselId));
    fire(`ins:${inspection.id}:${threshold}`, scope, 'deadline', {
      en: `Inspection ${inspection.id} is in ${threshold} day${threshold === 1 ? '' : 's'}`,
      ar: `المعاينة ${inspection.id} بعد ${threshold === 1 ? 'يوم واحد' : `${threshold} أيام`}`,
    }, `#/${scope.role}/inspections`);
  });

  state.invoices.forEach(invoice => {
    if (invoice.status !== 'Outstanding') return;
    const dueAt = invoice.dueAt || new Date(new Date(invoice.createdAt || now).getTime() + INVOICE_DUE_DAYS * DAY).toISOString();
    const days = daysUntil(dueAt, now);
    if (days > 1) return;
    const scope: Scope = invoice.organizationId
      ? { role: ROLE.COMPANY, organizationId: invoice.organizationId }
      : { role: ROLE.OWNER, ownerId: invoice.ownerId };
    fire(`pay:${invoice.id}`, scope, 'payment-due', {
      en: days < 0 ? `Invoice ${invoice.id} is overdue` : `Invoice ${invoice.id} is due soon`,
      ar: days < 0 ? `الفاتورة ${invoice.id} متأخرة` : `الفاتورة ${invoice.id} مستحقة قريباً`,
    }, `#/${scope.role}/payments`);
  });

  return created;
}

// What one signed-in user may see: their role, and their own owner or company scope.
export function notificationsFor(state: NotifyState, role: string, user: { ownerId?: string | null; organizationId?: string | null } | undefined): NotificationItem[] {
  return state.notifications.filter(item => {
    if (item.role !== role) return false;
    if (item.ownerId) return user?.ownerId === item.ownerId;
    if (item.organizationId) return user?.organizationId === item.organizationId;
    return true;
  });
}

export function notificationText(item: NotificationItem, language: 'en' | 'ar'): string {
  if (item.text) return language === 'ar' ? item.text.ar : item.text.en;
  return item.title;
}
