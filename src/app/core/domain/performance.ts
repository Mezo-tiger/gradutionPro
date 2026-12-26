// Ported from assets/performance.js: working days, officer performance and tasks, manager analytics (spec 3.4, 6.13, 7.1, 8.6).
// Everything is derived from stored records. Nothing here changes a record.
import { ROLE, STATUS } from './domain';
import { currentRuleConfig } from './rules';
import type { RuleConfig } from './rules';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY = 86400000;
const OPEN_FOR_REVIEW: readonly string[] = [STATUS.SUBMITTED, STATUS.RESUBMITTED, STATUS.UNDER_REVIEW];

// Working days (spec 3.4): the weekend and the listed holidays do not count.
export function isWorkingDay(date: Date, config: Pick<RuleConfig, 'holidays' | 'weekend'> = currentRuleConfig()): boolean {
  const iso = date.toISOString().slice(0, 10);
  if ((config.holidays ?? []).includes(iso)) return false;
  return !(config.weekend ?? []).includes(WEEKDAYS[date.getUTCDay()]);
}

// Working days after the start day, up to and including the day of "now".
export function workingDaysElapsed(startMs: number, nowMs: number, config: Pick<RuleConfig, 'holidays' | 'weekend'> = currentRuleConfig()): number {
  const start = new Date(startMs); start.setUTCHours(0, 0, 0, 0);
  const end = new Date(nowMs); end.setUTCHours(0, 0, 0, 0);
  let count = 0;
  for (let t = start.getTime() + DAY; t <= end.getTime(); t += DAY) {
    if (isWorkingDay(new Date(t), config)) count += 1;
  }
  return count;
}

export function reviewTargetDays(): number {
  return currentRuleConfig().reviewTargetDays; // configured by the administrator
}

export function isOverdue(startMs: number, nowMs: number): boolean {
  return workingDaysElapsed(startMs, nowMs) > reviewTargetDays();
}

interface TimelineEntry { label?: string; at?: string }
export interface PerfApplication {
  id: string;
  status: string;
  assignedOfficerId?: string | null;
  timeline?: TimelineEntry[];
  recommendation?: { at?: string } | null;
  managerDecision?: string | null;
  renewal?: { state: string } | null;
}
export interface PerfState {
  users: { id: string; role: string; name: string; status?: string }[];
  applications: PerfApplication[];
  documents: { reviewedBy?: string; applicationId: string; name: string; status: string; id: string }[];
  inspections: { id: string; vesselId: string | null; status: string; scheduledAt?: string | null }[];
  vessels: { id: string; name: string; pendingClaim?: { status: string } | null }[];
  taskState?: Record<string, Record<string, { doneOn: string; doneAt: string }>>;
}

function time(value: string | undefined): number | null {
  return value ? new Date(value).getTime() : null;
}

// The first timeline entry that records submission (or the manager-initiated start of a renewal).
export function submittedAt(application: PerfApplication): number | null {
  const entries = (application.timeline ?? []).filter(item => /submitted|initiated/i.test(item.label ?? ''));
  const times = entries.map(item => time(item.at)).filter((t): t is number => Boolean(t));
  return times.length ? Math.min(...times) : null;
}

export function reviewedAt(application: PerfApplication): number | null {
  return time(application.recommendation?.at);
}

export function decidedAt(application: PerfApplication): number | null {
  const entries = (application.timeline ?? []).filter(item => /approved|rejected|certificate issued|renewal approved/i.test(item.label ?? ''));
  const times = entries.map(item => time(item.at)).filter((t): t is number => Boolean(t));
  return times.length ? Math.max(...times) : null;
}

function average(values: number[]): number | null {
  return values.length ? Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10 : null;
}

export interface OfficerPerformance {
  officerId: string;
  name: string;
  assigned: number;
  completed: number;
  pending: number;
  overdue: number;
  averageReviewDays: number | null;
  documentsReviewed: number;
}

export function officerPerformance(state: PerfState, now: Date = new Date()): OfficerPerformance[] {
  const officers = state.users.filter(user => user.role === ROLE.OFFICER);
  return officers.map(officer => {
    const assigned = state.applications.filter(item => item.assignedOfficerId === officer.id);
    const completed = assigned.filter(item => item.recommendation);
    const open = assigned.filter(item => OPEN_FOR_REVIEW.includes(item.status) || (item.renewal && item.renewal.state === 'Requested'));
    const overdue = open.filter(item => {
      const start = submittedAt(item);
      return start !== null && isOverdue(start, now.getTime());
    });
    const reviewDays = completed.map(item => {
      const start = submittedAt(item), end = reviewedAt(item);
      return start && end ? (end - start) / DAY : null;
    }).filter((v): v is number => v !== null && v >= 0);
    const documentsReviewed = state.documents.filter(doc => doc.reviewedBy === officer.id).length;
    return {
      officerId: officer.id, name: officer.name, assigned: assigned.length, completed: completed.length,
      pending: open.length, overdue: overdue.length, averageReviewDays: average(reviewDays), documentsReviewed,
    };
  });
}

export interface OfficerTask {
  id: string;
  text: string;
  priority: 'overdue' | 'normal';
  link: string;
  done?: boolean;
}

