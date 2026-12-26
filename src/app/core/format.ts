// Ported from assets/app.js: money, dates, initials, route links and status colours.
export const money = (value: number | string | null | undefined): string =>
  `EGP ${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// The source's date format: medium date, with the time when the value has one.
// A missing value is read as the epoch, as the source does (an unscheduled inspection shows 1 Jan 1970 there).
// The locale for dates follows the interface language, as the reference does: Arabic uses Arabic month names with Latin digits.
let dateLocale = 'en-GB';
export function setDateLocale(arabic: boolean): void {
  dateLocale = arabic ? 'ar-EG-u-nu-latn' : 'en-GB';
}

export function formatDate(value: string | undefined | null): string {
  return new Intl.DateTimeFormat(dateLocale, {
    dateStyle: 'medium',
    timeStyle: value?.includes('T') ? 'short' : undefined,
  }).format(new Date(value as string));
}

export function initials(name: string): string {
  return name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

// Hash link to a page of a role area, exactly as the source builds it.
export const linkTo = (scope: string, path: string): string => `#/${scope}/${path}`;

export function badgeType(status: string): 'success' | 'danger' | 'warning' | 'info' | 'neutral' {
  const n = String(status).toLowerCase();
  if (['issued', 'valid', 'paid', 'approved', 'completed', 'active'].some(w => n.includes(w))) return 'success';
  if (['reject', 'expired', 'cancel', 'failed'].some(w => n.includes(w))) return 'danger';
  if (['await', 'required', 'expiring', 'corrective'].some(w => n.includes(w))) return 'warning';
  if (['review', 'recommend', 'submitted', 'scheduled'].some(w => n.includes(w))) return 'info';
  return 'neutral';
}
