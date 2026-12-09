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
  /** OAuth 2.0 state (lib/oauth.ts). Missing in databases made before it existed. */
  oauth?: OAuthStore;
}

/**
 * A one-time authorization code, given to the client (Lumjha) through the
 * customer's browser. Only its hash is stored; it is deleted when redeemed.
 */
export interface OAuthCode {
  codeHash: string;
  clientId: string;
  redirectUri: string;
  customerId: string;
  scope: string;
  /** PKCE S256 challenge the redeemer must answer. */
  codeChallenge: string;
  expiresAt: string;
}

/**
 * What a customer allowed a client to do, and the refresh token that keeps it
 * going. The refresh token rotates on every use; a superseded one coming back
 * means it was copied, so the whole grant is revoked.
 */
export interface OAuthGrant {
  id: string;
  customerId: string;
  clientId: string;
  scope: string;
  refreshHash: string;
  /** Recently superseded refresh token hashes (reuse detection). */
  previousHashes: string[];
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
}

export interface OAuthStore {
  codes: OAuthCode[];
  grants: OAuthGrant[];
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
