// GENERATED from assets/domain.js (SERVICES). Do not edit by hand; regenerate with gen/generate.mjs.
import type { Service } from './catalogue.model';

export const SERVICES: readonly Service[] = [
  {
    "id": "svc-register",
    "title": "Register New Vessel",
    "category": "Vessel Registration",
    "status": "Active",
    "fee": 1500,
    "duration": "10–15 working days",
    "documents": [
      "Bill of sale",
      "Builder’s certificate",
      "Proof of ownership"
    ],
    "conditionalDocuments": [
      "Tonnage certificate"
    ],
    "audience": [
      "owner",
      "company",
      "agent"
    ],
    "tonnageFee": true,
    "requiresInspection": true,
    "vatApplicable": false
  },
  {
    "id": "svc-name",
    "title": "Reserve Vessel Name",
    "category": "Vessel Registration",
    "status": "Active",
    "fee": 200,
    "duration": "2 working days",
    "documents": [
      "Applicant identification"
    ],
    "audience": [
      "owner",
      "company"
    ],
    "reservationDays": 90,
    "vatApplicable": false
  },
  {
    "id": "svc-claim",
    "title": "Claim Existing Vessel",
    "category": "Vessel Management",
    "status": "Active",
    "fee": 0,
    "duration": "5–10 working days",
    "documents": [
      "Proof of ownership",
      "Identity document",
      "Existing registration"
    ],
    "audience": [
      "owner",
      "company"
    ]
  },
  {
    "id": "svc-amend",
    "title": "Amend Vessel Details",
    "category": "Vessel Management",
    "status": "Active",
    "fee": 400,
    "duration": "7–10 working days",
    "documents": [
      "Current registration",
      "Evidence of change",
      "Technical specification"
    ],
    "audience": [
      "owner",
      "company",
      "agent"
    ],
    "vatApplicable": false
  },
  {
    "id": "svc-transfer",
    "title": "Transfer Vessel Ownership",
    "category": "Vessel Management",
    "status": "Active",
    "fee": 1200,
    "duration": "10 working days",
    "documents": [
      "Sale agreement",
      "Current registration",
      "Buyer identification"
    ],
    "audience": [
      "owner",
      "company"
    ],
    "vatApplicable": false
  },
  {
    "id": "svc-renew",
    "title": "Renew Maritime Certificate",
    "category": "Certificates",
    "status": "Active",
    "fee": 850,
    "duration": "5–8 working days",
    "documents": [
      "Current certificate",
      "Insurance certificate"
    ],
    "conditionalDocuments": [
      "Latest inspection report"
    ],
    "audience": [
      "owner",
      "company"
    ],
    "tonnageFee": true,
    "vatApplicable": false,
    "renewal": true
  },
  {
    "id": "svc-certificate",
    "title": "Request Certificate Issuance",
    "category": "Certificates",
    "status": "Active",
    "fee": 600,
    "duration": "5 working days",
    "documents": [
      "Vessel registration",
      "Supporting compliance records"
    ],
    "audience": [
      "owner",
      "company"
    ],
    "vatApplicable": false
  },
  {
    "id": "svc-replace-certificate",
    "title": "Replace Lost or Damaged Certificate",
    "category": "Certificates",
    "status": "Active",
    "fee": 300,
    "duration": "3–5 working days",
    "documents": [
      "Loss or damage declaration",
      "Identity document"
    ],
    "audience": [
      "owner",
      "company"
    ],
    "vatApplicable": false
  },
  {
    "id": "svc-inspection",
    "title": "Request Vessel Inspection",
    "category": "Inspections",
    "status": "Active",
    "fee": 350,
    "duration": "Subject to availability",
    "documents": [
      "Vessel registration",
      "Safety equipment declaration"
    ],
    "audience": [
      "owner",
      "company"
    ],
    "vatApplicable": false
  },
  {
    "id": "svc-inspection-followup",
    "title": "Request Follow-up Inspection",
    "category": "Inspections",
    "status": "Active",
    "fee": 250,
    "duration": "Subject to availability",
    "documents": [
      "Corrective action evidence",
      "Previous inspection report"
    ],
    "audience": [
      "owner",
      "company"
    ],
    "vatApplicable": false
  },
  {
    "id": "svc-permit",
    "title": "Apply for Operating Permit",
    "category": "Permits",
    "status": "Disabled",
    "fee": 950,
    "duration": "10 working days",
    "documents": [
      "Active registration",
      "Safety certificates",
      "Insurance certificate"
    ],
    "audience": [
      "owner",
      "company"
    ],
    "vatApplicable": false
  },
  {
    "id": "svc-compliance",
    "title": "Submit Compliance Documents",
    "category": "Other Services",
    "status": "Active",
    "fee": 0,
    "duration": "3 working days",
    "documents": [
      "Applicable compliance evidence"
    ],
    "audience": [
      "owner",
      "company"
    ]
  }
];
