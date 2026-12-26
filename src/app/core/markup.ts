// Small helpers for the markup the source builds in strings. Every value that is shown is escaped.
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
  } as Record<string, string>)[character]);
}

// The same status label markup as badge() in the source.
export function badgeHtml(status: string, tone: string): string {
  return `<span class="badge badge-${tone}">${escapeHtml(status)}</span>`;
}
