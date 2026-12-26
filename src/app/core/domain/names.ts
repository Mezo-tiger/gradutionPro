// Ported from assets/names.js: vessel name reservation (spec 6.4).
// A reservation lasts 90 days, can be used once, and only when registering a vessel.
import { ROLE } from './domain';
import { nextSeqId } from './ids';
import { findActiveService } from './catalogue.state';
import { snapshotFee } from './fees';
import type { Service } from './catalogue.model';

export const RESERVATION_DAYS = 90;
export const MAX_ALTERNATIVES = 2;
const DAY = 86400000;

const norm = (value: unknown) => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();

export interface Reservation {
  id: string;
  name: string;
  alternatives: string[];
  ownerId: string | null;
  organizationId: string | null;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  status: 'Reserved' | 'Used' | 'Expired';
  usedOn: string | null;
  feeVersion: number;
  feeSnapshot: ReturnType<typeof snapshotFee>;
}

export interface NameActor {
  id: string;
  role: string;
  ownerId?: string | null;
  organizationId?: string | null;
}

export interface NameState {
  vessels: { id: string; name: string }[];
  reservations?: Reservation[];
  audit: { id: string; actorId: string; action: string; entity: string; reason: string; at: string }[];
}

function audit(state: NameState, actor: { id: string }, action: string, entity: string, reason = '', at: Date = new Date()) {
  state.audit.push({ id: nextSeqId('aud', state.audit.map(item => item.id)), actorId: actor.id, action, entity, reason, at: at.toISOString() });
}

export function reservationsOf(state: NameState): Reservation[] {
  state.reservations = state.reservations ?? [];
  return state.reservations;
}

// Expired reservations are closed by a sweep, so a stale name cannot be used.
export function sweepReservations(state: NameState, now: Date = new Date()): void {
  reservationsOf(state).forEach(item => {
    if (item.status === 'Reserved' && new Date(item.expiresAt).getTime() <= now.getTime()) item.status = 'Expired';
  });
}

export interface Availability { available: boolean; reason: string | null }

export function nameAvailability(state: NameState, name: string, now: Date = new Date(), actor: NameActor | null = null): Availability {
  sweepReservations(state, now);
  const wanted = norm(name);
  if (!wanted) return { available: false, reason: 'Enter a name.' };
  if (state.vessels.some(vessel => norm(vessel.name) === wanted)) {
    return { available: false, reason: 'A vessel with this name is already on the register.' };
  }
  const held = reservationsOf(state).find(item => item.status === 'Reserved' && norm(item.name) === wanted);
  if (held) {
    const mine = actor && ((actor.ownerId && held.ownerId === actor.ownerId) || (actor.organizationId && held.organizationId === actor.organizationId));
    return { available: false, reason: mine ? 'You already hold a reservation for this name.' : 'This name is reserved by another account.' };
  }
  return { available: true, reason: null };
}

export function reserveName(
  state: NameState,
  { name, alternatives = [] }: { name?: string; alternatives?: string[] },
  actor: NameActor,
  now: Date = new Date(),
): Reservation {
  if (![ROLE.OWNER, ROLE.COMPANY].includes(actor.role as never)) throw new Error('Only an owner or a company reserves vessel names.');
  const cleanName = String(name ?? '').trim();
  if (cleanName.length < 3 || cleanName.length > 60) throw new Error('A vessel name is between 3 and 60 characters.');
  const alts = alternatives.map(item => String(item ?? '').trim()).filter(Boolean);
  if (alts.length > MAX_ALTERNATIVES) throw new Error(`Give at most ${MAX_ALTERNATIVES} alternative names.`);
  const check = nameAvailability(state, cleanName, now, actor);
  if (!check.available) throw new Error(check.reason ?? 'This name is not available.');
  const fee = snapshotFee(findActiveService('svc-name') as Service, null);
  const reservation: Reservation = {
    id: nextSeqId('RES', reservationsOf(state).map(item => item.id)), name: cleanName, alternatives: alts,
    ownerId: actor.ownerId || null, organizationId: actor.organizationId || null, createdBy: actor.id,
    createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + RESERVATION_DAYS * DAY).toISOString(),
    status: 'Reserved', usedOn: null, feeVersion: fee.version, feeSnapshot: fee,
  };
  reservationsOf(state).push(reservation);
  audit(state, actor, 'RESERVE_VESSEL_NAME', reservation.id, cleanName, now);
  return reservation;
}

// Called when a vessel is registered with a reserved name. The reservation must belong to the same account.
export function useReservation(state: NameState, name: string, actor: NameActor, vesselId: string, now: Date = new Date()): Reservation | null {
  sweepReservations(state, now);
  const wanted = norm(name);
  if (!wanted) return null;
  const item = reservationsOf(state).find(entry => norm(entry.name) === wanted && entry.status === 'Reserved');
  if (!item) {
    if (reservationsOf(state).some(entry => norm(entry.name) === wanted && entry.status === 'Expired')) {
      throw new Error('This name reservation has expired. Reserve the name again.');
    }
    return null;
  }
  const mine = (actor.ownerId && item.ownerId === actor.ownerId) || (actor.organizationId && item.organizationId === actor.organizationId);
  if (!mine) throw new Error('This name is reserved by another account.');
  item.status = 'Used';
  item.usedOn = vesselId;
  audit(state, actor, 'USE_RESERVED_NAME', item.id, vesselId, now);
  return item;
}

export function myReservations(state: NameState, actor: NameActor): Reservation[] {
  sweepReservations(state);
  return reservationsOf(state).filter(item => (actor.ownerId && item.ownerId === actor.ownerId) || (actor.organizationId && item.organizationId === actor.organizationId));
}

export function daysLeft(reservation: Reservation, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((new Date(reservation.expiresAt).getTime() - now.getTime()) / DAY));
}
