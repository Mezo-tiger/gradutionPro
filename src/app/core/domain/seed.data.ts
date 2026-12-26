// GENERATED from assets/domain.js (SEED). Demo records only. Regenerate with gen/generate2.mjs.
export const SEED = {
 "version": 3,
 "activeRole": "public",
 "language": "en",
 "users": [
  {
   "id": "usr-owner",
   "name": "Ahmed Al-Farsi",
   "role": "owner",
   "ownerId": "own-001",
   "email": "ahmed@example.test"
  },
  {
   "id": "usr-company",
   "name": "Maha Al-Harthy",
   "role": "company",
   "organizationId": "org-001",
   "email": "maha@albahri.example.test"
  },
  {
   "id": "usr-officer",
   "name": "Sarah Al-Amri",
   "role": "officer",
   "email": "sarah@authority.example.test"
  },
  {
   "id": "usr-manager",
   "name": "Khalid Al-Busaidi",
   "role": "manager",
   "email": "khalid@authority.example.test"
  },
  {
   "id": "usr-admin",
   "name": "Noor Al-Rawahi",
   "role": "admin",
   "email": "noor@platform.example.test"
  },
  {
   "id": "usr-agent",
   "name": "Yusuf Al-Lawati",
   "role": "agent",
   "email": "agent@example.test",
   "linkedVesselIds": [
    "ves-001"
   ]
  },
  {
   "id": "usr-professional",
   "name": "Dr. Ali Al-Zadjali",
   "role": "professional",
   "email": "professional@example.test",
   "licenceNumber": "MP-20417",
   "licenceStatus": "Verified"
  }
 ],
 "organizations": [
  {
   "id": "org-001",
   "name": "Al Bahri Shipping LLC",
   "legalOwnerId": "usr-company",
   "status": "Active"
  },
  {
   "id": "org-002",
   "name": "Gulf Marine Logistics SAOC",
   "legalOwnerId": "usr-other",
   "status": "Active"
  }
 ],
 "vessels": [
  {
   "id": "ves-001",
   "name": "MV Ocean Star",
   "imo": "IMO 9384721",
   "registration": "OM-45821",
   "ownerId": "own-001",
   "organizationId": null,
   "type": "Cargo Vessel",
   "grossTonnage": 1200,
   "status": "Active",
   "agentIds": [
    "usr-agent"
   ]
  },
  {
   "id": "ves-002",
   "name": "MV Al Bahri",
   "imo": "IMO 9274419",
   "registration": "OM-18732",
   "ownerId": null,
   "organizationId": "org-001",
   "type": "Bulk Carrier",
   "grossTonnage": 32000,
   "status": "Active"
  },
  {
   "id": "ves-003",
   "name": "MV Duqm Trader",
   "imo": "IMO 9156208",
   "registration": "OM-51190",
   "ownerId": null,
   "organizationId": "org-002",
   "type": "Tanker",
   "grossTonnage": 9800,
   "status": "Active"
  },
  {
   "id": "ves-004",
   "name": "MV Salalah Pearl",
   "imo": "IMO 9651215",
   "registration": "OM-33210",
   "ownerId": null,
   "organizationId": "org-001",
   "type": "Container Vessel",
   "grossTonnage": 15800,
   "status": "Active"
  },
  {
   "id": "ves-005",
   "name": "MV Muscat Wave",
   "imo": "IMO 9472018",
   "registration": "OM-29804",
   "ownerId": null,
   "organizationId": "org-001",
   "type": "Passenger Vessel",
   "grossTonnage": 480,
   "status": "Registration expiring"
  },
  {
   "id": "ves-006",
   "name": "MV Nizwa Horizon",
   "imo": "IMO 9712247",
   "registration": "Pending",
   "ownerId": "own-001",
   "organizationId": null,
   "type": "Fishing Vessel",
   "grossTonnage": 120,
   "status": "Pending registration"
  }
 ],
 "applications": [
  {
   "id": "APP-2026-1284",
   "serviceId": "svc-register",
   "vesselId": "ves-001",
   "ownerId": "own-001",
   "organizationId": null,
   "status": "Additional Information Required",
   "assignedOfficerId": "usr-officer",
   "recommendation": null,
   "managerDecision": null,
   "requiredDocumentsVerified": false,
   "invoiceId": null,
   "waiver": null,
   "feeVersion": 1,
   "timeline": [
    {
     "label": "Additional information requested",
     "actor": "Sarah Al-Amri",
     "at": "2026-11-30T11:10:00.000Z"
    },
    {
     "label": "Application submitted",
     "actor": "Ahmed Al-Farsi",
     "at": "2026-11-28T09:30:00.000Z"
    }
   ]
  },
  {
   "id": "REN-2026-0442",
   "serviceId": "svc-renew",
   "vesselId": "ves-002",
   "ownerId": null,
   "organizationId": "org-001",
   "certificateId": "cert-002",
   "status": "Recommended",
   "assignedOfficerId": "usr-officer",
   "recommendation": {
    "decision": "approve",
    "note": "Documents and inspection outcome verified.",
    "officerId": "usr-officer",
    "at": "2026-11-30T13:00:00.000Z"
   },
   "managerDecision": null,
   "requiredDocumentsVerified": true,
   "invoiceId": null,
   "waiver": null,
   "feeVersion": 1,
   "timeline": [
    {
     "label": "Officer recommended approval",
     "actor": "Sarah Al-Amri",
     "at": "2026-11-30T13:00:00.000Z"
    },
    {
     "label": "Renewal submitted",
     "actor": "Maha Al-Harthy",
     "at": "2026-11-29T08:20:00.000Z"
    }
   ]
  }
 ],
 "documents": [
  {
   "id": "doc-001",
   "applicationId": "APP-2026-1284",
   "vesselId": "ves-001",
   "name": "Tonnage Certificate",
   "status": "Needs replacement",
   "required": true
  },
  {
   "id": "doc-002",
   "applicationId": "APP-2026-1284",
   "vesselId": "ves-001",
   "name": "Proof of Ownership",
   "status": "Verified",
   "required": true
  },
  {
   "id": "doc-003",
   "applicationId": "REN-2026-0442",
   "vesselId": "ves-002",
   "name": "Latest Inspection Report",
   "status": "Verified",
   "required": true
  },
  {
   "id": "doc-004",
   "applicationId": "REN-2026-0442",
   "vesselId": "ves-002",
   "name": "Insurance Certificate",
   "status": "Verified",
   "required": true
  },
  {
   "id": "doc-005",
   "applicationId": "APP-2026-1284",
   "vesselId": "ves-001",
   "name": "Builder’s Certificate",
   "status": "Verified",
   "required": true
  },
  {
   "id": "doc-006",
   "applicationId": "APP-2026-1284",
   "vesselId": "ves-001",
   "name": "Bill of Sale",
   "status": "Verified",
   "required": true
  }
 ],
 "invoices": [],
 "payments": [],
 "certificates": [
  {
   "id": "cert-001",
   "number": "COR-2022-45821",
   "vesselId": "ves-001",
   "applicationId": null,
   "type": "Certificate of Registry",
   "status": "Valid",
   "issuedAt": "2022-09-12",
   "expiresAt": "2027-09-12"
  },
  {
   "id": "cert-002",
   "number": "SAF-2025-11290",
   "vesselId": "ves-002",
   "applicationId": null,
   "type": "Safety Certificate",
   "status": "Expiring Soon",
   "issuedAt": "2025-12-18",
   "expiresAt": "2026-12-18"
  },
  {
   "id": "cert-003",
   "number": "COR-2023-33210",
   "vesselId": "ves-004",
   "applicationId": null,
   "type": "Certificate of Registry",
   "status": "Valid",
   "issuedAt": "2023-04-02",
   "expiresAt": "2028-04-02"
  },
  {
   "id": "cert-004",
   "number": "PAS-2025-29804",
   "vesselId": "ves-005",
   "applicationId": null,
   "type": "Passenger Safety Certificate",
   "status": "Expiring Soon",
   "issuedAt": "2025-12-30",
   "expiresAt": "2026-12-30"
  }
 ],
 "inspections": [
  {
   "id": "ins-001",
   "vesselId": "ves-001",
   "applicationId": "APP-2026-1284",
   "status": "Conditional",
   "scheduledAt": "2026-12-08T09:00:00.000Z",
   "outcome": "Minor finding"
  },
  {
   "id": "ins-002",
   "vesselId": "ves-002",
   "applicationId": "REN-2026-0442",
   "status": "Passed",
   "scheduledAt": "2026-11-24T10:30:00.000Z",
   "outcome": "Passed"
  }
 ],
 "notifications": [
  {
   "id": "not-001",
   "role": "owner",
   "title": "Additional information required",
   "body": "Upload a clearer Tonnage Certificate for APP-2026-1284.",
   "read": false
  },
  {
   "id": "not-002",
   "role": "manager",
   "title": "Renewal recommendation received",
   "body": "REN-2026-0442 is ready for a financial decision.",
   "read": false
  }
 ],
 "team": [
  {
   "id": "team-001",
   "organizationId": "org-001",
   "name": "Maha Al-Harthy",
   "access": "Legal owner",
   "status": "Active"
  },
  {
   "id": "team-002",
   "organizationId": "org-001",
   "name": "Yusuf Al-Lawati",
   "access": "Fleet manager",
   "status": "Active"
  }
 ],
 "audit": [
  {
   "id": "aud-001",
   "actorId": "usr-officer",
   "action": "RECOMMEND_APPROVAL",
   "entity": "REN-2026-0442",
   "reason": "Documents and inspection outcome verified.",
   "at": "2026-11-30T13:00:00.000Z"
  }
 ],
 "updatedAt": "2026-12-01T09:00:00.000Z"
} as const;
