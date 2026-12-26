// Ported from dashboard(), visibleInvoices() and the activity list in assets/app.js.
// All figures come from the records the role may see. Nothing here changes a record.
import { ROLE, STATUS } from './domain';
import type { RoleId } from './domain';
import { visibleApplications, visibleVessels, userFor, VisibilityState } from './visibility';
import { SERVICES } from './catalogue.data';

export interface DashboardInvoice { id: string; status: string; ownerId: string | null; organizationId: string | null; amount: number }

export interface DashboardState extends VisibilityState {
  invoices: DashboardInvoice[];
  notifications: { id: string; role: string; read: boolean }[];
}

export function visibleInvoices(state: DashboardState, role: RoleId): DashboardInvoice[] {
  const user = userFor(state, role);
  if (role === ROLE.OWNER) return state.invoices.filter(item => item.ownerId === user?.ownerId);
  if (role === ROLE.COMPANY) return state.invoices.filter(item => item.organizationId === user?.organizationId);
  if (role === ROLE.MANAGER) return state.invoices;
  return [];
}

export interface ActivityEntry { label: string; actor: string; at: string; id?: string }

export function recentActivity(applications: { id: string; timeline: { label: string; actor: string; at: string }[] }[], limit = 5): ActivityEntry[] {
  return applications
    .flatMap(item => item.timeline.map(entry => ({ ...entry, id: item.id })))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}

export interface DashboardKpis {
  applications: number;
  pending: number;
  vessels: number;
  outstandingInvoices: number;
  unread: number;
}

export function dashboardKpis(state: DashboardState, role: RoleId): DashboardKpis {
  const applications = visibleApplications(state, role);
  const pending = applications.filter(item => ![STATUS.ISSUED, STATUS.REJECTED, STATUS.CANCELLED].includes(item.status as never));
  return {
    applications: applications.length,
    pending: pending.length,
    vessels: visibleVessels(state, role).length,
    outstandingInvoices: visibleInvoices(state, role).filter(item => item.status === 'Outstanding').length,
    unread: state.notifications.filter(item => item.role === role && !item.read).length,
  };
}

export function serviceTitle(serviceId: string): string | undefined {
  return SERVICES.find(item => item.id === serviceId)?.title;
}
