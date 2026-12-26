// Minimal structural types for the records the engines read. Records carry more fields in the data.
export interface VesselRecord {
  id: string;
  name?: string;
  imo?: string;
  registration?: string;
  ownerId: string | null;
  organizationId: string | null;
  type?: string;
  grossTonnage?: number | string;
  status?: string;
  agentIds?: readonly string[];
  pendingClaim?: { status: string } | null;
}

export interface ApplicationRecord {
  id: string;
  serviceId: string;
  vesselId: string | null;
  status: string;
  recommendation?: { decision: string } | null;
}

export interface CertificateRecord {
  id: string;
  vesselId: string | null;
}

export interface DocumentRecord {
  id: string;
  applicationId: string;
  required: boolean;
  status: string;
}

export interface InspectionRecord {
  id: string;
  applicationId: string | null;
  status: string;
}

export interface OrganizationRecord {
  id: string;
  status: string;
}

// The state the engines read. Any full domain state satisfies it.
export interface EngineState {
  vessels: readonly VesselRecord[];
  applications: readonly ApplicationRecord[];
  certificates: readonly CertificateRecord[];
  documents: readonly DocumentRecord[];
  inspections: readonly InspectionRecord[];
  organizations: readonly OrganizationRecord[];
}
