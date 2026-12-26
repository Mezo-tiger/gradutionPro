// GENERATED from assets/public.js. Do not edit by hand; regenerate with gen/generate9.mjs.
export const ISSUING_AUTHORITY = "National Maritime Authority";
export const PRECHECK_QUESTIONS = [
  {
    "id": "vessel-registered",
    "text": "Is the vessel already registered?",
    "yesMeans": "registered"
  },
  {
    "id": "open-request",
    "text": "Is there an open request for this vessel?",
    "yesMeans": "open"
  },
  {
    "id": "representative",
    "text": "Are you the owner or an authorised representative of the vessel?",
    "yesMeans": "represented"
  }
] as const;
export const CONTACT_TOPICS = ["Registration","Certificates","Inspections","Payments","Account access","Other"] as const;
export const HELP_TOPICS = [
  "Account and sign-in",
  "Vessels",
  "Applications and documents",
  "Fees and payments",
  "Inspections",
  "Certificates and verification",
  "Agents and team"
] as const;
export const HELP_ARTICLES = [
  {
    "id": "h-01",
    "topic": "Account and sign-in",
    "question": "How do I create an account?",
    "answer": "Choose your account type (individual owner, company or maritime professional), enter your details, verify your email with the six-digit code, then set a password. Authorised agents join only by invitation."
  },
  {
    "id": "h-02",
    "topic": "Account and sign-in",
    "question": "Why can't my company submit services yet?",
    "answer": "A company account is verified by an officer after the commercial registration number is checked. You can browse the catalogue before then."
  },
  {
    "id": "h-03",
    "topic": "Account and sign-in",
    "question": "When does my maritime professional account open?",
    "answer": "Sign-in opens after the administrator verifies your licence number."
  },
  {
    "id": "h-04",
    "topic": "Account and sign-in",
    "question": "What if my verification code expires or I type it wrong?",
    "answer": "A code is valid for 10 minutes. You can request a new one 45 seconds after the last one. After five wrong attempts the code locks, and you need to request a new one."
  },
  {
    "id": "h-05",
    "topic": "Vessels",
    "question": "Can I register a vessel that is already registered?",
    "answer": "No. If the vessel already has an active registration, use Claim Existing Vessel if you are the owner."
  },
  {
    "id": "h-06",
    "topic": "Vessels",
    "question": "How does claiming an existing vessel work?",
    "answer": "Enter the registration number or IMO and upload proof of identity and ownership. The claim waits for an officer. The vessel is linked to your account only after approval."
  },
  {
    "id": "h-07",
    "topic": "Vessels",
    "question": "Can I reserve a vessel name before registering?",
    "answer": "Yes. Reserve a preferred name and up to two alternatives. A reservation is valid for 90 days and can be used once, when the vessel is registered."
  },
  {
    "id": "h-08",
    "topic": "Applications and documents",
    "question": "Which documents do I need?",
    "answer": "The list is generated from the service, the vessel type, its tonnage, your account type and the certificates already on record. The service page shows the list before you start."
  },
  {
    "id": "h-09",
    "topic": "Applications and documents",
    "question": "What file types and sizes are accepted?",
    "answer": "PDF, JPG and PNG files, up to 10 MB each."
  },
  {
    "id": "h-10",
    "topic": "Applications and documents",
    "question": "My document expires soon. Can I still submit it?",
    "answer": "Yes. A document that expires within 30 days shows a warning but is accepted."
  },
  {
    "id": "h-11",
    "topic": "Applications and documents",
    "question": "What happens if an officer asks me to replace a document?",
    "answer": "The officer gives a reason and a deadline, which is 14 days by default. Upload the replacement from the application before the deadline. If you do not respond, the application is cancelled, and you can reopen it as a new application that keeps your files."
  },
  {
    "id": "h-12",
    "topic": "Applications and documents",
    "question": "My application was rejected. Can I apply again?",
    "answer": "Yes. A rejection gives a reason category and a written explanation. The new application is linked to the rejected one."
  },
  {
    "id": "h-13",
    "topic": "Fees and payments",
    "question": "How are fees calculated?",
    "answer": "Fees are itemised: a base fee, a tonnage fee, an inspection fee where it applies, government charges, and VAT where it applies. Amounts are estimates until the approved tariff is loaded."
  },
  {
    "id": "h-14",
    "topic": "Fees and payments",
    "question": "Will my fee change after I pay?",
    "answer": "No. Each application keeps the fee that applied when it was submitted. A correction is issued as a new invoice."
  },
  {
    "id": "h-15",
    "topic": "Fees and payments",
    "question": "Who pays a renewal that a manager created for my vessel?",
    "answer": "The owner of the vessel pays the invoice. Staff never pay on an owner's behalf. A manager can also waive the fee with a written reason."
  },
  {
    "id": "h-16",
    "topic": "Fees and payments",
    "question": "My payment failed. What now?",
    "answer": "The application stays in Payment required until a payment succeeds. You can retry from your invoices."
  },
  {
    "id": "h-17",
    "topic": "Inspections",
    "question": "How do I request an inspection and cancel it?",
    "answer": "Request an inspection with two preferred dates and a location. An officer schedules it and assigns an inspector. You can cancel up to 24 hours before the slot, with a reason."
  },
  {
    "id": "h-18",
    "topic": "Inspections",
    "question": "What do the inspection results mean?",
    "answer": "Passed lets the application continue. Conditional needs corrective actions to be uploaded before it moves on. Failed returns the application to you with the reasons."
  },
  {
    "id": "h-19",
    "topic": "Certificates and verification",
    "question": "How can someone check that a certificate is genuine?",
    "answer": "Use the public verification page with the certificate number, or open the link from its QR code. The result shows only public fields: the number, vessel name, issuing authority, dates and the verification time."
  },
  {
    "id": "h-20",
    "topic": "Certificates and verification",
    "question": "What do the certificate statuses mean?",
    "answer": "Valid, Expired, Suspended and Revoked. An expired certificate can be renewed, but it cannot satisfy a service that needs a valid certificate. Suspension and revocation are decided separately and always carry a reason."
  },
  {
    "id": "h-21",
    "topic": "Certificates and verification",
    "question": "When should I renew my certificate?",
    "answer": "Renewals are grouped by how close they are to expiry: critical within 7 days, attention within 30 days, and upcoming within 90 days."
  },
  {
    "id": "h-22",
    "topic": "Agents and team",
    "question": "How do I add an authorised agent?",
    "answer": "Invite the agent by email and link them only to vessels you own or represent. The invitation expires after 7 days. The agent sees only the vessels you linked."
  },
  {
    "id": "h-23",
    "topic": "Agents and team",
    "question": "How do I remove an agent?",
    "answer": "Revoke the invitation with a reason. The agent loses access to every linked vessel immediately."
  },
  {
    "id": "h-24",
    "topic": "Agents and team",
    "question": "Who manages a company's team?",
    "answer": "Only the company's legal owner manages the team. Team members get Fleet manager or Viewer access, and invitations expire after 7 days."
  },
  {
    "id": "h-25",
    "topic": "Account and sign-in",
    "question": "How do I contact support?",
    "answer": "Use the contact form. You receive a reference number to follow up, and you do not need an account."
  }
] as const;
