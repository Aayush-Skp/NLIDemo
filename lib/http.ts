import { NextResponse } from 'next/server';
import { findCustomerById } from './db';
import { bearerToken, verifyToken } from './tokens';
import type { Customer } from './types';

export function json(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function error(message: string, status: number, code?: string): NextResponse {
  return json({ success: false, error: message, ...(code ? { code } : {}) }, status);
}

/** Parse a JSON body, or null when it is missing or malformed. */
export async function readJson<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? (body as T) : null;
  } catch {
    return null;
  }
}

/**
 * The customer behind `Authorization: Bearer <customer token>`, or a 401
 * response to return as-is. A valid token for a customer the admin has since
 * deleted is refused too.
 */
export function requireCustomer(request: Request): Customer | NextResponse {
  const claims = verifyToken(bearerToken(request.headers.get('authorization')), 'customer');
  if (!claims) return error('Sign in again: the token is missing, invalid or expired.', 401, 'INVALID_TOKEN');
  const customer = findCustomerById(claims.sub);
  if (!customer) return error('This customer no longer exists.', 401, 'INVALID_TOKEN');
  return customer;
}
