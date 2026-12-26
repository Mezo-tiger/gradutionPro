import type { RoleId } from './domain';

// The administrator can set Active, Under Review or Disabled (spec 9.4).
export type ServiceStatus = 'Active' | 'Under Review' | 'Disabled';

// Shape of one record in the service catalogue (assets/domain.js SERVICES).
export interface Service {
  id: string;
  title: string;
  category: string;
  status: ServiceStatus;
  /** Base fee in EGP. PLACEHOLDER until the approved tariff is loaded. */
  fee: number;
  duration: string;
  documents: readonly string[];
  conditionalDocuments?: readonly string[];
  audience: readonly RoleId[];
  tonnageFee?: boolean;
  requiresInspection?: boolean;
  vatApplicable?: boolean;
  reservationDays?: number;
  renewal?: boolean;
}
