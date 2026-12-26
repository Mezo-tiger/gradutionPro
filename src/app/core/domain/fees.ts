// Ported from assets/domain.js: fee schedule, tonnage tiers, fee snapshot and breakdown.
import type { Service } from './catalogue.model';

export interface FeeScheduleDefinition {
  version: number;
  status: string;
  effectiveFrom: string;
  governmentCharge: number;
  inspectionFee: number;
  vatRate: number;
  tonnageTiers: readonly { minGT: number; fee: number }[];
}

export const CURRENCY = 'EGP';

// PLACEHOLDER values: not an approved tariff.
export const FEE_SCHEDULE: FeeScheduleDefinition = {
  version: 1,
  status: 'PLACEHOLDER — not an approved tariff',
  effectiveFrom: '2026-12-01',
  governmentCharge: 100, // applied to every paid service
  inspectionFee: 500, // applied only where the service includes an inspection
  vatRate: 0.14, // applied only where service.vatApplicable is true
  tonnageTiers: [
    { minGT: 0, fee: 0 },
    { minGT: 500, fee: 500 },
    { minGT: 3000, fee: 1200 },
    { minGT: 10000, fee: 2500 },
  ],
};

export function tonnageFeeFor(grossTonnage: number | string | null | undefined): number {
  const gt = Number(grossTonnage) || 0;
  let fee = 0;
  for (const tier of FEE_SCHEDULE.tonnageTiers) {
    if (gt >= tier.minGT) fee = tier.fee;
  }
  return fee;
}

export interface FeeItem {
  label: string;
  amount: number;
}

export interface FeeSnapshot {
  version: number;
  currency: string;
  status: string;
  items: FeeItem[];
  total: number;
}

export interface VesselForFee {
  grossTonnage: number | string;
}

// A snapshot is a copy: changing the schedule later does not change a submitted fee.
export function snapshotFee(service: Service, vessel: VesselForFee | null): FeeSnapshot {
  const items: FeeItem[] = [{ label: 'Base fee', amount: service.fee }];
  if (service.tonnageFee && vessel) {
    const amount = tonnageFeeFor(vessel.grossTonnage);
    if (amount > 0) items.push({ label: 'Tonnage fee', amount });
  }
  if (service.requiresInspection) {
    items.push({ label: 'Inspection fee', amount: FEE_SCHEDULE.inspectionFee });
  }
  if (service.fee > 0) {
    items.push({ label: 'Government charges', amount: FEE_SCHEDULE.governmentCharge });
  }
  const subtotal = items.reduce((sum, item) => sum + item.amount, 0);
  if (service.vatApplicable) {
    const vat = Math.round(subtotal * FEE_SCHEDULE.vatRate * 100) / 100;
    items.push({ label: `VAT (${Math.round(FEE_SCHEDULE.vatRate * 100)}%)`, amount: vat });
  }
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  return { version: FEE_SCHEDULE.version, currency: CURRENCY, status: FEE_SCHEDULE.status, items, total };
}

export function feeBreakdown(service: Service, vessel: VesselForFee | null) {
  const snapshot = snapshotFee(service, vessel);
  return { items: snapshot.items, total: snapshot.total, version: snapshot.version, currency: snapshot.currency };
}
