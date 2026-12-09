import { findCustomerById } from '@/lib/db';
import { json, readJson } from '@/lib/http';
import { bearerToken, verifyToken } from '@/lib/tokens';

/**
 * Token check for other apps: "is this token one I issued, still valid, and
 * whose is it?" — like Google's tokeninfo endpoint.
 *
 *   GET  /api/auth/verify            Authorization: Bearer <token>
 *   POST /api/auth/verify            { "token": "<token>" }
 *
 * 200 { valid: true, customer, expiresAt } or 401 { valid: false }.
 */
function answer(token: string | null) {
  const claims = verifyToken(token, 'customer');
  const customer = claims ? findCustomerById(claims.sub) : null;
  if (!claims || !customer) {
    return json({ success: false, valid: false, error: 'Token is missing, invalid or expired.' }, 401);
  }
  return json({
    success: true,
    valid: true,
    data: {
      customer: { id: customer.id, fullName: customer.fullName, email: customer.email },
      issuedAt: new Date(claims.iat * 1000).toISOString(),
      expiresAt: new Date(claims.exp * 1000).toISOString(),
    },
  });
}

export async function GET(request: Request) {
  return answer(bearerToken(request.headers.get('authorization')));
}

export async function POST(request: Request) {
  const body = await readJson<{ token?: unknown }>(request);
  const token =
    (typeof body?.token === 'string' ? body.token.trim() : '') ||
    bearerToken(request.headers.get('authorization'));
  return answer(token || null);
}
