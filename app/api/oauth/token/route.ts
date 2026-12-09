import { NextResponse } from 'next/server';
import { OAuthError, authenticateClient, redeemAuthorizationCode, redeemRefreshToken } from '@/lib/oauth';
import { allow, clientAddress } from '@/lib/rateLimit';

const NO_STORE = { 'Cache-Control': 'no-store', Pragma: 'no-cache' };

function oauthError(err: OAuthError): NextResponse {
  return NextResponse.json(
    { error: err.error, error_description: err.description },
    {
      status: err.status,
      headers: { ...NO_STORE, ...(err.error === 'invalid_client' ? { 'WWW-Authenticate': 'Basic realm="nli"' } : {}) },
    },
  );
}

/**
 * POST /api/oauth/token (application/x-www-form-urlencoded)
 *
 *   grant_type=authorization_code  code, redirect_uri, code_verifier
 *   grant_type=refresh_token       refresh_token[, scope]
 *
 * Client authentication: HTTP Basic (preferred) or client_id + client_secret
 * in the body. Called server to server by Lumjha's backend — never by a phone.
 */
export async function POST(request: Request) {
  if (!allow(`token:${clientAddress(request)}`, 120, 60_000)) {
    return oauthError(new OAuthError('slow_down', 'Too many requests', 429));
  }
  const type = request.headers.get('content-type') || '';
  if (!type.toLowerCase().startsWith('application/x-www-form-urlencoded')) {
    return oauthError(new OAuthError('invalid_request', 'Send the parameters form-encoded'));
  }
  const form = new URLSearchParams(await request.text().catch(() => ''));

  try {
    const client = authenticateClient(request.headers.get('authorization'), form);
    const grantType = form.get('grant_type');
    const tokens =
      grantType === 'authorization_code'
        ? redeemAuthorizationCode(client, form)
        : grantType === 'refresh_token'
          ? redeemRefreshToken(client, form)
          : null;
    if (!tokens) throw new OAuthError('unsupported_grant_type', 'Use authorization_code or refresh_token');
    return NextResponse.json(tokens, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof OAuthError) return oauthError(err);
    console.error('[sample-nli] token endpoint failed:', err);
    return oauthError(new OAuthError('server_error', 'Something went wrong', 500));
  }
}