// Today's tasks for one officer, derived from the records that need action. Overdue items come first.
export function officerTasks(state: PerfState, officerId: string, now: Date = new Date()): OfficerTask[] {
  const tasks: OfficerTask[] = [];
  const mine = state.applications.filter(item => item.assignedOfficerId === officerId);
  mine.forEach(application => {
    if (OPEN_FOR_REVIEW.includes(application.status)) {
      const start = submittedAt(application);
      const overdue = start !== null && isOverdue(start, now.getTime());
      tasks.push({ id: `review-${application.id}`, text: `Review ${application.id}`, priority: overdue ? 'overdue' : 'normal', link: `#/officer/application/${application.id}` });
    }
    state.documents.filter(doc => doc.applicationId === application.id && doc.status === 'Uploaded').forEach(doc => {
      tasks.push({ id: `doc-${doc.id}`, text: `Verify ${doc.name} for ${application.id}`, priority: 'normal', link: `#/officer/application/${application.id}` });
    });
  });
  state.inspections.forEach(inspection => {
    if (inspection.status === 'Requested') tasks.push({ id: `sched-${inspection.id}`, text: `Schedule inspection ${inspection.id}`, priority: 'normal', link: '#/officer/inspections' });
    if (inspection.status === 'Scheduled' && inspection.scheduledAt && new Date(inspection.scheduledAt).getTime() < now.getTime()) {
      tasks.push({ id: `res-${inspection.id}`, text: `Record the result of inspection ${inspection.id}`, priority: 'overdue', link: '#/officer/inspections' });
    }
  });
  state.users.filter(user => user.role === ROLE.COMPANY && user.status === 'Pending verification').forEach(user => {
    tasks.push({ id: `co-${user.id}`, text: `Verify company ${user.name}`, priority: 'normal', link: '#/officer/verifications' });
  });
  state.vessels.filter(vessel => vessel.pendingClaim?.status === 'Pending verification').forEach(vessel => {
    tasks.push({ id: `claim-${vessel.id}`, text: `Decide the ownership claim on ${vessel.name}`, priority: 'normal', link: `#/officer/vessel/${vessel.id}` });
  });
  return tasks.sort((a, b) => (a.priority === 'overdue' ? 0 : 1) - (b.priority === 'overdue' ? 0 : 1));
}

// Manager analytics: pipeline by stage, approval rate, and time from submission to decision.
export const STAGE_GROUPS: readonly { label: string; statuses: readonly string[] }[] = [
  { label: 'Under officer review', statuses: [STATUS.SUBMITTED, STATUS.RESUBMITTED, STATUS.UNDER_REVIEW, STATUS.INFO_REQUIRED] },
  { label: 'Waiting for manager', statuses: [STATUS.RECOMMENDED] },
  { label: 'Waiting for payment', statuses: [STATUS.AWAITING_PAYMENT, STATUS.PAID] },
  { label: 'Approved, not yet issued', statuses: [STATUS.APPROVED, STATUS.PENDING_APPROVAL] },
  { label: 'Closed', statuses: [STATUS.ISSUED, STATUS.REJECTED, STATUS.CANCELLED, STATUS.EXPIRED] },
];

const dayOf = (date: Date) => date.toISOString().slice(0, 10);

// Tasks ticked as done are kept for the same day only, so "today's tasks" start fresh tomorrow.
export function setTaskDone(state: PerfState, userId: string, taskId: string, done: boolean, now: Date = new Date()) {
  state.taskState = state.taskState ?? {};
  const mine = { ...(state.taskState[userId] ?? {}) };
  if (done) mine[taskId] = { doneOn: dayOf(now), doneAt: now.toISOString() };
  else delete mine[taskId];
  state.taskState[userId] = mine;
  return mine;
}

export function officerTasksWithState(state: PerfState, officerId: string, now: Date = new Date()): OfficerTask[] {
  const ticked = (state.taskState ?? {})[officerId] ?? {};
  return officerTasks(state, officerId, now).map(task => ({
    ...task,
    done: ticked[task.id]?.doneOn === dayOf(now),
  })).sort((a, b) => (a.done === b.done ? 0 : a.done ? 1 : -1));
}

// Reads the current clock through officerPerformance, as the source does.
export function managerAnalytics(state: PerfState) {
  const apps = state.applications;
  const byStage = STAGE_GROUPS.map(group => ({ label: group.label, count: apps.filter(item => group.statuses.includes(item.status)).length }));
  const approved = apps.filter(item => item.managerDecision === 'approve').length;
  const rejected = apps.filter(item => item.managerDecision === 'reject').length;
  const decided = apps.filter(item => item.managerDecision).map(item => {
    const start = submittedAt(item), end = decidedAt(item);
    return start && end ? (end - start) / DAY : null;
  }).filter((v): v is number => v !== null && v >= 0);
  return {
    total: apps.length,
    waitingForManager: apps.filter(item => item.status === STATUS.RECOMMENDED).length,
    approved, rejected,
    approvalRate: approved + rejected ? Math.round((approved / (approved + rejected)) * 100) : null,
    averageDaysToDecision: average(decided),
    byStage,
    byOfficer: officerPerformance(state),
  };
}
