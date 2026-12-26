// Ported from the dialog handlers in assets/app.js that have no existing domain function: the information request.
import { STATUS } from './domain';
import { assertTransition } from './domain';
import { nextId } from './ids';
import { addTimeline, appAudit, ActionState, ActionActor } from './app-actions';
import { ROLE } from './domain';
import { settleRenewalFee } from './workflow';

// request-info: the Officer asks the responsible party for more evidence. The application waits for the reply.
export function requestInformation(state: ActionState & { notifications: { id: string; role: string; title: string; body: string; read: boolean }[] }, applicationId: string, reason: string, actor: ActionActor, now: Date = new Date()): void {
  const application = state.applications.find(item => item.id === applicationId);
  if (!application) throw new Error('Application not found.');
  assertTransition(application, STATUS.INFO_REQUIRED);
  application.status = STATUS.INFO_REQUIRED;
  addTimeline(application, `Additional information requested: ${reason}`, actor.name ?? '', now);
  appAudit(state, actor.id, 'REQUEST_INFORMATION', applicationId, reason, now);
  state.notifications.push({
    id: nextId('not', state.notifications), role: application.organizationId ? ROLE.COMPANY : ROLE.OWNER,
    title: 'Additional information required', body: `${applicationId}: ${reason}`, read: false,
  });
}

// responsibleParty() in the source: the organisation for a company vessel, otherwise the owner's name.
export function responsibleParty(state: { organizations: { id: string; name: string }[]; users: { name: string; ownerId?: string | null }[] }, application: { organizationId?: string | null; ownerId?: string | null }): string {
  if (application.organizationId) return state.organizations.find(item => item.id === application.organizationId)?.name || application.organizationId;
  return state.users.find(item => item.ownerId === application.ownerId)?.name || application.ownerId || '';
}

// create-invoice: the Manager invoices the responsible party for the fee. A renewal uses the renewal rule instead.
export function createInvoice(
  state: ActionState & Record<string, unknown>,
  applicationId: string,
  input: { amount: string; note: string },
  actor: ActionActor,
  now: Date = new Date(),
  formatMoney: (value: number) => string = value => String(value),
): void {
  const application = state.applications.find(item => item.id === applicationId);
  if (!application) throw new Error('Application not found.');
  if ((application as { renewal?: unknown }).renewal) {
    settleRenewalFee(state as never, applicationId, { option: 'invoice' }, actor as never, now);
    return;
  }
  const invoiceId = nextId('INV', state.invoices);
  const amount = Number(input.amount);
  state.invoices.push({ id: invoiceId, applicationId, ownerId: application.ownerId, organizationId: application.organizationId, amount, status: 'Outstanding', note: input.note, createdBy: actor.id } as never);
  application.invoiceId = invoiceId;
  application.status = STATUS.AWAITING_PAYMENT;
  addTimeline(application, `Invoice ${invoiceId} created for ${responsibleParty(state as never, application as never)}`, actor.name ?? '', now);
  appAudit(state, actor.id, 'CREATE_INVOICE', invoiceId, input.note, now);
  (state.notifications as unknown[]).push({
    id: nextId('not', state.notifications as never), role: application.organizationId ? ROLE.COMPANY : ROLE.OWNER,
    title: 'Invoice ready for payment', body: `${invoiceId} is outstanding for ${formatMoney(amount)}.`, read: false,
  });
}

// open-waiver: the Manager authorizes a waiver with a documented reason. A renewal uses the renewal rule instead.
export function authorizeWaiver(
  state: ActionState & Record<string, unknown>,
  applicationId: string,
  reason: string,
  actor: ActionActor,
  now: Date = new Date(),
): void {
  const application = state.applications.find(item => item.id === applicationId);
  if (!application) throw new Error('Application not found.');
  if ((application as { renewal?: unknown }).renewal) {
    settleRenewalFee(state as never, applicationId, { option: 'waive', reason }, actor as never, now);
    return;
  }
  application.waiver = { approved: true, reason, managerId: actor.id, at: now.toISOString() };
  application.status = application.recommendation ? STATUS.PENDING_APPROVAL : STATUS.UNDER_REVIEW;
  addTimeline(application, `Fee waiver authorized: ${reason}`, actor.name ?? '', now);
  appAudit(state, actor.id, 'AUTHORIZE_FEE_WAIVER', applicationId, reason, now);
}

// agent-access: the account chooses which of its vessels this agent can work on. Vessels it does not own are left alone.
export function updateAgentAccess(state: ActionState & Record<string, unknown>, agentId: string, selected: string[], actor: ActionActor, owned: Set<string>, now: Date = new Date()): void {
  (state['vessels'] as { id: string; agentIds?: string[] }[]).forEach(vessel => {
    if (!owned.has(vessel.id)) return;
    const others = (vessel.agentIds ?? []).filter(item => item !== agentId);
    vessel.agentIds = selected.includes(vessel.id) ? [...others, agentId] : others;
  });
  appAudit(state, actor.id, 'UPDATE_AGENT_ACCESS', agentId, selected.join(', '), now);
}
