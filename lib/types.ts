/** Shapes of the demo records. Every value in the seed is fictional. */

export type PremiumFrequency = 'monthly' | 'quarterly' | 'half-yearly' | 'yearly' | 'single';

export interface Nominee {
  name: string;
  relation: string;
}

export interface Policy {
  policyNumber: string;
  planName: string;
  /** Sum assured, in NPR. */
  sumAssured: number;
  /** Premium per instalment, in NPR. */
  premiumAmount: number;
  premiumFrequency: PremiumFrequency;
  /** ISO dates (YYYY-MM-DD). */
  startDate: string;
  expiryDate: string;
  nextPremiumDue: string | null;
  nominee: Nominee;
  /** Free text the admin can add (bonus declared, loan taken, …). */
  notes: string;
}

export interface Customer {
  id: string;
  fullName: string;
  email: string;
  /** scrypt hash — see lib/passwords.ts. */
  passwordHash: string;
  phone: string;
  dateOfBirth: string;
  address: string;
  branch: string;
  policies: Policy[];
  createdAt: string;
  updatedAt: string;
}

export interface Db {
  version: 1;
  customers: Customer[];
}

export type PolicyStatus = 'active' | 'expiring_soon' | 'expired';

/** A customer as the API returns it: no password hash, statuses computed. */
export interface PublicCustomer {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  address: string;
  branch: string;
  policies: Array<Policy & { status: PolicyStatus; daysToExpiry: number }>;
}
