import type { Policy, PremiumFrequency } from './types';

/** Admin input checks. Each returns the cleaned value or throws a ValidationError. */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

const FREQUENCIES: PremiumFrequency[] = ['monthly', 'quarterly', 'half-yearly', 'yearly', 'single'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(value: unknown, field: string, { required = true, max = 300 } = {}): string {
  const s = typeof value === 'string' ? value.trim() : '';
  if (required && !s) throw new ValidationError(`${field} is required.`);
  if (s.length > max) throw new ValidationError(`${field} must be at most ${max} characters.`);
  return s;
}

function date(value: unknown, field: string, { required = true } = {}): string | null {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) {
    if (required) throw new ValidationError(`${field} is required.`);
    return null;
  }
  if (!DATE.test(s) || !Number.isFinite(Date.parse(`${s}T00:00:00Z`))) {
    throw new ValidationError(`${field} must be a date like 2026-12-31.`);
  }
  return s;
}

function amount(value: unknown, field: string): number {
  const n = typeof value === 'number' ? value : Number(String(value ?? '').replace(/,/g, ''));
  if (!Number.isFinite(n) || n < 0) throw new ValidationError(`${field} must be a number of 0 or more.`);
  return Math.round(n);
}

export function cleanEmail(value: unknown): string {
  const s = text(value, 'Email', { max: 200 }).toLowerCase();
  if (!EMAIL.test(s)) throw new ValidationError('Email is not valid.');
  return s;
}

export function cleanPassword(value: unknown): string {
  const s = typeof value === 'string' ? value : '';
  if (s.length < 8) throw new ValidationError('Password must be at least 8 characters.');
  if (s.length > 200) throw new ValidationError('Password is too long.');
  return s;
}

export interface CustomerFields {
  fullName: string;
  phone: string;
  dateOfBirth: string;
  address: string;
  branch: string;
}

export function cleanCustomerFields(body: Record<string, unknown>): CustomerFields {
  return {
    fullName: text(body.fullName, 'Full name', { max: 120 }),
    phone: text(body.phone, 'Phone', { required: false, max: 40 }),
    dateOfBirth: date(body.dateOfBirth, 'Date of birth', { required: false }) ?? '',
    address: text(body.address, 'Address', { required: false, max: 200 }),
    branch: text(body.branch, 'Branch', { required: false, max: 120 }) || 'Kathmandu Main Branch',
  };
}

export function cleanPolicies(value: unknown): Policy[] {
  if (!Array.isArray(value)) throw new ValidationError('Policies must be a list.');
  if (value.length > 20) throw new ValidationError('At most 20 policies per customer.');

  const seen = new Set<string>();
  return value.map((raw, index) => {
    const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const label = `Policy ${index + 1}`;
    const policyNumber = text(p.policyNumber, `${label}: policy number`, { max: 60 });
    if (seen.has(policyNumber)) throw new ValidationError(`Policy number ${policyNumber} is used twice.`);
    seen.add(policyNumber);

    const frequency = String(p.premiumFrequency || '') as PremiumFrequency;
    if (!FREQUENCIES.includes(frequency)) {
      throw new ValidationError(`${label}: premium frequency must be one of ${FREQUENCIES.join(', ')}.`);
    }
    const startDate = date(p.startDate, `${label}: start date`)!;
    const expiryDate = date(p.expiryDate, `${label}: expiry date`)!;
    if (expiryDate < startDate) throw new ValidationError(`${label}: expiry date is before the start date.`);
    const nominee = (p.nominee && typeof p.nominee === 'object' ? p.nominee : {}) as Record<string, unknown>;

    return {
      policyNumber,
      planName: text(p.planName, `${label}: plan name`, { max: 120 }),
      sumAssured: amount(p.sumAssured, `${label}: sum assured`),
      premiumAmount: amount(p.premiumAmount, `${label}: premium`),
      premiumFrequency: frequency,
      startDate,
      expiryDate,
      nextPremiumDue: date(p.nextPremiumDue, `${label}: next premium due`, { required: false }),
      nominee: {
        name: text(nominee.name, `${label}: nominee name`, { required: false, max: 120 }),
        relation: text(nominee.relation, `${label}: nominee relation`, { required: false, max: 60 }),
      },
      notes: text(p.notes, `${label}: notes`, { required: false, max: 1000 }),
    };
  });
}
