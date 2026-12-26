// The active catalogue: the services as the administrator has configured them.
// Ported from the source's module-level mutation: applyConfiguration changes these objects in place,
// and every reader (catalogue, workflow, analytics) sees the change, as in the source.
import { SERVICES } from './catalogue.data';
import type { Service } from './catalogue.model';

export const BASE_SERVICES: readonly { id: string; fee: number; status: string }[] =
  SERVICES.map(service => ({ id: service.id, fee: service.fee, status: service.status }));

export const activeServices: Service[] = SERVICES.map(service => ({ ...service }));

export function findActiveService(id: string): Service | undefined {
  return activeServices.find(service => service.id === id);
}
