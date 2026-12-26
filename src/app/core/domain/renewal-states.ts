// Ported from assets/domain.js: renewal states and their transitions.
import type { Machine } from './domain';

export const RENEWAL_STATES = {
  REQUESTED: 'Requested',
  RECOMMENDED: 'Recommended',
  INVOICED: 'Invoiced',
  WAIVED: 'Waived',
  APPROVED: 'Approved',
  ISSUED: 'Issued',
  REJECTED: 'Rejected',
} as const;

export const RENEWAL_TRANSITIONS: Machine = {
  [RENEWAL_STATES.REQUESTED]: [RENEWAL_STATES.RECOMMENDED, RENEWAL_STATES.REJECTED],
  // APPROVED only when the fee is settled (owner paid at submission)
  [RENEWAL_STATES.RECOMMENDED]: [RENEWAL_STATES.INVOICED, RENEWAL_STATES.WAIVED, RENEWAL_STATES.APPROVED, RENEWAL_STATES.REJECTED],
  [RENEWAL_STATES.INVOICED]: [RENEWAL_STATES.APPROVED], // only after the owner pays
  // a waiver with reason can go straight to issue (spec 8.5, 19.2)
  [RENEWAL_STATES.WAIVED]: [RENEWAL_STATES.APPROVED, RENEWAL_STATES.ISSUED],
  [RENEWAL_STATES.APPROVED]: [RENEWAL_STATES.ISSUED],
  [RENEWAL_STATES.ISSUED]: [],
  [RENEWAL_STATES.REJECTED]: [],
};
