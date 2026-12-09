import { findCustomerByEmail, toPublicCustomer } from '@/lib/db';
import { error, json, readJson } from '@/lib/http';
import { verifyPassword } from '@/lib/passwords';
import { customerTokenTtlSeconds, issueToken } from '@/lib/tokens';

/**
 * POST /api/auth/login  { email, password }
 *
 * Checks the credentials against this server's records and, on success, issues
 * a signed customer token. Another app (Lumjha) trusts the customer because
 * THIS server vouched for them — the same idea as signing in with Google.
 */
export async function POST(request: Request) {
  const body = await readJson<{ email?: unknown; password?: unknown }>(request);
  const email = typeof body?.email === 'string' ? body.email.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!email || !password) return error('Email and password are required.', 400, 'MISSING_CREDENTIALS');

  const customer = findCustomerByEmail(email);
  // Same answer for an unknown email and a wrong password: don't reveal which.
  if (!customer || !verifyPassword(password, customer.passwordHash)) {
    return error('Incorrect email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const { token, expiresAt } = issueToken(
    { sub: customer.id, typ: 'customer', email: customer.email },
    customerTokenTtlSeconds(),
  );
  return json({
    success: true,
    data: {
      accessToken: token,
      tokenType: 'Bearer',
      expiresAt,
      customer: toPublicCustomer(customer),
    },
  });
}
