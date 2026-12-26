// Record shapes for the workflow module (renewals, inspections, invoices, certificates, audit, notifications).
import type { EngineState, ApplicationRecord, InspectionRecord as BaseInspection } from './engine.model';
import type { RoleId, TeamAccess } from './domain';
import type { FeeSnapshot } from './fees';

export interface TimelineEntry {
  label: string;
  actor: string;
  at: string;
}

export interface Recommendation {
  decision: string;
  note: string;
  officerId: string;
  at: string;
}

export interface Waiver {
  approved: boolean;
  reason: string;
  managerId: string;
  at: string;
}

export interface Renewal {
  state: string;
  invoiceId: string | null;
  waiver: Waiver | null;
  financeSettled: boolean;
  recommendation: Recommendation | null;
  origin?: string;
}

export interface WorkflowApplication extends ApplicationRecord {
  serviceId: string;
  certificateId?: string | null;
  ownerId: string | null;
  organizationId: string | null;
  assignedOfficerId: string | null;
  managerDecision: string | null;
  requiredDocumentsVerified: boolean;
  invoiceId: string | null;
  waiver: Waiver | null;
  feeVersion: number;
  feeSnapshot: FeeSnapshot;
  renewal: Renewal | null;
  timeline: TimelineEntry[];
  recommendation: Recommendation | null;
}

export interface Invoice {
  id: string;
  applicationId: string;
  ownerId: string | null;
  organizationId: string | null;
  amount: number;
  status: string;
  note: string;
  items: FeeSnapshot['items'];
  createdBy: string;
  paidAt?: string;
}

export interface PaymentRecord {
  id: string;
  invoiceId: string;
  amount: number;
  method: string;
  status: string;
  at: string;
}

export interface AuditRecord {
  id: string;
  actorId: string;
  action: string;
  entity: string;
  reason: string;
  at: string;
}

export interface NotificationRecord {
  id: string;
  role: RoleId;
  title: string;
  body: string;
  read: boolean;
}

export interface WorkflowInspection extends BaseInspection {
  vesselId: string;
  applicationId: string | null;
  inspectionType?: string;
  preferredDate?: string;
  location?: string;
  notes?: string;
  requestedBy?: string;
  scheduledAt: string | null;
  inspector: string | null;
  outcome: string;
  result: string | null;
  correctionEvidence?: string;
}

export interface WorkflowCertificate {
  id: string;
  number: string;
  vesselId: string | null;
  applicationId: string;
  type: string;
  status: string;
  expiresAt: string;
  supersedes: string | null;
}

// The full state the workflow changes. It extends the engine state with the records the workflow writes.
export interface WorkflowState extends Omit<EngineState, 'applications' | 'inspections' | 'certificates'> {
  users: readonly { id: string; role: RoleId; name?: string; ownerId?: string | null; organizationId?: string | null }[];
  applications: WorkflowApplication[];
  inspections: WorkflowInspection[];
  certificates: WorkflowCertificate[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  audit: AuditRecord[];
  notifications: NotificationRecord[];
}

// The person acting. undefined and null fields are kept as given, as in the source.
export interface WorkflowActor {
  id: string;
  role: RoleId;
  name?: string;
  ownerId?: string | null;
  organizationId?: string | null;
  teamAccess?: TeamAccess | null;
}
