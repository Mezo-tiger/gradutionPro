import fs from 'node:fs';
import path from 'node:path';
const VANILLA = process.env.VANILLA_DIR || '/home/claude/work/assets';
const OUT = process.env.FIXTURE_DIR || '/home/claude/ng';
fs.mkdirSync(OUT, { recursive: true });
const D = await import(`${VANILLA}/domain.js`);
const INV = await import(`${VANILLA}/invitations.js`);
const WF = await import(`${VANILLA}/workflow.js`);
const clone = x => structuredClone(x);
const write = (name, state) => fs.writeFileSync(path.join(OUT, name), JSON.stringify(state));
const actor = (state, id) => { const u = state.users.find(item => item.id === id); return { id: u.id, role: u.role, name: u.name, ownerId: u.ownerId ?? null, organizationId: u.organizationId ?? null, teamAccess: u.teamAccess ?? null }; };
const NOW = new Date();

const seed = clone(D.SEED);
write('seed-state.json', seed);

const setup = clone(seed);
setup.applications.find(a => a.id === 'APP-2026-1284').status = 'Under Review';
setup.documents.find(d => d.id === 'doc-001').status = 'Uploaded';
for (const i of setup.inspections.filter(x => x.applicationId === 'APP-2026-1284')) i.status = 'Passed';
write('actions-setup.json', setup);

const recommended = clone(setup);
const ra = recommended.applications.find(a => a.id === 'APP-2026-1284');
ra.status = 'Recommended';
ra.recommendation = { decision: 'approve', note: 'Checklist complete', officerId: 'usr-officer', at: '2026-12-05T10:00:00.000Z' };
recommended.documents.filter(d => d.applicationId === 'APP-2026-1284').forEach(d => { d.status = 'Verified'; });
write('recommended-setup.json', recommended);

const blocked = clone(seed);
blocked.documents.filter(d => d.applicationId === 'REN-2026-0442')[0].status = 'Rejected';
write('blocked-approval-state.json', blocked);

const inspection = clone(seed);
inspection.inspections.push({ id: 'ins-901', vesselId: 'ves-001', applicationId: null, status: 'Requested', inspectionType: 'Safety inspection', preferredDate: '2026-12-20', location: 'Alexandria port', notes: '', requestedBy: 'usr-owner', scheduledAt: null, inspector: null, outcome: 'Pending', result: null });
write('inspection-setup.json', inspection);

const renewal = clone(seed);
const ren = renewal.applications.find(a => a.id === 'REN-2026-0442');
ren.renewal = { state: 'Recommended', invoiceId: null, waiver: null, financeSettled: false, recommendation: { decision: 'approve', note: '', officerId: 'usr-officer', at: '2026-12-05T10:00:00.000Z' }, origin: 'owner' };
ren.status = 'Recommended';
ren.feeSnapshot = D.snapshotFee(D.SERVICES.find(s => s.id === 'svc-renew'), D.SEED.vessels.find(v => v.id === 'ves-002'));
write('renewal-financial-state.json', renewal);

const invoiced = clone(renewal);
const inv = { id: 'INV-001', applicationId: 'REN-2026-0442', ownerId: null, organizationId: 'org-001', amount: ren.feeSnapshot.total, status: 'Outstanding', note: 'Renewal fee invoiced by manager', items: ren.feeSnapshot.items, createdBy: 'usr-manager' };
invoiced.invoices.push(inv);
const ir = invoiced.applications.find(a => a.id === 'REN-2026-0442');
ir.invoiceId = 'INV-001'; ir.status = 'Awaiting Invoice Payment'; ir.renewal.state = 'Invoiced'; ir.renewal.invoiceId = 'INV-001';
write('invoiced-state.json', invoiced);

const paid = clone(invoiced);
paid.invoices.find(i => i.id === 'INV-001').status = 'Paid';
write('paid-state.json', paid);

const invite = clone(seed);
invite.invitations = invite.invitations ?? [];
const owner = actor(invite, 'usr-owner');
INV.inviteAgent(invite, { email: 'agent.new@sea.example.test', name: 'New Agent', vesselIds: ['ves-001'] }, owner, NOW);
INV.inviteAgent(invite, { email: 'agent.two@sea.example.test', name: 'Second Agent', vesselIds: ['ves-001'] }, owner, NOW);
const accepted = invite.invitations.find(i => i.email === 'agent.two@sea.example.test');
INV.acceptInvitation(invite, accepted.id, { name: 'Second Agent' }, NOW);
write('invite-state.json', invite);

const team = clone(seed);
const company = actor(team, 'usr-company');
INV.inviteTeamMember(team, { email: 'viewer@albahri.example.test', name: 'Nour Viewer', access: 'Viewer' }, company, NOW);
team.team = [{ id: 'team-001', organizationId: 'org-001', userId: 'usr-fleet', name: 'Karim Fleet', email: 'karim@albahri.example.test', access: 'Fleet manager', status: 'Active' }];
team.users.push({ id: 'usr-fleet', name: 'Karim Fleet', role: 'company', email: 'karim@albahri.example.test', organizationId: 'org-001', teamAccess: 'Fleet manager', status: 'Active' });
write('team-state.json', team);

const verify = clone(seed);
const pro = verify.users.find(u => u.role === 'professional');
const co = verify.users.find(u => u.role === 'company');
pro.licenceStatus = 'Pending verification'; pro.identifier = 'LIC-2026-0042'; pro.createdAt = '2026-12-01T09:00:00.000Z';
co.status = 'Pending verification'; co.identifier = 'CR-2026-7781'; co.createdAt = '2026-12-02T09:00:00.000Z';
write('verify-state.json', verify);

const rules = clone(seed);
rules.ruleConfig = { tonnageThresholdGT: 500, heavyVesselTypes: ['Tanker', 'Bulk Carrier'], reviewTargetDays: 2, extraEligibility: [{ id: 'ER-0001', serviceId: '*', check: 'vessel-active', label: 'Vessel must be active', nextAction: 'Activate the vessel first.', enabled: true }], extraDocuments: [{ id: 'ED-0001', document: 'Flag declaration', serviceId: '*', condition: 'gross-tonnage-at-least', value: 3000, enabled: false }] };
write('rules-state.json', rules);

fs.writeFileSync(path.join(OUT, 'new.pdf'), '%PDF-1.4 test document\n');
fs.writeFileSync(path.join(OUT, 'scan.docx'), 'not a pdf');
console.log('fixtures written to', OUT, fs.readdirSync(OUT).filter(f => f.endsWith('.json')).length, 'files');
