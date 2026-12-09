import { buildSeed } from '../data/seed';
import type { Customer, Db, Policy, PolicyStatus, PublicCustomer } from './types';

/**
 * Static demo data: the customers in data/seed.ts, built in memory and never
 * saved — so the server runs anywhere, Vercel included, with nothing to
 * store. Rebuilt each day, because the seed's dates are relative to "today"
 * (an expired policy stays expired, an expiring one stays within 30 days).
 * To change a customer or a policy, edit data/seed.ts and redeploy.
 */

let cached: { day: string; db: Db } | null = null;

export function readDb(): Db {
  const day = new Date().toISOString().slice(0, 10);
  if (!cached || cached.day !== day) cached = { day, db: buildSeed() };
  return cached.db;
}

export function findCustomerById(id: string): Customer | null {
  return readDb().customers.find((c) => c.id === id) ?? null;
}

export function findCustomerByEmail(email: string): Customer | null {
  const wanted = email.trim().toLowerCase();
  return readDb().customers.find((c) => c.email.toLowerCase() === wanted) ?? null;
}

// ── Policy status ────────────────────────────────────────────────────────────

/** Policies within this many days of expiry are flagged "expiring soon". */
export const EXPIRING_SOON_DAYS = 30;

function startOfTodayUtc(): number {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d.getTime();
}

export function daysToExpiry(policy: Pick<Policy, 'expiryDate'>): number {
  const expiry = Date.parse(`${policy.expiryDate}T00:00:00Z`);
  if (!Number.isFinite(expiry)) return 0;
  return Math.round((expiry - startOfTodayUtc()) / 86_400_000);
}

/** Expired once the expiry date has passed; the expiry day itself still counts as cover. */
export function policyStatus(policy: Pick<Policy, 'expiryDate'>): PolicyStatus {
  const days = daysToExpiry(policy);
  if (days < 0) return 'expired';
  if (days <= EXPIRING_SOON_DAYS) return 'expiring_soon';
  return 'active';
}

export function toPublicCustomer(customer: Customer): PublicCustomer {
  return {
    id: customer.id,
    fullName: customer.fullName,
    email: customer.email,
    phone: customer.phone,
    dateOfBirth: customer.dateOfBirth,
    address: customer.address,
    branch: customer.branch,
    policies: customer.policies.map((p) => ({
      ...p,
      status: policyStatus(p),
      daysToExpiry: daysToExpiry(p),
    })),
  };
}
