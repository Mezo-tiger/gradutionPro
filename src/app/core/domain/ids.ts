// Ported from assets/domain.js: record id generators.
export function nextId(prefix: string, records: readonly unknown[]): string {
  return `${prefix}-${String(records.length + 1).padStart(4, '0')}`;
}

export function nextSeqId(prefix: string, ids: readonly (string | null | undefined)[]): string {
  const max = ids.reduce<number>((highest, id) => {
    const match = /-(\d+)$/.exec(String(id || ''));
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `${prefix}-${String(max + 1).padStart(3, '0')}`;
}
