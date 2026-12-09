import { daysToExpiry, policyStatus } from './db';
import type { Customer, Policy } from './types';

/**
 * A customer's policy records as plain text — what the Lumjha assistant reads
 * when the customer asks about their own cover. Served to Lumjha only through
 * GET /api/oauth/records, with an access token the customer approved.
 */
const money = new Intl.NumberFormat('en-US');

function statusLine(policy: Policy): string {
  const days = daysToExpiry(policy);
  switch (policyStatus(policy)) {
    case 'expired':
      return `EXPIRED — expired on ${policy.expiryDate} (${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} ago)`;
    case 'expiring_soon':
      return days === 0
        ? `EXPIRING TODAY (${policy.expiryDate})`
        : `ACTIVE but EXPIRING SOON — expires on ${policy.expiryDate} (in ${days} day${days === 1 ? '' : 's'})`;
    default:
      return `ACTIVE — runs until ${policy.expiryDate}`;
  }
}

/** The policy records as plain text: what the agent retrieves when asked. */
export function policyRecordsText(customer: Customer): string {
  const today = new Date().toISOString().slice(0, 10);
  const lines: string[] = [
    `Nepal Life Insurance (demo) — policy records for ${customer.fullName}, customer ID ${customer.id}.`,
    `These records are as of ${today}; every status below is as of that date.`,
    '',
    'Customer details:',
    `- Name: ${customer.fullName}`,
    `- Customer ID: ${customer.id}`,
    `- Email: ${customer.email}`,
    `- Phone: ${customer.phone}`,
    `- Date of birth: ${customer.dateOfBirth}`,
    `- Address: ${customer.address}`,
    `- Home branch: ${customer.branch}`,
    `- Number of policies: ${customer.policies.length}`,
  ];

  customer.policies.forEach((policy, index) => {
    lines.push(
      '',
      `Policy ${index + 1} of ${customer.policies.length}: ${policy.policyNumber}`,
      `- Plan: ${policy.planName}`,
      `- Status: ${statusLine(policy)}`,
      `- Sum assured: NPR ${money.format(policy.sumAssured)}`,
      `- Premium: NPR ${money.format(policy.premiumAmount)} (${policy.premiumFrequency})`,
      `- Start date: ${policy.startDate}`,
      `- Expiry / maturity date: ${policy.expiryDate}`,
      `- Next premium due: ${policy.nextPremiumDue || 'none — no further premium is due'}`,
      `- Nominee: ${policy.nominee.name} (${policy.nominee.relation})`,
    );
    if (policy.notes.trim()) lines.push(`- Notes: ${policy.notes.trim()}`);
  });

  if (customer.policies.length === 0) lines.push('', 'This customer has no policies on record.');
  return lines.join('\n');
}
