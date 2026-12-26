// Every account type that has a signed-in area. The platform's seven accounts (spec 2).
export type Role = 'owner' | 'company' | 'agent' | 'professional' | 'officer' | 'manager' | 'admin';
export const ROLES: readonly Role[] = ['owner', 'company', 'agent', 'professional', 'officer', 'manager', 'admin'];
