// Ported from assets/app.js: the checklist and the labels shown on the service details page.
import type { Service } from './catalogue.model';
import type { RoleId } from './domain';

export const AUDIENCE_LABELS: Partial<Record<RoleId, string>> = {
  owner: 'Individual ship owner',
  company: 'Company (after officer verification)',
  agent: 'Authorised agent (invited, for linked vessels only)',
  professional: 'Maritime professional (licence verified)',
};

// Everything on the page is generated from the service record and the rules, so it cannot drift from the engine.
export function serviceChecklist(service: Service): string[] {
  const items: string[] = [
    `Account type: ${service.audience.map(role => AUDIENCE_LABELS[role]).join('; ')}`,
    'Your account is active. Companies must be verified by an officer first.',
  ];
  if (service.id === 'svc-register') {
    items.push('The vessel does not already have an active registration', 'Authorised agents cannot register new vessels');
  } else if (service.id === 'svc-claim') {
    items.push('The vessel is registered, and you hold proof of ownership', 'The claim waits for officer verification before the vessel is linked');
  } else {
    items.push('You are the owner or an authorised representative of the vessel');
  }
  if (service.renewal) items.push('A certificate is on record for the vessel');
  items.push('No open request exists for the same vessel and service');
  return items;
}

export function processingStages(service: Service): string[] {
  return service.requiresInspection
    ? ['Submitted', 'Officer review', 'Inspection', 'Manager decision', 'Payment, then certificate']
    : ['Submitted', 'Officer review', 'Manager decision', service.fee ? 'Payment' : 'Certificate or outcome'];
}

export function serviceQuestions(service: Service): [string, string][] {
  return [
    ['How long does it take?', `Estimated processing is ${service.duration}. Targets are proposals until the platform owner confirms them.`],
    ['Can I check before I sign in?', 'Yes. The eligibility check asks three questions and saves nothing.'],
    ['Are the fees final?', 'The amounts shown are placeholders until the approved tariff is loaded. Your fee is fixed when you submit.'],
  ];
}

export function audienceSummary(service: Service): string {
  return service.audience.map(role => (AUDIENCE_LABELS[role] ?? role).split(' (')[0]).join(', ');
}
