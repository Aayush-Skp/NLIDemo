import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildSeed } from '../data/seed';
import type { Customer, Db, Policy, PolicyStatus, PublicCustomer } from './types';

/**
 * A JSON file as the database — the demo needs no Mongo/Postgres.
 *
 * Read on every request (the file is tiny) rather than cached in memory, so
 * `next dev` hot reloads and multiple route bundles never see stale copies.
 * Writes go to a temp file and are renamed over, so a crash mid-write never
 * leaves a half-written database.
 */
const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

export function readDb(): Db {
  if (!existsSync(DB_FILE)) {
    const seed = buildSeed();
    writeDb(seed);
    return seed;
  }
  return JSON.parse(readFileSync(DB_FILE, 'utf8')) as Db;
}

export function writeDb(db: Db): void {
  mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  renameSync(tmp, DB_FILE);
}

/** Throw away every edit and start again from the seed. */
export function resetDb(): Db {
  const seed = buildSeed();
  writeDb(seed);
  return seed;
}

export function findCustomerById(id: string): Customer | null {
  return readDb().customers.find((c) => c.id === id) ?? null;
}

export function findCustomerByEmail(email: string): Customer | null {
  const wanted = email.trim().toLowerCase();
  return readDb().customers.find((c) => c.email.toLowerCase() === wanted) ?? null;
}

/** Apply [change] to one customer and save. Returns the saved customer, or null if unknown. */
export function updateCustomer(id: string, change: (customer: Customer) => void): Customer | null {
  const db = readDb();
  const customer = db.customers.find((c) => c.id === id);
  if (!customer) return null;
  change(customer);
  customer.updatedAt = new Date().toISOString();
  writeDb(db);
  return customer;
}

export function insertCustomer(customer: Customer): void {
  const db = readDb();
  db.customers.push(customer);
  writeDb(db);
}

export function nextCustomerId(): string {
  const numbers = readDb()
    .customers.map((c) => Number(c.id.replace(/\D/g, '')))
    .filter((n) => Number.isFinite(n));
  return `NLI-C-${(numbers.length ? Math.max(...numbers) : 1000) + 1}`;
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
