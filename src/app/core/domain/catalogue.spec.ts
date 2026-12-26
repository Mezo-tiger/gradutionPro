import { describe, it, expect } from 'vitest';
import { SERVICES } from './catalogue.data';
import { CATEGORIES, catalogueServices } from './catalogue';

describe('catalogue', () => {
  it('uses exactly the eight specified categories', () => {
    expect(CATEGORIES.length).toBe(8);
    const used = new Set(SERVICES.map(s => s.category));
    for (const c of used) expect(CATEGORIES).toContain(c);
  });

  it('disabled services are hidden from the catalogue but kept in the list', () => {
    const visible = catalogueServices();
    expect(visible.some(s => s.status === 'Disabled')).toBe(false);
    expect(SERVICES.some(s => s.status === 'Disabled')).toBe(true);
  });

  it('service ids are unique', () => {
    expect(new Set(SERVICES.map(s => s.id)).size).toBe(SERVICES.length);
  });
});
