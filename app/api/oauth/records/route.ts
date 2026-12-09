import { NextResponse } from 'next/server';
import { toPublicCustomer } from '@/lib/db';
import { requireAccess } from '@/lib/oauth';
import { policyRecordsText } from '@/lib/records';

/**
 * GET /api/oauth/records   Authorization: Bearer <access token with policies:read>
 *
 * The signed-in customer's own policy records, and only theirs — the customer
 * comes from the token, never from a parameter. Lumjha embeds `text` for this
 * one customer in the shared NLI assistant, and hands `data` (profile and
 * policies with their status) to the app for the policy cards and the expiry
 * popup.
 */
export async function GET(request: Request) {
  const access = requireAccess(request, 'policies:read');
  if ('status' in access) {
    return NextResponse.json(
      { error: access.error },
      { status: access.status, headers: { 'Cache-Control': 'no-store', 'WWW-Authenticate': `Bearer error="${access.error}"` } },
    );
  }
  const { customer } = access;
  return NextResponse.json(
    {
      subject: customer.id,
      title: `NLI policy records — ${customer.fullName} (${customer.id})`,
      text: policyRecordsText(customer),
      data: toPublicCustomer(customer),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
