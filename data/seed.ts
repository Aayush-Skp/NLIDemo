import { hashPassword } from '../lib/passwords';
import type { Customer, Db } from '../lib/types';

/**
 * The demo's starting records. ALL people, numbers and policies here are
 * fictional — this is a test double for an insurer's customer system, not
 * real data.
 *
 * Dates are relative to the moment the database is first created, so the
 * demo always has one expired policy, one about to expire and the rest active,
 * whenever it is run.
 */
export const DEMO_PASSWORD = 'Demo@1234';

export const DEMO_LOGINS: Array<{ name: string; email: string; scenario: string }> = [
  { name: 'Ram Bahadur Thapa', email: 'ram.thapa@example.com', scenario: 'One policy, EXPIRED → popup after login' },
  { name: 'Sita Sharma', email: 'sita.sharma@example.com', scenario: 'Two policies, one expiring within 30 days' },
  { name: 'Hari Prasad Adhikari', email: 'hari.adhikari@example.com', scenario: 'Two policies, one active and one EXPIRED' },
  { name: 'Gita Gurung', email: 'gita.gurung@example.com', scenario: 'One policy, active (no popup)' },
];

function isoDate(daysFromNow: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

const YEAR = 365;

export function buildSeed(): Db {
  const now = new Date().toISOString();
  const password = hashPassword(DEMO_PASSWORD);
  const base = { passwordHash: password, createdAt: now, updatedAt: now };

  const customers: Customer[] = [
    {
      ...base,
      id: 'NLI-C-1001',
      fullName: 'Ram Bahadur Thapa',
      email: 'ram.thapa@example.com',
      phone: '+977-9800000001',
      dateOfBirth: '1978-04-12',
      address: 'Baneshwor, Kathmandu',
      branch: 'Kathmandu Main Branch',
      policies: [
        {
          policyNumber: 'NLI-END-2009-114502',
          planName: 'Endowment Plan (15 years)',
          sumAssured: 1_000_000,
          premiumAmount: 72_500,
          premiumFrequency: 'yearly',
          startDate: isoDate(-15 * YEAR - 20),
          expiryDate: isoDate(-20),
          nextPremiumDue: null,
          nominee: { name: 'Kamala Thapa', relation: 'Spouse' },
          notes: 'Matured. Maturity claim not yet filed — the customer should visit the branch with the policy document and citizenship copy.',
        },
      ],
    },
    {
      ...base,
      id: 'NLI-C-1002',
      fullName: 'Sita Sharma',
      email: 'sita.sharma@example.com',
      phone: '+977-9800000002',
      dateOfBirth: '1990-09-23',
      address: 'Lakeside, Pokhara',
      branch: 'Pokhara Branch',
      policies: [
        {
          policyNumber: 'NLI-MB-2019-208877',
          planName: 'Money-Back Plan (20 years)',
          sumAssured: 1_500_000,
          premiumAmount: 41_200,
          premiumFrequency: 'half-yearly',
          startDate: isoDate(-6 * YEAR),
          expiryDate: isoDate(14 * YEAR),
          nextPremiumDue: isoDate(40),
          nominee: { name: 'Gopal Sharma', relation: 'Father' },
          notes: 'First survival benefit (15% of sum assured) paid in year 5.',
        },
        {
          policyNumber: 'NLI-TERM-2021-330145',
          planName: 'Term Life Plan (5 years)',
          sumAssured: 2_500_000,
          premiumAmount: 9_800,
          premiumFrequency: 'yearly',
          startDate: isoDate(-5 * YEAR + 12),
          expiryDate: isoDate(12),
          nextPremiumDue: null,
          nominee: { name: 'Gopal Sharma', relation: 'Father' },
          notes: 'Pure protection cover, no maturity benefit. Eligible to renew for another term before expiry.',
        },
      ],
    },
    {
      ...base,
      id: 'NLI-C-1003',
      fullName: 'Hari Prasad Adhikari',
      email: 'hari.adhikari@example.com',
      phone: '+977-9800000003',
      dateOfBirth: '1984-01-30',
      address: 'Traffic Chowk, Butwal',
      branch: 'Butwal Branch',
      policies: [
        {
          policyNumber: 'NLI-CHILD-2016-412390',
          planName: 'Child Education Plan (18 years)',
          sumAssured: 800_000,
          premiumAmount: 4_100,
          premiumFrequency: 'monthly',
          startDate: isoDate(-9 * YEAR),
          expiryDate: isoDate(9 * YEAR),
          nextPremiumDue: isoDate(9),
          nominee: { name: 'Aarav Adhikari', relation: 'Son' },
          notes: 'Premium waiver rider attached.',
        },
        {
          policyNumber: 'NLI-TERM-2018-402211',
          planName: 'Term Life Plan (7 years)',
          sumAssured: 1_200_000,
          premiumAmount: 6_300,
          premiumFrequency: 'yearly',
          startDate: isoDate(-7 * YEAR - 75),
          expiryDate: isoDate(-75),
          nextPremiumDue: null,
          nominee: { name: 'Sarita Adhikari', relation: 'Spouse' },
          notes: 'Term ended without a claim. A new term plan can be bought; the old one cannot be revived.',
        },
      ],
    },
    {
      ...base,
      id: 'NLI-C-1004',
      fullName: 'Gita Gurung',
      email: 'gita.gurung@example.com',
      phone: '+977-9800000004',
      dateOfBirth: '1995-06-05',
      address: 'Damak, Jhapa',
      branch: 'Birtamode Branch',
      policies: [
        {
          policyNumber: 'NLI-WL-2023-517764',
          planName: 'Whole Life Plan',
          sumAssured: 3_000_000,
          premiumAmount: 18_750,
          premiumFrequency: 'quarterly',
          startDate: isoDate(-2 * YEAR - 30),
          expiryDate: isoDate(60 * YEAR),
          nextPremiumDue: isoDate(25),
          nominee: { name: 'Pemba Gurung', relation: 'Brother' },
          notes: '',
        },
      ],
    },
  ];

  return { version: 1, customers };
}
