// Ported from assets/domain.js: categories and catalogue visibility.
import type { Service } from './catalogue.model';
import { activeServices } from './catalogue.state';

export const CATEGORIES: readonly string[] = [
  'Vessel Registration', 'Certificates', 'Vessel Management', 'Inspections',
  'Permits', 'Licensing', 'Payments', 'Other Services',
];

// Only active services are offered to applicants (spec 3, 4.2). Disabled services stay in the admin list.
export function catalogueServices(services: readonly Service[] = activeServices): Service[] {
  return services.filter(service => service.status === 'Active');
}
