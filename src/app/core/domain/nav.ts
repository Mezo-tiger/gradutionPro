// Ported from assets/domain.js: navigation per account area. Each entry is [route, label].
import { ROLE } from './domain';
import type { RoleId } from './domain';

export type NavEntry = readonly [string, string];

export const NAV: Partial<Record<RoleId, readonly NavEntry[]>> = {
  [ROLE.OWNER]: [
    ['dashboard', 'Overview'], ['services', 'Services'], ['applications', 'My Applications'],
    ['vessels', 'My Vessels'], ['agents', 'Agents'], ['renewals', 'Renewals'], ['documents', 'Documents'],
    ['certificates', 'Certificates'], ['inspections', 'Inspections'], ['payments', 'Invoices & Payments'],
    ['messages', 'Messages'], ['notifications', 'Notifications'], ['profile', 'Profile & Security'], ['support', 'Support'],
  ],
  [ROLE.COMPANY]: [
    ['dashboard', 'Company Overview'], ['services', 'Services'], ['applications', 'Company Applications'],
    ['vessels', 'My Fleet'], ['agents', 'Authorised agents'], ['renewals', 'Renewal Management'], ['documents', 'Company Documents'],
    ['certificates', 'Certificates'], ['inspections', 'Inspections'], ['payments', 'Invoices & Payments'],
    ['team', 'Team Members'], ['reports', 'Reports'], ['notifications', 'Notifications'], ['profile', 'Company Profile'],
  ],
  [ROLE.AGENT]: [
    ['dashboard', 'Overview'], ['services', 'Services'], ['applications', 'Applications'],
    ['vessels', 'Linked vessels'], ['documents', 'Documents'], ['messages', 'Messages'],
    ['notifications', 'Notifications'], ['profile', 'Profile'],
  ],
  [ROLE.PROFESSIONAL]: [['dashboard', 'Overview'], ['profile', 'Profile']],
  [ROLE.OFFICER]: [
    ['dashboard', 'Overview'], ['queue', 'Review Queue'], ['verifications', 'Account Verification'], ['applications', 'Applications'],
    ['vessels', 'Vessel Records'], ['certificates', 'Certificate Reviews'], ['renewals', 'Renewal Reviews'],
    ['documents', 'Document Verification'], ['inspections', 'Inspection Management'], ['tasks', 'Tasks'],
    ['reports', 'Reports'], ['notifications', 'Notifications'], ['profile', 'Profile'],
  ],
  [ROLE.MANAGER]: [
    ['dashboard', 'Overview'], ['queue', 'Approval Queue'], ['applications', 'Applications'],
    ['admin-renewal', 'Administrative Renewal'], ['invoices', 'Invoice Management'], ['waivers', 'Fee Waivers'],
    ['inspections', 'Inspection Outcomes'], ['certificates', 'Generated Certificates'],
    ['reports', 'Reports & Analytics'], ['notifications', 'Notifications'], ['profile', 'Profile'],
  ],
  [ROLE.ADMIN]: [
    ['dashboard', 'System Overview'], ['users', 'User Management'], ['verifications', 'Licence Verification'], ['organizations', 'Organizations'],
    ['vessels', 'All Vessels'], ['services', 'Service Management'], ['fees', 'Fee Configuration'],
    ['eligibility', 'Eligibility Rules'], ['documents', 'Document Rules'], ['workflows', 'Workflow Builder'],
    ['roles', 'Roles & Permissions'], ['audit', 'Audit Log'], ['analytics', 'Analytics'], ['settings', 'System Settings'],
  ],
};
