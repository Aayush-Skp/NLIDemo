import { NextResponse } from 'next/server';
import { findCustomerByEmail } from '@/lib/db';
import { AUTHORIZE_PARAMS, checkAuthorizeRequest, issueAuthorizationCode, redirectWith } from '@/lib/oauth';
import { verifyPassword } from '@/lib/passwords';
import { allow, clientAddress } from '@/lib/rateLimit';

const NO_STORE = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };

function seeOther(location: string | URL): NextResponse {
  return NextResponse.redirect(location, { status: 303, headers: NO_STORE });
}

/**
 * POST /api/oauth/authorize — the sign-in form on /oauth/authorize.
 *
 * Everything the page checked is checked again here (the form's hidden fields
 * are the caller's to change). The form carries the password itself, so there
 * is no session cookie for another site to ride on.
 */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const field = (name: string) => {
    const value = form?.get(name);
    return typeof value === 'string' ? value : null;
  };

  const check = checkAuthorizeRequest(field);
  if (!check.ok) {
    if ('redirect' in check) return seeOther(check.redirect);
    return NextResponse.json({ error: 'invalid_request', error_description: check.fatal }, { status: 400, headers: NO_STORE });
  }
  const { request: authorize } = check;

  if (field('decision') !== 'allow') {
    return seeOther(redirectWith(authorize.redirectUri, { error: 'access_denied', state: authorize.state }));
  }

  // Back to the form, keeping the original request, with a message.
  const again = (error: string) => {
    const url = new URL('/oauth/authorize', request.url);
    for (const name of AUTHORIZE_PARAMS) url.searchParams.set(name, field(name) ?? '');
    url.searchParams.set('error', error);
    return seeOther(url);
  };

  const email = (field('email') || '').trim().toLowerCase();
  const password = field('password') || '';
  if (!email || !password || email.length > 200 || password.length > 200) return again('invalid_credentials');
  if (!allow(`authorize:${clientAddress(request)}:${email}`, 8, 10 * 60_000) || !allow(`authorize:${clientAddress(request)}`, 40, 10 * 60_000)) {
    return again('too_many_attempts');
  }

  const customer = findCustomerByEmail(email);
  // Same answer for an unknown email and a wrong password.
  if (!customer || !verifyPassword(password, customer.passwordHash)) return again('invalid_credentials');

  const code = issueAuthorizationCode(authorize, customer);
  return seeOther(redirectWith(authorize.redirectUri, { code, state: authorize.state }));
}
