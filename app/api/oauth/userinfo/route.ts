import { NextResponse } from 'next/server';
import { requireAccess } from '@/lib/oauth';

/**
 * GET /api/oauth/userinfo   Authorization: Bearer <access token>
 *
 * Who the token belongs to. `sub` is the customer ID — stable for life, unlike
 * the email, which the customer (or a branch) can change. Name and email need
 * the `profile` scope.
 */
export async function GET(request: Request) {
  const access = requireAccess(request);
  if ('status' in access) {
    return NextResponse.json(
      { error: access.error },
      { status: access.status, headers: { 'Cache-Control': 'no-store', 'WWW-Authenticate': `Bearer error="${access.error}"` } },
    );
  }
  const { customer, scope } = access;
  const profile = scope.split(' ').includes('profile');
  return NextResponse.json(
    {
      sub: customer.id,
      ...(profile ? { name: customer.fullName, email: customer.email, email_verified: true } : {}),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
